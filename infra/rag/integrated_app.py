"""Deployment wrapper; keep the evaluated kb_service module bytes unchanged."""
import hmac
import httpx
from fastapi import Header, HTTPException
from kb_service.config import Settings
from kb_service.app import app

settings = Settings.from_env()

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
                used, = db.execute('SELECT count(*) FROM calls WHERE model=? AND started>=?', (settings.chat_model, today)).fetchone()
                row = db.execute("SELECT max(blocked_until) FROM calls WHERE model=? AND quota_kind='daily' AND blocked_until>?",
                                 (settings.chat_model, now)).fetchone()
                blocked_until = row[0] if row else None
        except sqlite3.Error:
            raise HTTPException(503)
    resets = next_day(now)
    exhausted = used >= rpd or blocked_until is not None
    return {'provider': 'gemini', 'enabled': True, 'model': settings.chat_model, 'dailyLimit': rpd, 'perMinuteLimit': rpm,
            'usedToday': min(used, rpd), 'remainingToday': 0 if exhausted else rpd - used,
            'resetsAt': datetime.fromtimestamp(resets, timezone.utc).isoformat().replace('+00:00', 'Z')}
