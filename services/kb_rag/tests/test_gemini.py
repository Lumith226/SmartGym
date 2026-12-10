import os
import json
import tempfile
import unittest
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
from dataclasses import replace

import httpx

from kb_service import gemini
from kb_service.config import Settings
from kb_service.providers import Generator, ProviderError


class GeminiTest(unittest.TestCase):
    def setUp(self):
        directory = Path(self.enterContext(tempfile.TemporaryDirectory()))
        key = directory / 'secret'
        key.write_text('fixture-only')
        self.enterContext(patch.dict(os.environ, {
            'SMARTGYM_GEMINI_KEY_FILE': str(key),
            'SMARTGYM_GEMINI_LEDGER': str(directory / 'ledger.sqlite'),
            'SMARTGYM_GEMINI_RPM': '10', 'SMARTGYM_GEMINI_TPM': '100000',
            'SMARTGYM_GEMINI_RPD': '100', 'SMARTGYM_GEMINI_USD_INPUT_MTOK': '1',
            'SMARTGYM_GEMINI_USD_OUTPUT_MTOK': '2',
        }))
        self.gen = Generator(replace(Settings.from_env(), llm_provider='gemini', chat_model='gemini-test'))

    def response(self, body, status=200, headers=None):
        return httpx.Response(status, json=body, headers=headers, request=httpx.Request('POST','https://example.test'))

    def candidate(self, data):
        return self.response({'candidates':[{'finishReason':'STOP','content':{'parts':[{'text':json.dumps(data)}]}}],
                              'usageMetadata':{'promptTokenCount':20,'candidatesTokenCount':10,'thoughtsTokenCount':5}})

    def test_structured_and_usage(self):
        with patch.object(httpx,'post',return_value=self.candidate({'ok':True})) as post:
            self.assertEqual(self.gen.structured('plan',{'test':1},{'type':'object'}),{'ok':True})
            url=post.call_args.args[0]
            opts=post.call_args.kwargs
            self.assertEqual(opts['headers'],{'x-goog-api-key':'fixture-only'})
            self.assertNotIn('fixture-only',url+json.dumps(opts['json']))
            self.assertEqual(opts['json']['generationConfig']['responseMimeType'],'application/json')
        with closing(gemini.ledger()) as db:
            self.assertEqual(db.execute('SELECT input_tokens,output_tokens,thinking_tokens,cost_usd FROM calls').fetchone(),(20,10,5,0.00005))

    def test_daily_quota_not_retried(self):
        exhausted=self.response({'error':{'details':[{'violations':[{'quotaId':'RequestsPerDayPerProjectPerModel'}]}]}},429)
        with patch.object(httpx,'post',return_value=exhausted) as post:
            for _ in range(2):
                with self.assertRaises(gemini.Limited) as ctx:self.gen.structured('p',{}, {})
                self.assertEqual(ctx.exception.kind,'daily')
            self.assertEqual(post.call_count,1)

    def test_retry_after_and_unknown(self):
        resp=self.response({'error':{'details':[{'retryDelay':'22s'},{'violations':[{'quotaId':'TokenPerMinute'}]}]}},429,{'Retry-After':'30'})
        self.assertEqual(gemini.quota_error(resp,1).kind,'minute')
        self.assertGreaterEqual(gemini.quota_error(resp,1).delay,30)
        self.assertEqual(gemini.quota_error(self.response({},429),0).kind,'unknown')

    def test_minute_and_daily_local_budget(self):
        for field,kind in [('RPM','minute'),('RPD','daily')]:
            with patch.dict(os.environ,{'SMARTGYM_GEMINI_'+field:'1'}):
                gemini.reserve(field,50)
                with self.assertRaises(gemini.Limited) as ctx:gemini.reserve(field,50)
                self.assertEqual(ctx.exception.kind,kind)

    def test_token_budget(self):
        with patch.dict(os.environ,{'SMARTGYM_GEMINI_TPM':'60'}):
            gemini.reserve('model',50)
            with self.assertRaises(gemini.Limited):gemini.reserve('model',11)

    def test_batch_spaces_provider_calls_and_interactive_requests_do_not_wait(self):
        now=gemini.time.time()
        with patch.dict(os.environ,{'SMARTGYM_GEMINI_RPM':'15'}):
            with patch.object(gemini.time,'time',return_value=now):
                gemini.reserve('model',50)
            marker=gemini.batch_request.set(True)
            try:
                with patch.object(gemini.time,'time',return_value=now+2):
                    with self.assertRaises(gemini.Limited) as limited:
                        gemini.reserve('model',50)
                    self.assertEqual((limited.exception.kind,limited.exception.delay),('minute',3))
                with patch.object(gemini.time,'time',return_value=now+5):
                    gemini.reserve('model',50)
            finally:
                gemini.batch_request.reset(marker)
            with patch.object(gemini.time,'time',return_value=now+6):
                gemini.reserve('model',50)

    def test_incomplete_and_fabricated_citations(self):
        with patch.object(httpx,'post',return_value=self.response({'candidates':[{'finishReason':'MAX_TOKENS'}]})):
            with self.assertRaises(ProviderError):self.gen.structured('p',{}, {})
        answer={'answer':'claim [fake]','citations':['fake'],'insufficient_evidence':False}
        with patch.object(httpx,'post',return_value=self.candidate(answer)):
            with self.assertRaises(ProviderError):self.gen.generate('?',None,[{'chunk_id':'real','url':'https://example.test'}],[])

    def test_no_redirect_or_alternate_credentials(self):
        with patch.object(httpx,'post',return_value=self.response({},403)) as post:
            with self.assertRaises(ProviderError):self.gen.structured('p',{}, {})
            self.assertEqual(post.call_count,1)
            self.assertFalse(post.call_args.kwargs['follow_redirects'])

    def test_unavailable_is_retried_only_once(self):
        unavailable = self.response({},503)
        with patch.object(httpx,'post',side_effect=[unavailable,self.candidate({'ok':True})]) as post:
            with patch.object(gemini.time,'sleep'):
                self.assertEqual(self.gen.structured('p',{}, {}),{'ok':True})
            self.assertEqual(post.call_count,2)
        with patch.object(httpx,'post',return_value=unavailable) as post:
            with patch.object(gemini.time,'sleep'), self.assertRaises(ProviderError):
                self.gen.structured('p',{}, {})
            self.assertEqual(post.call_count,2)
