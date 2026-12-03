// Renders the Alertmanager config with a Telegram receiver (T76).
//   SMARTGYM_TELEGRAM_CHAT_ID=-100123 SMARTGYM_TELEGRAM_BOT_TOKEN_FILE=path node scripts/render-alertmanager.mjs
// Writes .local/compose/alertmanager/{alertmanager.yml,telegram-token}; then start the stack with
// SMARTGYM_ALERTMANAGER_CONFIG_FILE=/run/alertmanager/alertmanager.yml. Without these variables
// Alertmanager keeps infra/ops/alertmanager.yaml, which only shows alerts in its own UI.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const chatId = process.env.SMARTGYM_TELEGRAM_CHAT_ID;
const tokenFile = process.env.SMARTGYM_TELEGRAM_BOT_TOKEN_FILE;
if (!chatId || !/^-?\d{1,20}$/.test(chatId) || !tokenFile) {
  console.error('Set SMARTGYM_TELEGRAM_CHAT_ID (numeric) and SMARTGYM_TELEGRAM_BOT_TOKEN_FILE');
  process.exit(2);
}
const token = (await readFile(tokenFile, 'utf8')).trim();
if (!/^\d+:[A-Za-z0-9_-]{30,}$/.test(token)) { console.error('The bot token file does not hold a Telegram bot token'); process.exit(2); }

const directory = join(process.env.SMARTGYM_CONFIG_DIR ?? '.local/compose', 'alertmanager');
await mkdir(directory, { recursive: true });
await writeFile(join(directory, 'telegram-token'), token + '\n', { mode: 0o600 });
await writeFile(join(directory, 'alertmanager.yml'), `route:
  receiver: telegram
  group_by: [alertname, service_name]
  group_wait: 15s
  group_interval: 5m
  repeat_interval: 4h
receivers:
  - name: telegram
    telegram_configs:
      - bot_token_file: /run/alertmanager/telegram-token
        chat_id: ${chatId}
        parse_mode: HTML
        send_resolved: true
        message: |-
          {{ if eq .Status "firing" }}🔴{{ else }}✅{{ end }} <b>{{ .CommonLabels.alertname }}</b> ({{ .Status }})
          {{ range .Alerts }}• {{ .Labels.service_name }}: {{ .Annotations.summary }}
          {{ end }}
`, { mode: 0o644 });
console.log('Alertmanager Telegram config written to ' + directory);
