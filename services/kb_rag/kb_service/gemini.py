"""Gemini structured generation and a persistent quota ledger for one test project."""
import json
import math
import os
import random
import re
import sqlite3
import time
from contextlib import closing
from contextvars import ContextVar
from datetime import datetime, timedelta, time as midnight
from email.utils import parsedate_to_datetime
from pathlib import Path

import httpx
from pytz import timezone

usage_trace = ContextVar("usage_trace", default=None)
batch_request = ContextVar("batch_request", default=False)
pacific = timezone("America/Los_Angeles")


class Limited(RuntimeError):
    def __init__(self, kind, delay):
        self.kind = kind
        self.delay = max(1, math.ceil(delay))
        super().__init__(kind)


def next_day(now):
    tomorrow = datetime.fromtimestamp(now, pacific).date() + timedelta(days=1)
    return pacific.localize(datetime.combine(tomorrow, midnight())).timestamp()


def ledger():
    path = Path(os.environ["SMARTGYM_GEMINI_LEDGER"])
    db = sqlite3.connect(path, timeout=5)
    db.execute("""CREATE TABLE IF NOT EXISTS calls (
        model TEXT, started REAL, input_est INTEGER, input_tokens INTEGER,
        output_tokens INTEGER, thinking_tokens INTEGER, latency_ms INTEGER,
        status INTEGER, blocked_until REAL, quota_kind TEXT, cost_usd REAL)""")
    db.execute("CREATE INDEX IF NOT EXISTS by_model ON calls(model, started)")
    return db


def reserve(model, estimate):
    rpm, tpm, rpd = [int(os.environ["SMARTGYM_GEMINI_" + k]) for k in ("RPM","TPM","RPD")]
    if min(rpm, tpm, rpd) <= 0 or estimate > tpm:
        raise RuntimeError("Invalid Gemini limits or request too large")
    now = time.time()
    today = pacific.localize(datetime.combine(datetime.fromtimestamp(now, pacific).date(), midnight())).timestamp()
    with closing(ledger()) as db, db:
        db.execute("BEGIN IMMEDIATE")
        block = db.execute("SELECT quota_kind,blocked_until FROM calls WHERE model=? AND blocked_until>? ORDER BY blocked_until DESC LIMIT 1",(model,now)).fetchone()
        if block:
            raise Limited(block[0], block[1]-now)
        daily, = db.execute("SELECT count(*) FROM calls WHERE model=? AND started>=?",(model,today)).fetchone()
        if daily >= rpd:
            raise Limited("daily", next_day(now)-now)
        n, tokens, oldest, latest = db.execute(
            "SELECT count(*),coalesce(sum(coalesce(input_tokens,input_est)),0),min(started),max(started) "
            "FROM calls WHERE model=? AND started>?", (model,now-60)
        ).fetchone()
        if n >= rpm or tokens+estimate > tpm:
            raise Limited("minute", oldest+60-now)
        if batch_request.get() and latest is not None:
            # Space batch calls at 80% of RPM, including steps inside one answer.
            delay = latest + min(60, 75/rpm) - now
            if delay > 0:
                raise Limited("minute", delay)
        return db.execute("INSERT INTO calls(model,started,input_est) VALUES(?,?,?)",(model,now,estimate)).lastrowid


def quota_error(response, attempt):
    try:
        details = response.json().get("error", {}).get("details", [])
    except ValueError:
        details = []
    identifiers = " ".join(str(v.get("quotaId",""))+" "+str(v.get("quotaMetric",""))
                           for d in details for v in d.get("violations",[])).lower()
    now = time.time()
    delay = 2**attempt + random.uniform(0.2, 1)
    retry = response.headers.get("retry-after","")
    try:
        delay = max(delay, float(retry))
    except ValueError:
        try:
            delay = max(delay, parsedate_to_datetime(retry).timestamp()-now)
        except (TypeError, ValueError, OverflowError):
            pass
    for detail in details:
        value = str(detail.get("retryDelay",""))
        if re.fullmatch(r"[0-9]+(?:\.[0-9]+)?s",value):
            delay=max(delay,float(value[:-1]))
    if "perday" in identifiers or "per_day" in identifiers or "daily" in identifiers:
        return Limited("daily", max(delay,next_day(now)-now))
    return Limited("minute" if "minute" in identifiers else "unknown", delay)


