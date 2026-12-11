"""Coach from owner-verified video observations and versioned KB criteria."""
from collections import Counter
import re

from .models import Evidence, EXERCISE_NAMES, ModelChatRequest
from .text import detect_exercises, normalize
from .v4 import adapt_model_request, explain_labels


def requested_rep(message):
    text = normalize(message)
    if re.search(r'\b(?:luot|lan|rep) (?:thu )?cuoi\b', text):
        return -1
    match = re.search(r'\b(?:luot|lan|rep) (?:thu )?(\d{1,3}|dau|nhat|hai|ba|tu|bon|nam)\b', text)
    if not match:
        return None
    value = match[1]
    return int(value) if value.isdecimal() else {'dau': 1, 'nhat': 1, 'hai': 2, 'ba': 3, 'tu': 4, 'bon': 4, 'nam': 5}[value]


def route_video_turn(engine, request):
    """Resolve intent locally before selecting observations or invoking any provider."""
    from .knowledge import answer_knowledge, required_capability, social_reply

    message = normalize(request.message)
    catalog = engine.retriever.snapshot['label_catalog']['exercises']
    available_models = {r.model_result.get('exercise') for r in request.records}
    available_exercises = {code for code, spec in catalog.items() if spec['model_exercise'] in available_models}
    mentioned = set(detect_exercises(request.message))
    detached = bool(re.search(r'\b(?:bo qua|khong xet|khong dung|khong hoi ve)\s+(?:ket qua |du lieu )?(?:video|clip|doan quay|buoi tap)\b', message))
    unrelated = bool(re.search(r'\b(?:thu do|gia vang|du bao thoi tiet|chung khoan|ty gia)\b', message))
    if unrelated and (detached or not mentioned):
        return {'reply': 'SmartGym hỗ trợ kiến thức tập luyện và giải thích kết quả phân tích động tác.',
                'task': request.task, 'status': 'out_of_scope', 'generation_used': False, 'generation_mode': 'none',
                'citations': [], 'evidence': [], 'graph_claims': [], 'warnings': [], 'model_version': 'none',
                'kb_version': engine.retriever.snapshot['version'], 'retrieval': {'route': 'unrelated_to_attached_video'}, 'session': {}}
    clip_reference = (requested_rep(request.message) is not None or bool(re.search(
        r'\b(?:video|clip|doan (?:nay|quay)|luot do|rep do|lan do|buoi (?:tap )?nay|(?:toi|minh) (?:da |vua )?tap (?:sai|dung)|loi nao|loi gi|bi tru)\b', message)))
    general = detached or bool(mentioned - available_exercises) or bool(social_reply(request.message)) or (
        request.task == 'knowledge' and not clip_reference)
    if general or required_capability(request.message, 'none') != 'none':
        output = answer_knowledge(engine, request.message, False)
        output['retrieval']['route'] = 'knowledge_without_attached_observations'
        return {**output, 'task': request.task, 'session': {}}
    return answer_video_coaching(engine, request)


