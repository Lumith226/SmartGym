import { pose, type Live } from '../app/app/tap-ai/pose-client';

/**
 * The studio's one connection to analysis. It speaks the studio's own message shape (configure / frame packets in,
 * `ready` / `result` out) but carries everything over a Pose live session, so the skeleton and feedback the user sees
 * and the result the server stores (with a code) come from the same frames. A session is opened with the first frame
 * and closed when the practice ends, so an idle page costs nothing.
 */

const PROTOCOL = 'smartgym.pose.v1';
// Bound memory when decoding a video faster than the CPU can infer it.
const MAX_BUFFER_BYTES = 32 * 1024 * 1024;
const MAX_FRAMES = 900;
const MEDIA_GAP_MS = 1; // the media clock only has to move forward
const HOLD_MS = 8000; // while paused, one frame now and then stops the server closing the idle session
const SETUP_WAIT_MS = 8000;
const FINISH_WAIT_MS = 8000;
// The engine confirms a rep only after it has seen some time past it, so a video ends with a still tail:
// up to 8 s, stopping once the count has not changed for 3 s.
const TAIL_FRAMES = 54, TAIL_QUIET_FRAMES = 20;
const TAIL_STEP_MS = 150;
const FRAME_TIMEOUT_MS = 16500;

export const OPEN = 1, CLOSED = 3;
type Pending = { frameId: number; timestamp: number; generation: number };
type Inner = {
  socket: WebSocket; ready: boolean; closed: boolean; finishing: boolean; seq: number; lastMs: number; origin: number | null;
  lastSentAt: number; pending: Pending | null; lastJpeg: ArrayBuffer | null; count: number;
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
  type Stream = {
    exercise: string; target?: string; source: 'camera' | 'video'; generation: number;
    inner: Inner | null; frames: number; bytes: number; chain: Promise<void>; stopped: boolean;
  };
  let config: Stream | null = null;
  let consent: string | null = null;
  let saving: Promise<string | null> | null = null;
  const link: PoseLink = {
    get readyState() { return state; },
    get bufferedAmount() { return config?.inner?.socket.bufferedAmount ?? 0; },
    onopen: null, onmessage: null, onclose: null, onerror: null,
    send(data) { if (state !== OPEN) return; if (typeof data === 'string') control(data); else enqueue(data); },
    close() {
      if (state === CLOSED) return;
      state = CLOSED;
      clearInterval(hold);
      cancel();
      queueMicrotask(() => link.onclose?.());
    },
    hasSession: () => Boolean(config?.inner || config?.frames),
    endSession,
  };
  const emit = (message: object) => { if (state === OPEN) link.onmessage?.({ data: JSON.stringify(message) }); };
  const fail = (text: string) => emit({ type: 'error', message: text });

  function drop(target: Inner | null) {
    if (!target || target.closed) return;
    target.closed = true;
    target.onFrame?.(); target.onReady?.(false); target.onFinished?.(null);
    try { target.socket.close(); } catch { /* already closed */ }
  }

  function control(text: string) {
    let message: Record<string, any>;
    try { message = JSON.parse(text); } catch { return; }
    if (message.type !== 'configure') return;
    const exercise = String(message.exercise);
    cancel();
    const next: Stream = { exercise, target: targets[exercise], source: message.source === 'video' ? 'video' : 'camera',
      generation: Number(message.generation), inner: null, frames: 0, bytes: 0, chain: Promise.resolve(), stopped: false };
    config = next;
    const ready = () => emit({ type: 'ready', exercise, source: next.source, generation: next.generation });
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
        pending: null, lastJpeg: null, count: 0, onReady: null, onFinished: null, onFrame: null };
      socket.onmessage = event => incoming(made, event.data);
      socket.onclose = socket.onerror = () => {
        if (made.closed) return;
        drop(made);
        if (config?.inner === made) abort(config, 'Mất kết nối. Phiên phân tích chưa được lưu.');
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
    if (message.type === 'error' || message.type === 'warning') {
      drop(made);
      if (config?.inner === made) abort(config, 'Không xử lý được khung hình. Phiên chưa được lưu.');
      return;
    }
    if (message.type === 'ack') return;
    if (message.type === 'frame' && message.frame_id === made.seq) {
      if (Number.isInteger(message.rep_count)) made.count = message.rep_count;
      made.onFrame?.();
    }
    const pending = made.pending;
    if (!pending || config?.inner !== made) return;
    if (message.type === 'frame' && message.frame_id === made.seq) {
      made.pending = null;
      if (Number.isInteger(message.rep_count)) made.count = message.rep_count;
      emit({ type: 'result', generation: pending.generation, frame_id: pending.frameId, timestamp: pending.timestamp, exercise: config?.exercise,
        found: message.found, keypoints: message.keypoints, rep_count: message.rep_count, just_finished_rep: message.just_finished_rep,
        completed_rep_results: message.completed_rep_results, state: message.state, result: message.result });
    }
  }

  function cancel() {
    if (!config) return;
    config.stopped = true;
    drop(config.inner);
    config = null;
  }

  function abort(stream: Stream, reason: string) {
    stream.stopped = true;
    drop(stream.inner);
    if (config === stream) { config = null; fail(reason); }
  }

  // Only an analysis result releases the next packet. An ACK confirms receipt only.
  function enqueue(blob: Blob) {
    const stream = config;
    if (!stream?.target) { fail('Bài tập chưa hỗ trợ phân tích trực tiếp.'); return; }
    if (stream.frames >= MAX_FRAMES || stream.bytes + blob.size > MAX_BUFFER_BYTES) {
      abort(stream, 'Hàng đợi đã đầy. Phiên chưa lưu. Hãy dùng chức năng phân tích toàn bộ video.');
      return;
    }
    stream.frames++; stream.bytes += blob.size;
    stream.chain = stream.chain.then(async () => {
      if (stream.stopped) return;
      const buffer = await blob.arrayBuffer();
      const size = new DataView(buffer).getUint32(0, true);
      const meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
      if (meta.generation !== stream.generation || stream.stopped) return;
      const current = stream.inner ?? await open(stream.target!);
      if (!current) throw new Error('LIVE_OPEN');
      if (stream.stopped) { drop(current); return; }
      stream.inner = current;
      await processFrame(current, buffer.slice(4 + size), meta, stream.source);
    }).catch(() => abort(stream, 'Không nhận được kết quả phân tích. Phiên chưa được lưu.'))
      .finally(() => { stream.frames--; stream.bytes -= blob.size; });
  }

  function processFrame(current: Inner, jpeg: ArrayBuffer, meta: { frame_id: number; timestamp: number; generation: number },
    source: 'camera' | 'video', still = false) {
    return new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => drop(current), FRAME_TIMEOUT_MS);
      current.onFrame = () => {
        clearTimeout(timer);
        current.onFrame = null;
        if (current.closed) reject(new Error('LIVE_CLOSED')); else resolve();
      };
      try { send(current, jpeg, meta, source, still); } catch { drop(current); }
    });
  }

  function send(current: Inner, jpeg: ArrayBuffer, meta: { frame_id: number; timestamp: number; generation: number }, source: 'camera' | 'video', keepAlive = false) {
    let ms = Math.round(meta.timestamp * 1000);
    if (source === 'camera') { current.origin ??= ms; ms -= current.origin; }
    ms = Math.max(ms, current.lastMs < 0 ? 0 : current.lastMs + MEDIA_GAP_MS);
    if (ms > 900000 || current.closed || current.socket.readyState !== WebSocket.OPEN) throw new Error('LIVE_CLOSED');
    const packet = new ArrayBuffer(12 + jpeg.byteLength);
    const view = new DataView(packet);
    current.seq += 1;
    view.setUint32(0, current.seq);
    view.setBigUint64(4, BigInt(ms));
    new Uint8Array(packet, 12).set(new Uint8Array(jpeg));
    current.lastMs = ms; current.lastSentAt = performance.now(); current.lastJpeg = jpeg;
    current.pending = keepAlive ? null : { frameId: meta.frame_id, timestamp: meta.timestamp, generation: meta.generation };
    current.socket.send(packet);
  }

  const hold = setInterval(() => {
    const stream = config;
    const current = stream?.inner;
    if (!stream || stream.frames || !current?.lastJpeg || current.closed || current.onFrame) return;
    if (performance.now() - current.lastSentAt < HOLD_MS) return;
    stream.chain = processFrame(current, current.lastJpeg!, { frame_id: 0, timestamp: (current.lastMs + 1) / 1000, generation: 0 }, 'video', true)
      .catch(() => abort(stream, 'Phiên tạm dừng đã mất kết nối.'));
  }, 2000);

  function endSession(save: boolean): Promise<string | null> {
    const stream = config;
    if (!save) { cancel(); return Promise.resolve(null); }
    if (!stream) return saving ?? Promise.resolve(null);
    config = null;
    const task = finish(stream).finally(() => { if (saving === task) saving = null; });
    saving = task;
    return task;
  }

  async function finish(stream: Stream): Promise<string | null> {
    await stream.chain;
    const current = stream.inner;
    if (!current?.lastJpeg || current.closed || stream.stopped) return null;
    // Flush only after all original frames.
    let count = current.count, quiet = 0;
    try {
      for (let i = 0; i < TAIL_FRAMES && quiet < TAIL_QUIET_FRAMES; i++) {
        await processFrame(current, current.lastJpeg!, { frame_id: 0, timestamp: (current.lastMs + TAIL_STEP_MS) / 1000, generation: 0 }, 'video', true);
        if (current.count === count) quiet++; else { count = current.count; quiet = 0; }
      }
    } catch { drop(current); return null; }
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
