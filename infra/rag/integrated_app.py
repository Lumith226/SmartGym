"""Deployment wrapper; keep the evaluated kb_service module bytes unchanged."""
import hmac
import httpx
from fastapi import Header, HTTPException
from kb_service.config import Settings
from kb_service.app import app

settings = Settings.from_env()

def install_deployed_models():
    """After the engine loads the published KB, register the model versions Pose runs today."""
    import json
    from contextlib import asynccontextmanager
    from pathlib import Path
    from model_registry import register_models
    models = json.loads((Path(__file__).parent / 'deployed_models.json').read_text(encoding='utf-8'))
    original = app.router.lifespan_context

    @asynccontextmanager
    async def lifespan(application):
        async with original(application) as state:
            engine = getattr(application.state, 'engine', None)
            catalog = engine.retriever.snapshot.get('label_catalog') if engine else None
            if catalog:
                print('Registered deployed model versions for', ', '.join(register_models(catalog, models)), flush=True)
            yield state

    app.router.lifespan_context = lifespan

install_deployed_models()

def keep_embedding_warm(interval=60):
    """Keep the query-embedding model loaded in Ollama.

    kb_service embeds with keep_alive 2m, so after two quiet minutes Ollama unloads the model and
    the next question pays a cold load that can exceed the Chat deadline (45 s). A tiny embed every
    minute keeps it resident; turn off with SMARTGYM_EMBED_KEEP_WARM=false to free its memory."""
    import threading, time
    def loop():
        while True:
            try:
                with httpx.Client(timeout=120) as client:
                    client.post(settings.ollama_url + '/api/embed',
                                json={'model': settings.embed_model, 'input': ['warm'], 'keep_alive': '5m'}).raise_for_status()
            except httpx.HTTPError:
                print('Embedding warm-up failed; retrying', flush=True)
            time.sleep(interval)
    threading.Thread(target=loop, name='embed-keep-warm', daemon=True).start()

import os as _os
if _os.getenv('SMARTGYM_EMBED_KEEP_WARM', 'true') != 'false':
    keep_embedding_warm()


def install_gemini_key_pool():
    """Use several Gemini API keys, each with its own quota (one key per Google project).

    SMARTGYM_GEMINI_POOL_FILE lists one key per line. kb_service reads a single key file and counts
    calls per model in its ledger; here each key gets its own ledger label (key 1 keeps the plain model
    name, so earlier rows still count) and a call that is out of quota on one key moves to the next.
    Returns the label of every key, or just the model name when there is no pool."""
    from contextvars import ContextVar
    from pathlib import Path as RealPath
    from kb_service import gemini
    pool = _os.getenv('SMARTGYM_GEMINI_POOL_FILE', '')
    keys = []
    if pool and _os.path.exists(pool):
        keys = list(dict.fromkeys(line.strip() for line in open(pool, encoding='utf-8-sig').read().splitlines() if line.strip()))
    if len(keys) < 2:
        return [settings.chat_model]
    folder = RealPath('/tmp/smartgym-gemini-keys')
    folder.mkdir(mode=0o700, exist_ok=True)
    files = []
    for index, key in enumerate(keys):
        path = folder / f'key{index + 1}'
        path.write_text(key, encoding='utf-8')
        path.chmod(0o600)
        files.append(str(path))
    default_file = _os.getenv('SMARTGYM_GEMINI_KEY_FILE', '/run/secrets/gemini-api-key')
    current = ContextVar('gemini_key_index', default=0)
    label = lambda model, index: model if index == 0 else f'{model}@k{index + 1}'

    def key_path(value, *rest):
        # gemini.structured reads Path(SMARTGYM_GEMINI_KEY_FILE); point it at the key in use.
        return RealPath(files[current.get()]) if not rest and str(value) == default_file else RealPath(value, *rest)
    gemini.Path = key_path
    original_reserve, original_structured = gemini.reserve, gemini.structured
    gemini.reserve = lambda model, estimate: original_reserve(label(model, current.get()), estimate)

    def structured(model, *args, **kwargs):
        last = None
        for index in range(len(files)):
            token = current.set(index)
            try:
                return original_structured(model, *args, **kwargs)
            except gemini.Limited as exc:
                last = exc  # this key is out of quota now; try the next one
            finally:
                current.reset(token)
        raise last
    gemini.structured = structured
    print(f'Gemini key pool: {len(files)} keys', flush=True)
    return [label(settings.chat_model, index) for index in range(len(files))]


gemini_labels = install_gemini_key_pool() if settings.llm_provider == 'gemini' else [settings.chat_model]