def compatible_schema(value):
    if isinstance(value,list):
        return [compatible_schema(v) for v in value]
    if isinstance(value,dict):
        # Keep full Pydantic validation after parsing. Google accepts a JSON Schema subset.
        result = {}
        for k,v in value.items():
            if k in ("properties","$defs"):
                result[k] = {name:compatible_schema(field) for name,field in v.items()}
            elif k in ("type","enum","items","additionalProperties","required","anyOf","$ref",
                       "minimum","maximum","minItems","maxItems","description","title","format"):
                result[k] = compatible_schema(v)
            elif k == "const" and isinstance(v,str):
                result["enum"] = [v]
        return result
    return value


def structured(model, system, payload, schema, max_tokens, timeout):
    if not re.fullmatch(r"gemini-[a-zA-Z0-9._-]+",model):
        raise ValueError("Configure a Gemini model ID")
    key = Path(os.getenv("SMARTGYM_GEMINI_KEY_FILE","/run/secrets/gemini-api-key")).read_text(encoding="utf-8-sig").strip()
    if not key or not key.isascii() or any(c.isspace() for c in key):
        raise ValueError("Invalid Gemini secret file")
    body = {"systemInstruction":{"parts":[{"text":system}]},
            "contents":[{"role":"user","parts":[{"text":json.dumps(payload,ensure_ascii=False)}]}],
            "generationConfig":{"temperature":0,"maxOutputTokens":max_tokens,
                "responseMimeType":"application/json","responseJsonSchema":compatible_schema(schema)}}
    # Conservative preflight reservation; replace with server-reported prompt tokens on completion.
    estimate = len(json.dumps(body,ensure_ascii=False).encode()) + 32
    recovered_unavailable = False
    for attempt in range(3):
        for waits in range(5):
            try:
                ident = reserve(model,estimate)
                break
            except Limited as exc:
                if not batch_request.get() or exc.kind != "minute" or exc.delay > 65 or waits == 4:
                    raise
                time.sleep(exc.delay)

        start=time.monotonic()
        status=0
        usage={}
        limited=None
        unavailable_delay=None
        try:
            response=httpx.post("https://generativelanguage.googleapis.com/v1beta/models/"+model+":generateContent",
                                headers={"x-goog-api-key":key},json=body,timeout=timeout,follow_redirects=False,trust_env=False)
            status=response.status_code
            if status == 429:
                limited = quota_error(response, attempt)
            elif status == 503 and not recovered_unavailable and attempt < 2:
                unavailable_delay=quota_error(response,attempt).delay
                if unavailable_delay>15:
                    response.raise_for_status()
                recovered_unavailable = True
            else:
                response.raise_for_status()
                data=response.json()
                usage=data.get("usageMetadata",{})
                candidate=data["candidates"][0]
                if candidate.get("finishReason")!="STOP":
                    raise ValueError("Incomplete Gemini response")
                return json.loads("".join(p.get("text","") for p in candidate["content"]["parts"] if not p.get("thought")))
        finally:
            inp=usage.get("promptTokenCount")
            out=usage.get("candidatesTokenCount",0) if usage else None
            thinking=usage.get("thoughtsTokenCount",0) if usage else None
            rates=[os.getenv("SMARTGYM_GEMINI_USD_"+k+"_MTOK") for k in ("INPUT","OUTPUT")]
            cost=(inp*float(rates[0])+(out+thinking)*float(rates[1]))/1e6 if inp is not None and all(rates) else None
            trace = usage_trace.get()
            if trace is not None:
                trace.append(dict(status=status, input_tokens=inp, output_tokens=out, thinking_tokens=thinking,
                                  latency_ms=round((time.monotonic()-start)*1000), estimated_usd=cost))
            with closing(ledger()) as db, db:
                db.execute("UPDATE calls SET input_tokens=?,output_tokens=?,thinking_tokens=?,latency_ms=?,status=?,blocked_until=?,quota_kind=?,cost_usd=? WHERE rowid=?",
                           (inp,out,thinking,round((time.monotonic()-start)*1000),status,
                            time.time()+limited.delay if limited else None,limited.kind if limited else None,cost,ident))
        if limited is None:
            time.sleep(unavailable_delay if unavailable_delay is not None else random.uniform(0.5, 1.5))
            continue
        if limited.kind!="minute" or attempt==2 or limited.delay>(65 if batch_request.get() else 4):
            raise limited
        time.sleep(limited.delay)