def decode_video(record, snapshot):
    raw = record.model_result
    metadata = raw.get('video_summary')
    if metadata is None:
        return None, [(None, adapt_model_request(ModelChatRequest(model_result=raw, simulated=record.simulated), snapshot).observation)]
    if not isinstance(metadata, dict) or type(metadata.get('assessed')) is not bool or 'rep_count' not in metadata:
        raise ValueError('Invalid video summary')
    count = metadata['rep_count']
    rows = raw.get('rep_results')
    if not isinstance(rows, list) or (count is None and rows) or (
        count is not None and (type(count) is not int or not 1 <= count <= 500 or count != len(rows))
    ):
        raise ValueError('Inconsistent video repetition count')
    catalog = snapshot['label_catalog']['exercises']
    codes = [code for code, spec in catalog.items() if spec['model_exercise'] == raw.get('exercise')]
    if len(codes) != 1:
        raise ValueError('Unknown video exercise')
    spec = catalog[codes[0]]
    provenance = raw.get('model_provenance')
    if (not isinstance(provenance, dict) or provenance.get('model_sha256') != spec['model_sha256']
        or raw.get('schema_version') != spec['schema_version']):
        raise ValueError('Video model does not match the registered contract')
    facts = {field: raw[field] for field in ('exercise', 'schema_version', 'model_provenance')}
    observations = []
    if not rows and raw.get('label_results'):
        observations.append((None, adapt_model_request(ModelChatRequest(model_result=raw, simulated=record.simulated), snapshot).observation))
    for index, row in enumerate(rows, 1):
        if not isinstance(row, dict) or type(row.get('sequence')) is not int or row['sequence'] != index or type(row.get('usable')) is not bool:
            raise ValueError('Invalid video repetition sequence')
        scores = row.get('scores')
        if not isinstance(scores, dict) or set(scores) != {label['key'] for label in spec['labels']}:
            raise ValueError('Expected all model label scores for each repetition')
        labels = []
        for label in spec['labels']:
            key = label['key']
            pair = scores[key]
            if not isinstance(pair, list) or len(pair) != 2:
                raise ValueError('Invalid repetition score and threshold pair')
            labels.append({**{key: label[key] for key in ('key', 'kind', 'raw_label')},
                           'probability': pair[0], 'threshold': pair[1]})
        observation = adapt_model_request(ModelChatRequest(model_result={
            **facts, 'scope': 'rep', 'quality': {'usable': row['usable']}, 'label_results': labels,
        }, simulated=record.simulated), snapshot).observation
        observations.append((index, observation))
    return count, observations


