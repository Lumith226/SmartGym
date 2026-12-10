from dataclasses import replace
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from kb_service.config import ROOT, Settings
from kb_service.grounding import complete_source_sentence, merge_repeated_phase_cue, validate_semantic_fidelity
from kb_service.knowledge import answer_knowledge, required_capability, source_excerpt
from kb_service.engine import Engine
from kb_service.models import QueryRequest
from kb_service.providers import ProviderError


class AnswerQualityRegressions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        settings = replace(Settings.from_env(), index_dir=ROOT/'data/releases/six_exercises_20261118_r3',
                           retrieval_mode='hybrid', llm_provider='ollama')
        cls.engine = Engine(settings)
        cls.engine.retriever.embeddings = None

    def test_exercise_technique_question_is_not_medical_causation(self):
        self.assertEqual(required_capability('Vì sao tài liệu nói cuộn hông lên?', 'causal_assessment'), 'none')
        self.assertEqual(required_capability('Video báo lỗi, cơ nào của tôi bị yếu?', 'none'), 'causal_assessment')
        self.assertEqual(required_capability('Vì sao video của tôi báo lỗi hông nâng quá cao?', 'causal_assessment'), 'none')
        self.assertEqual(required_capability('Thiết kế cho tôi một giáo án cá nhân dựa trên bệnh lý của tôi.', 'causal_assessment'), 'personal_program')

    def test_causation_limit_does_not_ask_for_a_video(self):
        with patch('kb_service.providers.Generator.structured', side_effect=AssertionError('No model call')):
            output = answer_knowledge(self.engine, 'Từ video này có kết luận cơ nào của tôi bị yếu được không?', True,
                                      video_context={'state':'selected'})
        self.assertEqual(output['generation_mode'], 'capability_limit')
        self.assertIn('cơ yếu', output['reply'])

    def test_incomplete_video_feedback_asks_to_attach_the_result(self):
        with patch('kb_service.providers.Generator.structured', side_effect=AssertionError('No model call')):
            for question in ('Video bài gập bụng ngược này của mình có ổn không?', 'Clip chống đẩy này tập đúng chưa?'):
                with self.subTest(question=question):
                    result=answer_knowledge(self.engine,question,True)
                    self.assertEqual(result['status'],'needs_clarification')
                    self.assertEqual(result['generation_mode'],'video_context')
                    self.assertIn('thêm kết quả vào chat',result['reply'])

    def test_angle_and_speed_labels_are_explained_from_the_contract_without_a_video(self):
        questions = [
            'Nhãn xuống quá sâu của model chống đẩy có cho biết chính xác góc khuỷu tay không?',
            'Nhãn speed của mô hình high knees có phải số đo tốc độ của đoạn tôi quay?',
        ]
        with patch('kb_service.providers.Generator.structured', side_effect=AssertionError('No model call')):
            for question in questions:
                with self.subTest(question=question):
                    result = answer_knowledge(self.engine, question, True)
                    self.assertEqual(result['generation_mode'], 'model_contract')
                    self.assertEqual(result['evidence'][0]['source_id'], 'smartgym_model_protocol')
                    self.assertIn(result['retrieval']['support_quotes'][0]['quote'], result['evidence'][0]['text'])

    def test_main_movement_comparison_reserves_published_action_for_each_exercise(self):
        evidence, _, trace = self.engine.retriever.search(
            QueryRequest(message='Chuyển động chính của jumping jack và gập bụng ngược khác nhau ra sao?', top_k=6),
            mode='lexical',
            semantic_scope=True,
        )
        self.assertEqual(set(trace['compared_exercises']), {'JUMPING_JACK', 'REVERSE_CRUNCH'})
        self.assertTrue(any(e.source_id=='nasm_jumping_jacks' and 'Execute' in e.section for e in evidence))
        self.assertTrue(any(e.source_id=='ace_reverse_crunch' and 'Upward Phase' in e.text for e in evidence))

    def test_phase_quote_keeps_original_heading_and_instruction(self):
        phrase = 'Do not allow your low back to sag or your hips to hike upwards.'
        passage = 'Upward Phase: Press upwards through your arms. ' + phrase
        self.assertEqual(complete_source_sentence(phrase, passage)[0], phrase)
        self.assertEqual(complete_source_sentence(phrase, passage, preserve_phase=True)[0], passage)
        self.assertEqual(merge_repeated_phase_cue(['Trong pha đẩy lên, Không nhô hông.',
                                                  'Trong pha hạ xuống, không nhô hông.']),
                         'Khi hạ xuống và đẩy lên, không nhô hông.')
        self.assertIsNone(merge_repeated_phase_cue(['Trong pha đẩy lên, Thở ra.',
                                                  'Trong pha hạ xuống, hít vào.']))

    def test_named_exercise_contrast_can_cite_a_second_movement(self):
        question='Ở bài gót chạm mông, mình phân biệt đưa gót ra sau với nâng chân lên ngực thế nào?'
        plan={'action':'retrieve','exercise':'BUTT_KICKERS','search_query':'butt kickers and high knees movement difference',
              'clarification':'','capability_needed':'none','requested_facets':[]}
        empty={'points':[],'follow_up':'','insufficient_evidence':True}
        with patch('kb_service.providers.Generator.structured', side_effect=[plan]+[empty]*4) as model:
            output=answer_knowledge(self.engine,question,True)
        self.assertEqual(set(output['retrieval']['compared_exercises']),{'BUTT_KICKERS','HIGH_KNEES'})
        self.assertEqual({each.args[1]['COMPARISON_SIDE'] for each in model.call_args_list[1:]},
                         {'BUTT_KICKERS','HIGH_KNEES'})

    def test_comparison_retry_preserves_the_supported_side(self):
        question='Nâng cao gối và gót chạm mông khác nhau ở chuyển động nào?'
        plan={'action':'retrieve','exercise':'ANY','search_query':'high knees vs butt kickers movements',
              'clarification':'','capability_needed':'none','requested_facets':[]}
        high={'text':'Nâng từng chân hướng về phía ngực.',
              'chunk_id':'ohio_movement_library_938c499ed5feded3',
              'quote':'alternate raising one leg up towards your chest and then back to the ground.'}
        butt={'text':'Gập một gối rồi đưa gót hướng lên phía mông.',
              'chunk_id':'ohio_movement_library_a851ca4da9b8f0cf',
              'quote':'alternate bending one knee and raising the heel up towards your butt and then back to the ground.'}
        source_ok={'supported':True,'reason':'Supported by the stated source passage.'}
        first={'supported':True,'relevant':True,'keep_indices':[0],'answers_question':False,
               'reason':'Still needs the other movement.'}
        second={**first,'keep_indices':[0,1],'answers_question':True,'reason':'Both movements are covered.'}
        draft=lambda *points: {'points':list(points),'follow_up':'','insufficient_evidence':not points}
        with patch('kb_service.providers.Generator.structured',
                   side_effect=[plan,draft(high),draft(),source_ok,first,draft(butt),source_ok,source_ok,second]) as model:
            result=answer_knowledge(self.engine,question,True)
        self.assertEqual(result['status'],'generated')
        sides=[entry.args[1]['COMPARISON_SIDE'] for entry in model.call_args_list if 'COMPARISON_SIDE' in entry.args[1]]
        self.assertEqual(sides,['HIGH_KNEES','BUTT_KICKERS','BUTT_KICKERS'])

    def test_source_has_to_state_the_claimed_impact_benefit(self):
        with self.assertRaises(ProviderError):
            validate_semantic_fidelity('Chùng gối khi tiếp đất để giảm lực tác động.',
                                       'Land with soft knees.')
        validate_semantic_fidelity('Bước chân thay vì nhảy để giảm tác động.',
                                   'Step instead of jumping to lower impact.')

    def test_training_rate_standard_uses_exercise_guidance_instead_of_software(self):
        question='Nâng cao gối có nhịp cadence nào là chuẩn bắt buộc cho mọi người không?'
        plan={'action':'retrieve','exercise':'HIGH_KNEES','search_query':'high knees cadence training standard',
              'clarification':'','capability_needed':'none','requested_facets':[]}
        empty={'points':[],'follow_up':'','insufficient_evidence':True}
        with patch('kb_service.providers.Generator.structured', side_effect=[plan,empty,empty]) as model:
            output=answer_knowledge(self.engine,question,True)
        self.assertNotIn('smartgym_model_protocol', {e['source_id'] for e in output['evidence']})
        self.assertIn('chưa xác lập',output['reply'])
        self.assertTrue(model.call_args_list[1].args[1]['APPLICATION_NOTICES'])

    def test_general_gradual_progression_keeps_relevant_hhs_excerpt(self):
        evidence, _, trace = self.engine.retriever.search(
            QueryRequest(message='Tôi mới tập gót chạm mông. Nguyên tắc chung khi bắt đầu nhẹ và tăng dần là gì?', top_k=6),
            semantic_scope=True,
        )
        self.assertTrue(any(e.source_id=='hhs_physical_activity_2018' and e.chunk_id in trace['reserved_general_guidance']
                            for e in evidence))

    def test_developer_paraphrase_not_used_as_original_quote(self):
        notes = 'Trích đoạn nguyên văn:\n"Raise your arms overhead."\n\nDiễn giải: toàn thân.'
        excerpt = source_excerpt(notes, {'format':'txt','review_status':'developer_draft'})
        self.assertEqual(excerpt, 'Raise your arms overhead.')

    def test_exercise_purpose_question_reserves_direct_publisher_evidence(self):
        versioned_index = self.engine.settings.index_dir
        snapshot = json.loads((versioned_index / 'snapshot.json').read_text(encoding='utf-8'))
        snapshot['sources'].append({'id':'publisher_description_fixture','source_role':'publisher_exercise_description'})
        notes = next(row for row in snapshot['chunks'] if row['source_id']=='qld_jumping_jacks')
        snapshot['chunks'].append({**notes,'chunk_id':'publisher_description_fixture_chunk',
                                   'source_id':'publisher_description_fixture',
                                   'text':'This whole body movement develops coordination.'})
        with TemporaryDirectory() as folder:
            index = Path(folder)
            (index/'snapshot.json').write_text(json.dumps(snapshot), encoding='utf-8')
            engine = Engine(replace(self.engine.settings, index_dir=index))
            evidence, _, _ = engine.retriever.search(
                QueryRequest(message='Jumping Jack có vận động toàn thân không?', top_k=1),
                semantic_scope=True,
            )
        self.assertEqual(evidence[0].source_id, 'publisher_description_fixture')

    def test_analogy_and_suggested_interval_keep_original_modality(self):
        with self.assertRaises(ProviderError):
            validate_semantic_fidelity('Cuộn người để đưa đầu gối về phía đầu.',
                                       'Roll up as if trying to bring your knees towards your head.')
        for wording in ('Nâng hông với đầu gối hướng về phía đầu.', 'Cuộn cột sống lên hướng đầu.',
                        'Cuộn cột sống lên theo hướng đưa đầu gối về gần đầu.'):
            with self.subTest(wording=wording), self.assertRaises(ProviderError):
                validate_semantic_fidelity(wording, 'Roll your spine up as if trying to bring your knees towards your head.')
        with self.assertRaises(ProviderError):
            validate_semantic_fidelity('Tài liệu quy định tập 30 giây.',
                                       'Perform this exercise in intervals of 30 seconds.')
        validate_semantic_fidelity('Tài liệu gợi ý tập theo đợt 30 giây.',
                                   'Perform this exercise in intervals of 30 seconds.')

    def test_hip_flexor_is_a_muscle_and_not_a_hip_flexion_instruction(self):
        passage = 'Contract your hip flexor muscles and slowly raise your hips off the mat.'
        validate_semantic_fidelity('Co cơ gập hông rồi từ từ nâng hông khỏi thảm.', passage)
        with self.assertRaises(ProviderError):
            validate_semantic_fidelity('Gập hông rồi nâng lên khỏi thảm.', passage)