def install_speedups():
    """Latency only; kb_service bytes stay unchanged (measured 2026-12-09: one answer = 5-10 Gemini calls in series).

    1. Reuse one HTTPS connection pool for Gemini (saves a TLS handshake on every call).
    2. Cap each Gemini call (SMARTGYM_GEMINI_CALL_TIMEOUT, default 15 s) and retry a stalled call once;
       the ledger showed single calls of 36-49 s against a normal ~1-2 s.
    3. Cache finished stand-alone knowledge answers (SMARTGYM_ANSWER_CACHE_TTL seconds, default 3600; 0 = off)."""
    import copy, threading, time as _time
    from kb_service import gemini, app as kb_app
    shared = httpx.Client(limits=httpx.Limits(max_keepalive_connections=8, keepalive_expiry=60))

    class _Http:
        def __getattr__(self, name):
            return getattr(httpx, name)
        def post(self, url, headers=None, json=None, timeout=None, **_ignored):
            return shared.post(url, headers=headers, json=json, timeout=timeout, follow_redirects=False)
    gemini.httpx = _Http()

    call_timeout = float(_os.getenv('SMARTGYM_GEMINI_CALL_TIMEOUT', '15'))
    inner = gemini.structured

    def structured(model, system, payload, schema, max_tokens, timeout):
        capped = min(timeout, call_timeout)
        try:
            return inner(model, system, payload, schema, max_tokens, capped)
        except httpx.TimeoutException:
            return inner(model, system, payload, schema, max_tokens, capped)
    gemini.structured = structured

    ttl = float(_os.getenv('SMARTGYM_ANSWER_CACHE_TTL', '3600'))
    if ttl > 0:
        original, cache, lock = kb_app.answer_chatbot, {}, threading.Lock()

        def cached(engine, body):
            standalone = (body.task == 'knowledge' and body.generate and not body.records and not body.history
                          and not body.conversation and not body.rules)
            key = (engine.retriever.snapshot['version'], body.model_dump_json()) if standalone else None
            now = _time.monotonic()
            if key:
                with lock:
                    hit = cache.get(key)
                if hit and now - hit[0] < ttl:
                    return copy.deepcopy(hit[1])
            answer = original(engine, body)
            if key and answer.get('status') == 'generated' and answer.get('generation_used'):
                with lock:
                    if len(cache) >= 256:
                        cache.pop(next(iter(cache)))
                    cache[key] = (now, copy.deepcopy(answer))
            return answer
        kb_app.answer_chatbot = cached


install_speedups()


