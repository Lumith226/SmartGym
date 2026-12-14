import { pose, type Live } from '../app/app/tap-ai/pose-client';

/**
 * The studio's one connection to analysis. It speaks the studio's own message shape (configure / frame packets in,
 * `ready` / `result` out) but carries everything over a Pose live session, so the skeleton and feedback the user sees
 * and the result the server stores (with a code) come from the same frames. A session is opened with the first frame
 * and closed when the practice ends, so an idle page costs nothing.
 */

const PROTOCOL = 'smartgym.pose.v1';
const MAX_WIDTH = 640, MAX_HEIGHT = 480;
const FRAME_GAP_MS = 0; // no pacing of our own: the server keeps one frame in flight and drops the rest
const MEDIA_GAP_MS = 1; // the media clock only has to move forward
const HOLD_MS = 8000; // while paused, one frame now and then stops the server closing the idle session
const SETUP_WAIT_MS = 8000;
const FINISH_WAIT_MS = 8000;
const TAIL_FRAMES = 5; // the engine confirms a rep a moment after it ends, so the last one needs a short still tail
const TAIL_STEP_MS = 150;
const TAIL_BUDGET_MS = 4000;

export const OPEN = 1, CLOSED = 3;
type Pending = { frameId: number; timestamp: number; generation: number };
type Inner = {
  socket: WebSocket; ready: boolean; closed: boolean; finishing: boolean; seq: number; lastMs: number; origin: number | null;
  lastSentAt: number; pending: Pending | null; acked: boolean; lastJpeg: ArrayBuffer | null; count: number;
  onReady: ((ok: boolean) => void) | null; onFinished: ((id: string | null) => void) | null; onFrame: (() => void) | null;
};

export type PoseLink = {
  readonly readyState: number;
  readonly bufferedAmount: number;
  onopen: (() => void) | null;
  onmessage: ((event: { data: string }) => void) | null;
  onclose: (() => void) | null;
  onerror: (() => void) | null;
  send(data: string | Blob): void;
  close(): void;
  /** True while a server session exists, so there is something to store. */
  hasSession(): boolean;
  /** Ends the practice: stores the result and returns its code (null when it could not), or drops it with `save` false. */
  endSession(save: boolean): Promise<string | null>;
};

