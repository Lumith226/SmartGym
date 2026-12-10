import type { Turn } from './chat';
import type { StoredConversation } from './chat-helpers';

// Chat history saved per account by the Chat service (ADR 0035). Every call is best-effort:
// a failure keeps the conversation in this tab and never interrupts the answer.
const base = '/api/v1/chat/conversations';
type Summary = { id: string; title: string; createdAt: string; updatedAt: string };
const toStored = (item: Summary, turns?: Turn[]): StoredConversation => ({
  id: item.id, title: item.title, turns, createdAt: Date.parse(item.createdAt), updatedAt: Date.parse(item.updatedAt),
});

export async function listConversations(signal?: AbortSignal): Promise<StoredConversation[] | undefined> {
  const res = await fetch(base, { credentials: 'same-origin', signal }).catch(() => undefined);
  if (!res?.ok) return undefined;
  const data = await res.json() as { items?: Summary[] };
  return Array.isArray(data.items) ? data.items.map(item => toStored(item)) : undefined;
}

export async function fetchConversation(id: string): Promise<Turn[] | undefined> {
  const res = await fetch(`${base}/${encodeURIComponent(id)}`, { credentials: 'same-origin' }).catch(() => undefined);
  if (!res?.ok) return undefined;
  const data = await res.json() as { turns?: Turn[] };
  return Array.isArray(data.turns) ? data.turns : undefined;
}

const send = (method: string, path: string, body?: unknown) =>
  fetch(path, {
    method, credentials: 'same-origin',
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    headers: { 'x-smartgym-csrf': '1', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
  }).then(res => res.ok, () => false);

export const saveConversationRemote = (id: string, title: string, turns: Turn[]) =>
  send('PUT', `${base}/${encodeURIComponent(id)}`, { title, turns: turns.slice(-200) });
export const renameConversationRemote = (id: string, title: string) =>
  send('PATCH', `${base}/${encodeURIComponent(id)}`, { title });
export const deleteConversationRemote = (id: string) => send('DELETE', `${base}/${encodeURIComponent(id)}`);