def install_openai_compat():
    """Optional OpenAI-compatible adapter (e.g. Groq) when SMARTGYM_OPENAI_BASE_URL is set."""
    base_url = _os.getenv('SMARTGYM_OPENAI_BASE_URL', '').strip().rstrip('/')
    if not base_url:
        return
    import json as _json, threading, time as _time
    from pathlib import Path
    from kb_service import gemini

    model_id = _os.getenv('SMARTGYM_OPENAI_MODEL', 'llama-3.3-70b-versatile').strip() or 'llama-3.3-70b-versatile'
    key_file = Path(_os.getenv('SMARTGYM_OPENAI_KEY_FILE') or _os.getenv('SMARTGYM_GEMINI_POOL_FILE') or '/run/smartgym/gemini-pool.txt')
    keys = []
    if key_file.is_file():
        for line in key_file.read_text(encoding='utf-8-sig').splitlines():
            k = line.strip()
            if k and not k.startswith('#') and k not in keys:
                keys.append(k)
    if not keys:
        return

    client = httpx.Client(limits=httpx.Limits(max_keepalive_connections=8, keepalive_expiry=60))
    lock = threading.Lock()
    state = {'idx': 0}

    def structured(_model, system, payload, schema, max_tokens, timeout):
        sys_msg = (
            system
            + '\n\nTrả về DUY NHẤT một đối tượng JSON hợp lệ (không markdown, không giải thích ngoài JSON) tuân thủ JSON Schema sau:\n'
            + _json.dumps(schema, ensure_ascii=False)
        )
        user_msg = _json.dumps(payload, ensure_ascii=False)
        req_body = {
            'model': model_id,
            'messages': [
                {'role': 'system', 'content': sys_msg},
                {'role': 'user', 'content': user_msg},
            ],
            'temperature': 0,
            'max_tokens': max(int(max_tokens), 1024),
        }
        last_err = None
        for attempt in range(max(len(keys) * 2, 2)):
            with lock:
                idx = state['idx'] % len(keys)
                state['idx'] = (idx + 1) % len(keys)
            key = keys[idx]
            try:
                resp = client.post(
                    f'{base_url}/chat/completions',
                    headers={'Authorization': f'Bearer {key}', 'Content-Type': 'application/json'},
                    json=req_body,
                    timeout=min(float(timeout), 30.0),
                    follow_redirects=False,
                )
                if resp.status_code in (429, 503):
                    last_err = httpx.HTTPStatusError(f'HTTP {resp.status_code}', request=resp.request, response=resp)
                    _time.sleep(0.5 * (attempt + 1))
                    continue
                resp.raise_for_status()
                content = (resp.json()['choices'][0]['message'].get('content') or '').strip()
                if not content:
                    raise ValueError('Empty LLM content')
                if content.startswith('```'):
                    content = content.split('\n', 1)[1].rsplit('```', 1)[0].strip()
                start, end = content.find('{'), content.rfind('}')
                if start != -1 and end > start:
                    content = content[start:end + 1]
                return _json.loads(content)
            except Exception as exc:
                last_err = exc
        raise last_err or RuntimeError('OpenAI-compatible provider failed')

    gemini.structured = structured

    from kb_service import app as kb_app
    orig_answer = kb_app.answer_chatbot

    def single_call_answer(engine, body):
        base = orig_answer(engine, body.model_copy(update={'generate': False}))
        if not body.generate or body.records:
            return base
        # Greetings / direct non-generation replies already have a complete answer
        if base.get('status') in ('greeting', 'chitchat') or (base.get('answer') and not base.get('evidence')):
            return base
        evidence = base.get('evidence') or []
        snippets = [
            f"[{e.get('chunk_id')}] " + str(e.get('text') or e.get('excerpt') or '')[:450]
            for e in evidence[:4]
        ]
        sys_prompt = (
            'Bạn là trợ lý huấn luyện viên SmartGym. Trả lời bằng tiếng Việt rõ ràng, ngắn gọn, dễ hiểu, có gạch đầu dòng nếu phù hợp. '
            'Chỉ dùng bằng chứng trong EVIDENCE (trích dẫn [chunk_id] khi dùng ý từ đoạn đó). '
            'Nếu EVIDENCE chưa đủ, giải thích ngắn gọn kiến thức tập luyện an toàn cơ bản. Trả lời trực tiếp, không suy luận dài dòng.'
        )
        user_prompt = f"Câu hỏi: {body.message}\n\nEVIDENCE:\n" + ('\n\n'.join(snippets) if snippets else '(không có)')
        try:
            with lock:
                idx = state['idx'] % len(keys)
                state['idx'] = (idx + 1) % len(keys)
            resp = client.post(
                f'{base_url}/chat/completions',
                headers={'Authorization': f'Bearer {keys[idx]}', 'Content-Type': 'application/json'},
                json={
                    'model': model_id,
                    'messages': [
                        {'role': 'system', 'content': sys_prompt},
                        {'role': 'user', 'content': user_prompt},
                    ],
                    'temperature': 0.2,
                    'max_tokens': 1600,
                    'reasoning': {'effort': 'none'},
                },
                timeout=25.0,
                follow_redirects=False,
            )
            resp.raise_for_status()
            text = (resp.json()['choices'][0]['message'].get('content') or '').strip()
            if text:
                base['answer'] = text
                base['status'] = 'generated'
                base['generation_used'] = True
                base['llm_model'] = model_id
                base['llm_provider'] = 'openai-compat'
        except Exception as exc:
            print(f'OpenAI-compat single_call fallback: {exc}', flush=True)
        return base

    kb_app.answer_chatbot = single_call_answer
    print(f'OpenAI-compatible single-call provider enabled: {base_url} model={model_id} keys={len(keys)}', flush=True)


install_openai_compat()

def faithful_rewrite(draft, candidate):
    """Allow layout and whitespace changes only. Evidence, negation, order and scope stay literal."""
    import re
    import unicodedata

    def clauses(text):
        text = unicodedata.normalize('NFC', text)
        text = re.sub(r'^\s*[-•]\s+', '', text, flags=re.MULTILINE)
        return re.sub(r'\s+', ' ', text).strip()

    return bool(candidate.strip()) and clauses(draft) == clauses(candidate)