def answer_video_coaching(engine, request):
    snapshot = engine.retriever.snapshot
    wanted = requested_rep(request.message)
    if wanted is None and re.search(r'\b(vay|con|luot do|lan do|rep do)\b', normalize(request.message)):
        wanted = next((n for t in reversed(request.conversation) if t['role'] == 'user'
                       and (n := requested_rep(t['content'])) is not None), None)
    lines, videos, evidence, criteria = [], [], {}, {}
    seen = set()
    if request.task == 'score':
        lines.append('Buổi tập này chưa có thang điểm được phê duyệt để tính mức trừ. Điểm dự đoán của mô hình không phải điểm kỹ thuật.')
    for record in request.records:
        if record.source_id in seen:
            continue
        seen.add(record.source_id)
        count, observations = decode_video(record, snapshot)
        codes = snapshot['label_catalog']['exercises']
        exercise = next(code for code, spec in codes.items() if spec['model_exercise'] == record.model_result['exercise'])
        name = EXERCISE_NAMES[exercise]
        count_text = f'đếm được {count} lượt trong video' if count is not None else 'chưa xác định được số lượt trong video'
        rows, selected_errors, excluded = [], {}, set()
        target = count if wanted == -1 else wanted
        for sequence, observation in observations:
            usable = observation.observation_status == 'sufficient'
            labels = explain_labels(observation, snapshot) if usable else []
            errors = {label['key']: label for label in labels if label['kind'] == 'error'}
            conflict = exercise == 'PUSHUP' and {'too_deep', 'shallow'} <= errors.keys()
            if conflict:
                for key in ('too_deep', 'shallow'):
                    excluded.update(errors.pop(key)['criterion_ids'])
            if wanted is None or sequence == target:
                selected_errors.update(errors)
            rows.append({'sequence': sequence, 'scope': observation.unit, 'usable': usable,
                         'errors': [r['name_vi'] for r in errors.values()], 'error_keys': list(errors),
                         'labels': [r['name_vi'] for r in labels if r['kind'] != 'error'],
                         'conflicting_labels': ['too_deep', 'shallow'] if conflict else []})
        selected = [row for row in rows if wanted is None or (target is not None and row['sequence'] == target)]
        videos.append({'observation_id': record.observation_id, 'exercise_code': exercise, 'rep_count': count, 'reps': rows})
        if request.task == 'summary' or count is None or wanted is not None:
            lines.append(f'{name}: SmartGym {count_text}.')
        if not selected or not any(row['usable'] for row in selected):
            lines.append('Chưa có quan sát đủ rõ cho lượt được hỏi.' if wanted is not None
                         else 'Video chưa có dữ liệu đủ rõ để nhận xét lỗi kỹ thuật.')
        else:
            totals = Counter(error for row in selected for error in row['errors'])
            if totals:
                lines.append('Dự đoán cần xem lại: '+ '; '.join(f'{label} ({n} lượt)' if count is not None else label
                             for label, n in totals.items())+'.')
            elif request.task != 'practice' and not any(row['conflicting_labels'] for row in selected):
                lines.append('Chưa thấy lỗi vượt ngưỡng ở phần đủ quan sát. Kết quả này vẫn có thể bỏ sót lỗi.')
            for row in selected:
                sequence = row['sequence']
                if row['conflicting_labels']:
                    lines.append(f'Lượt {sequence}: dự đoán “xuống quá sâu” và “xuống nông” mâu thuẫn. Độ sâu chưa xác định.')
                if wanted is not None:
                    visible = row['errors'] + row['labels']
                    lines.append(f'Lượt {sequence}: '+(', '.join(visible) if visible else 'không có nhãn đủ căn cứ')+'.')
        if request.task == 'summary' and rows:
            usable_count = sum(row['usable'] for row in rows)
            lines.append(f'{usable_count}/{len(rows)} lượt đủ dữ liệu để đọc nhãn.' if count is not None else
                         'Kết quả chỉ mô tả quan sát ở phạm vi video.')
        if request.task == 'practice':
            links = {cid for label in selected_errors.values() for cid in label['criterion_ids']}
            unmapped = [label['name_vi'] for label in selected_errors.values() if not label['criterion_ids']]
            if unmapped:
                lines.append('KB chưa có tiêu chí riêng để giải thích: '+', '.join(unmapped)+'.')
            eligible = [claim for claim in snapshot['claims'] if claim['exercise_code'] == exercise
                        and claim.get('kind') == 'technique' and claim['id'] not in excluded]
            chosen = [claim for claim in eligible if claim['id'] in links][:2]
            if not chosen:
                chosen = [] if excluded else eligible[:2]
                if chosen:
                    lines.append('Gợi ý kỹ thuật chung cho bài này:')
            chunks = {chunk['chunk_id']: chunk for chunk in snapshot['chunks']}
            published = False
            for claim in chosen:
                ids = claim['chunk_ids']
                if not ids or not all(cid in chunks for cid in ids):
                    continue
                for cid in ids:
                    evidence[cid] = Evidence(**chunks[cid], score=0, channels=['kb_criterion']).model_dump()
                criteria[claim['id']] = claim
                lines.append(f'- {claim["text_vi"]} ' + ' '.join(f'[{cid}]' for cid in ids))
                published = True
            if not published:
                lines.append('Chưa có gợi ý đủ căn cứ cho nhận xét này. Bạn có thể quay một đoạn khác để đối chiếu.')
    if any(record.simulated for record in request.records):
        lines.insert(0, 'Đây là dữ liệu quan sát giả lập.')
    return {'reply': '\n'.join(lines), 'task': request.task,
            'status': 'grounded_guidance' if any(r['usable'] for video in videos for r in video['reps']) else 'insufficient_observation',
            'generation_used': False, 'generation_mode': 'none', 'citations': list(evidence),
            'evidence': list(evidence.values()), 'graph_claims': list(criteria.values()), 'warnings': [],
            'kb_version': snapshot['version'], 'model_version': 'none', 'retrieval': {'channels': ['kb_criterion'] if evidence else []},
            'session': {'videos': videos, 'scoring_policy': None, 'penalty_ledger': [], 'penalty_total': None}}