export function openPoseLink(targets: Record<string, string>): PoseLink {
  let state = OPEN;
  let inner: Inner | null = null;
  let config: { exercise: string; target: string | undefined; source: 'camera' | 'video'; generation: number } | null = null;
  let consent: string | null = null;
  let creating: Promise<Inner | null> | null = null;
  let busy = false;
  const link: PoseLink = {
    get readyState() { return state; },
    get bufferedAmount() { return inner?.socket.bufferedAmount ?? 0; },
    onopen: null, onmessage: null, onclose: null, onerror: null,
    send(data) { if (state !== OPEN) return; if (typeof data === 'string') control(data); else void frame(data); },
    close() {
      if (state === CLOSED) return;
      state = CLOSED;
      clearInterval(hold);
      drop(inner);
      inner = null;
      queueMicrotask(() => link.onclose?.());
    },
    hasSession: () => Boolean(inner),
    endSession,
  };
  const emit = (message: object) => { if (state === OPEN) link.onmessage?.({ data: JSON.stringify(message) }); };
  const fail = (text: string) => emit({ type: 'error', message: text });

  function drop(target: Inner | null) {
    if (!target || target.closed) return;
    target.closed = true;
    target.onReady?.(false); target.onFinished?.(null);
    try { target.socket.close(); } catch { /* already closed */ }
  }

  function control(text: string) {
    let message: Record<string, any>;
    try { message = JSON.parse(text); } catch { return; }
    if (message.type !== 'configure') return;
    const exercise = String(message.exercise);
    const next = { exercise, target: targets[exercise], source: message.source === 'video' ? 'video' as const : 'camera' as const, generation: Number(message.generation) };
    const previous = config;
    config = next;
    const ready = () => emit({ type: 'ready', exercise, source: next.source, generation: next.generation });
    if (inner && previous?.target !== next.target) { drop(inner); inner = null; }
    if (inner && inner.ready && !inner.finishing) {
      // Same exercise, new stretch of the clock (a seek or a restart): the server starts a new segment and keeps its count.
      inner.onReady = ok => { if (ok) ready(); else fail('Phiên phân tích đã đóng.'); };
      inner.pending = null; inner.lastMs = -1;
      try { inner.socket.send(JSON.stringify({ type: 'reset' })); } catch { drop(inner); inner = null; ready(); }
      return;
    }
    queueMicrotask(ready);
  }

  async function open(target: string): Promise<Inner | null> {
    try {
      consent ??= (await pose<{ consentVersion: string }>('/capabilities')).consentVersion;
      const session = await pose<Live>('/live-sessions', { key: crypto.randomUUID(), body: { exerciseId: target, consentVersion: consent } });
      const url = new URL(session.streamPath, window.location.origin);
      url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
      const socket = new WebSocket(url, PROTOCOL);
      socket.binaryType = 'arraybuffer';
      const made: Inner = { socket, ready: false, closed: false, finishing: false, seq: 0, lastMs: -1, origin: null, lastSentAt: -Infinity,
        pending: null, acked: false, lastJpeg: null, count: 0, onReady: null, onFinished: null, onFrame: null };
      socket.onmessage = event => incoming(made, event.data);
      socket.onclose = socket.onerror = () => {
        if (made.closed) return;
        made.closed = true;
        made.onReady?.(false); made.onFinished?.(null);
        if (inner === made) { inner = null; if (!made.finishing) fail('Phiên phân tích với máy chủ đã đóng. Kết quả đến lúc này vẫn được lưu.'); }
      };
      return await new Promise<Inner | null>(resolve => {
        const timer = setTimeout(() => { drop(made); resolve(null); }, SETUP_WAIT_MS);
        made.onReady = ok => { clearTimeout(timer); made.onReady = null; resolve(ok ? made : null); };
      });
    } catch { return null; }
  }

  function incoming(made: Inner, data: unknown) {
    if (typeof data !== 'string') return;
    let message: Record<string, any>;
    try { message = JSON.parse(data); } catch { return; }
    if (message.type === 'ready') { made.ready = true; made.onReady?.(true); return; }
    if (message.type === 'finished' && typeof message.resultId === 'string') { made.onFinished?.(message.resultId); return; }
    if (message.type === 'error') {
      if (made.finishing) return;
      drop(made); if (inner === made) inner = null;
      fail('Phiên phân tích bị máy chủ đóng (' + String(message.code ?? '') + ').');
      return;
    }
    if (message.type === 'ack') { made.acked = true; return; }
    if (message.type === 'frame' && message.frame_id === made.seq) {
      if (Number.isInteger(message.rep_count)) made.count = message.rep_count;
      made.onFrame?.();
    }
    const pending = made.pending;
    if (!pending) return;
    if (message.type === 'frame' && message.frame_id === made.seq) {
      made.pending = null;
      if (Number.isInteger(message.rep_count)) made.count = message.rep_count;
      emit({ type: 'result', generation: pending.generation, frame_id: pending.frameId, timestamp: pending.timestamp, exercise: config?.exercise,
        found: message.found, keypoints: message.keypoints, rep_count: message.rep_count, just_finished_rep: message.just_finished_rep,
        completed_rep_results: message.completed_rep_results, state: message.state, result: message.result });
    } else if (message.type === 'warning' && !made.acked) {
      // The server skipped the frame (pace or size): answer "nothing seen" so the studio carries on with the next one.
      made.pending = null;
      emit({ type: 'result', generation: pending.generation, frame_id: pending.frameId, timestamp: pending.timestamp, exercise: config?.exercise,
        found: false, keypoints: [], rep_count: made.count, just_finished_rep: false, completed_rep_results: [], state: 'READY', result: null });
    }
  }

  async function frame(blob: Blob) {
    if (busy) return;
    if (!config?.target) { fail('Bài tập này chưa hỗ trợ phân tích trực tiếp.'); return; }
    busy = true;
    const cfg = config;
    try {
      const buffer = await blob.arrayBuffer();
      const metaLength = new DataView(buffer).getUint32(0, true);
      const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, metaLength))) as { frame_id: number; timestamp: number; generation: number };
      const jpeg = buffer.slice(4 + metaLength);
      if (!inner) {
        creating ??= open(cfg.target!).finally(() => { creating = null; });
        const made = await creating;
        if (!made) { fail('Chưa mở được phiên phân tích với máy chủ. Hãy thử lại.'); return; }
        if (state !== OPEN || config !== cfg) return;
        inner = made;
      }
      const current = inner;
      if (!current || current.closed) return;
      send(current, jpeg, meta, cfg.source);
    } catch { fail('Gói hình không đọc được.'); } finally { busy = false; }
  }

  function send(current: Inner, jpeg: ArrayBuffer, meta: { frame_id: number; timestamp: number; generation: number }, source: 'camera' | 'video', keepAlive = false) {
    let ms = Math.round(meta.timestamp * 1000);
    if (source === 'camera') { current.origin ??= ms; ms -= current.origin; }
    ms = Math.max(ms, current.lastMs < 0 ? 0 : current.lastMs + MEDIA_GAP_MS);
    if (ms > 900000) { fail('Phiên phân tích đã quá dài. Hãy kết thúc rồi bắt đầu lại.'); return; }
    const wait = Math.max(0, current.lastSentAt + FRAME_GAP_MS - performance.now());
    const go = () => {
      if (current.closed || current.socket.readyState !== WebSocket.OPEN) return;
      const packet = new ArrayBuffer(12 + jpeg.byteLength);
      const view = new DataView(packet);
      current.seq += 1;
      view.setUint32(0, current.seq);
      view.setBigUint64(4, BigInt(ms));
      new Uint8Array(packet, 12).set(new Uint8Array(jpeg));
      current.lastMs = ms; current.lastSentAt = performance.now(); current.acked = false; current.lastJpeg = jpeg;
      current.pending = keepAlive ? null : { frameId: meta.frame_id, timestamp: meta.timestamp, generation: meta.generation };
      current.socket.send(packet);
    };
    if (wait > 0) setTimeout(go, wait); else go();
  }

  const hold = setInterval(() => {
    const current = inner;
    if (!current || !current.ready || current.closed || current.finishing || current.pending || !current.lastJpeg) return;
    if (performance.now() - current.lastSentAt < HOLD_MS) return;
    send(current, current.lastJpeg, { frame_id: 0, timestamp: (current.lastMs + 100) / 1000, generation: 0 }, 'video', true);
  }, 2000);

  // Re-send the last picture a few times (the same way the pause keep-alive does) so the engine can confirm a rep that
  // ended just before the practice was closed. It adds no movement of its own; it only gives the cutter time to settle.
  async function drainTail(current: Inner) {
    if (!current.lastJpeg || current.closed) return;
    const deadline = performance.now() + TAIL_BUDGET_MS;
    for (let i = 0; i < TAIL_FRAMES && performance.now() < deadline && !current.closed; i++) {
      await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, Math.min(2000, Math.max(0, deadline - performance.now())));
        current.onFrame = () => { clearTimeout(timer); resolve(); };
        send(current, current.lastJpeg!, { frame_id: 0, timestamp: (current.lastMs + TAIL_STEP_MS) / 1000, generation: 0 }, 'video', true);
      });
    }
    current.onFrame = null;
  }

  async function endSession(save: boolean): Promise<string | null> {
    const current = inner;
    inner = null;
    if (!current || current.closed) return null;
    if (!save || !current.ready) { drop(current); return null; }
    await drainTail(current);
    if (current.closed) return null;
    current.finishing = true; current.pending = null;
    return new Promise<string | null>(resolve => {
      const timer = setTimeout(() => { resolve(null); drop(current); }, FINISH_WAIT_MS);
      current.onFinished = id => { clearTimeout(timer); resolve(id); };
      try { current.socket.send(JSON.stringify({ type: 'finish' })); } catch { clearTimeout(timer); resolve(null); drop(current); }
    }).finally(() => drop(current));
  }

  queueMicrotask(() => link.onopen?.());
  return link;
}