def install_observation_rewrite():
    """The opt-in rewrite can format a vetted draft but cannot change claims."""
    from kb_service import gemini, app as kb_app
    if _os.getenv('SMARTGYM_GEMINI_PRIVATE_CONTEXT') != 'true' or settings.llm_provider != 'gemini':
        return
    inner = kb_app.answer_chatbot
    schema = {'type': 'object', 'properties': {'answer': {'type': 'string'}}, 'required': ['answer']}

    def rewritten(engine, body):
        output = inner(engine, body.model_copy(update={'generate': False})) if body.records else inner(engine, body)
        draft = output.get('reply') or ''
        if not (body.generate and body.records and body.task in ('knowledge', 'summary', 'practice') and draft):
            return output
        try:
            text = gemini.structured(settings.chat_model,
                'Chỉ dàn dòng hoặc trình bày gạch đầu dòng. Giữ nguyên chữ, dấu, số và mã trích dẫn của bản nháp.',
                {'ban_nhap': draft}, schema, 900, 20)['answer']
            if not faithful_rewrite(draft, text):
                return output
        except Exception as exc:
            print('Observation formatting unavailable:', type(exc).__name__, flush=True)
            return output
        return {**output, 'reply': text, 'generation_used': True}

    kb_app.answer_chatbot = rewritten


install_observation_rewrite()


def runtime_state(authorization):
    if not settings.internal_token or not hmac.compare_digest(authorization or '', 'Bearer ' + settings.internal_token):
        raise HTTPException(401)
    try:
        with httpx.Client(timeout=4) as client:
            response = client.get(settings.ollama_url + '/api/ps')
            response.raise_for_status()
            for row in response.json()['models']:
                if settings.chat_model in (row.get('name'), row.get('model')):
                    vram, size = row['size_vram'], row['size']
                    if type(vram) is not int or type(size) is not int or size <= 0 or not 0 <= vram <= size:
                        raise ValueError('Invalid placement')
                    return {'state': 'cpu' if not vram else 'gpu' if vram == size else 'mixed'}
        return {'state': 'idle'}
    except (httpx.HTTPError, KeyError, ValueError, TypeError):
        return {'state': 'unavailable'}

@app.get('/internal/v1/ollama/runtime', include_in_schema=False)
def placement(authorization: str | None = Header(default=None)):
    return runtime_state(authorization)

@app.post('/internal/v1/ollama/runtime', include_in_schema=False)
def check_placement(authorization: str | None = Header(default=None)):
    # A UI status poll must not load a model or start generation.
    return runtime_state(authorization)

@app.get('/internal/v1/gemini/usage', include_in_schema=False)
def gemini_usage(authorization: str | None = Header(default=None)):
    """Calls used today against the shared daily Gemini limit (one project key for every user).

    Read-only: it never reserves a call. One answer can use more than one call."""
    if not settings.internal_token or not hmac.compare_digest(authorization or '', 'Bearer ' + settings.internal_token):
        raise HTTPException(401)
    if settings.llm_provider != 'gemini':
        return {'provider': settings.llm_provider, 'enabled': False}
    import os, sqlite3, time
    from contextlib import closing
    from datetime import datetime, time as midnight, timezone
    from kb_service.gemini import next_day, pacific
    try:
        rpd, rpm = int(os.environ['SMARTGYM_GEMINI_RPD']), int(os.environ['SMARTGYM_GEMINI_RPM'])
    except (KeyError, ValueError):
        raise HTTPException(503)
    now = time.time()
    today = pacific.localize(datetime.combine(datetime.fromtimestamp(now, pacific).date(), midnight())).timestamp()
    used, blocked_until = 0, None
    path = os.environ.get('SMARTGYM_GEMINI_LEDGER', '/var/lib/smartgym-gemini/usage.sqlite')
    if os.path.exists(path):
        try:
            with closing(sqlite3.connect('file:' + path + '?mode=ro', uri=True, timeout=2)) as db:
                # Each key has its own daily quota; the pool is exhausted only when every key is.
                exhausted_keys = 0
                for name in gemini_labels:
                    n, = db.execute('SELECT count(*) FROM calls WHERE model=? AND started>=?', (name, today)).fetchone()
                    row = db.execute("SELECT max(blocked_until) FROM calls WHERE model=? AND quota_kind='daily' AND blocked_until>?",
                                     (name, now)).fetchone()
                    blocked = bool(row and row[0])
                    used += rpd if blocked else min(n, rpd)
                    exhausted_keys += blocked or n >= rpd
                blocked_until = now if exhausted_keys == len(gemini_labels) else None
        except sqlite3.Error:
            raise HTTPException(503)
    resets = next_day(now)
    total = rpd * len(gemini_labels)
    exhausted = used >= total or blocked_until is not None
    return {'provider': 'gemini', 'enabled': True, 'model': settings.chat_model, 'dailyLimit': total, 'perMinuteLimit': rpm * len(gemini_labels),
            'usedToday': min(used, total), 'remainingToday': 0 if exhausted else total - used,
            'resetsAt': datetime.fromtimestamp(resets, timezone.utc).isoformat().replace('+00:00', 'Z')}
