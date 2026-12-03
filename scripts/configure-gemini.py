"""Enable one explicitly selected test project. Never pass an API key on the command line."""
import argparse
import re
import sys
from pathlib import Path
from tempfile import NamedTemporaryFile
from dotenv import set_key

root = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--vault', type=Path, required=True, help='Private, access-controlled file outside the repository')
parser.add_argument('--row', type=int, required=True)
parser.add_argument('--model', required=True)
for flag in ('rpm','tpm','rpd'):
    parser.add_argument('--'+flag, type=int, required=True)
for flag in ('input-price','output-price'):
    parser.add_argument('--'+flag, type=float, required=True, help='USD per million tokens; zero for free tier')
parser.add_argument('--native-web', type=Path, help='Existing Windows SmartGym-Web checkout, alternatively configure Docker')
args = parser.parse_args()
vault = args.vault.resolve()
if vault.is_relative_to(root) or not re.fullmatch(r'gemini-[\w.-]+',args.model):
    sys.exit('Invalid vault location or Gemini model ID')
keys = [line.strip() for line in vault.read_text(encoding='utf-8-sig').splitlines() if line.strip()]
if not 1 <= args.row <= len(keys) or min(args.rpm,args.tpm,args.rpd)<1:
    sys.exit('Invalid project row or limits')
if not all(0 <= price < float('inf') for price in (args.input_price,args.output_price)):
    sys.exit('Invalid prices')
key = keys[args.row-1]
if not re.fullmatch(r'[A-Za-z0-9_./+=-]{20,}',key):
    sys.exit('Invalid secret file format')
private = vault.parent
active = private / 'active.secret'
if active.exists() and active.read_text().strip()!=key:
    sys.exit('A different project is already configured. Project rotation is disabled.')
web = args.native_web.resolve() if args.native_web else root
settings = web/'.env'
if not settings.is_file():
    sys.exit('Prepare the deployment before configuring Gemini')
# Write atomically; inherit private directory ACL on Windows, mode 0600 on POSIX.
if not active.exists():
    with NamedTemporaryFile(mode='w',dir=private,delete=False,encoding='ascii') as handle:
        handle.write(key)
        temporary=Path(handle.name)
    temporary.replace(active)
common = {'SMARTGYM_GEMINI_MODEL':args.model,
          'SMARTGYM_GEMINI_RPM':str(args.rpm),'SMARTGYM_GEMINI_TPM':str(args.tpm),
          'SMARTGYM_GEMINI_RPD':str(args.rpd),'SMARTGYM_GEMINI_USD_INPUT_MTOK':str(args.input_price),
          'SMARTGYM_GEMINI_USD_OUTPUT_MTOK':str(args.output_price)}
def update(path,values):
    for name,value in values.items():
        set_key(str(path),name,value)
if args.native_web:
    service=web.parent/'smart-gym-ai/services/kb_rag/.env'
    if not service.exists():
        sys.exit('Missing native RAG environment')
    update(service,{**common,'KB_LLM_PROVIDER':'gemini','SMARTGYM_GEMINI_KEY_FILE':str(active),
                    'SMARTGYM_GEMINI_LEDGER':str(private/'gemini-usage.sqlite')})
update(settings,{**common,'SMARTGYM_GEMINI_ACTIVE_FILE':active.as_posix(),
                 'SMARTGYM_CHAT_PROVIDER':'gemini','SMARTGYM_GEMINI_ENABLED':'true'})
print('Configured the selected test project. Restart the deployment to activate it.')
