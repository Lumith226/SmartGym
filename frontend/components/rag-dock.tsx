'use client';

import * as React from 'react';
import Link from 'next/link';
import { ArrowUp, ChevronDown, ClipboardList, Clock, MessageCircle, Sparkles, Target, Trash2, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { saveConversationRemote } from '../app/hoi-dap/chat-history';
import type { Turn as SavedTurn } from '../app/hoi-dap/chat';
import { inferTask } from '../app/hoi-dap/chat-helpers';

type Reference = {
  number: number;
  title: string;
  publisher: string;
  url: string | null;
  pdf_page: number | null;
  section: string | null;
  excerpt: string;
};

type Answer = {
  reply: string;
  status: string;
  references: Reference[];
  user_notices: string[];
  generation_used?: boolean;
  provider?: string;
  model?: string;
  model_version?: string;
  kb_version?: string;
};

type Turn = {
  role: 'user' | 'assistant';
  content: string;
  answer?: Answer;
  durationMs?: number;
  attachment?: { name: string; type: string };
  timestamp?: number;
};

// Ready-made questions about an analysed video. Nothing is sent until the member picks one.
const sessionLine = (session: { errors: string[] }) =>
  session.errors.length ? `AI ghi nhận lỗi: ${session.errors.join(', ')}` : 'AI không ghi nhận lỗi';

// Source ids become the numbers of the list below the answer, and bullets get their own line.
const readable = (turn: Turn) => turn.role === 'user' ? turn.content
  : turn.content
    .replace(/\[([a-z0-9_]+_[0-9a-f]{8,})\]/g, (whole, id: string) => {
      const reference = turn.answer?.references?.find(item => (item as Reference & { chunk_id?: string }).chunk_id === id);
      return reference ? `[${reference.number}]` : '';
    })
    .replace(/(^|[.:!\]]) - /g, '$1\n- ');

const QUICK_QUESTIONS = [
  { label: 'Tôi đã tập sai ở đâu?', Icon: MessageCircle },
  { label: 'Tóm tắt kết quả tập luyện', Icon: ClipboardList },
  { label: 'Hướng dẫn tôi cải thiện động tác', Icon: Target },
] as const;

const ERROR_TEXT: Record<string, string> = {
  NO_RAW_OBSERVATION: 'Video này chưa có lượt tập hoàn chỉnh nên không có nhãn để giải thích.',
  RAG_EXERCISE_UNSUPPORTED: 'Hỏi đáp chưa hỗ trợ đọc kết quả của bài này.',
  RAG_DISABLED: 'Trợ lý chưa được bật.',
  RAG_NOT_READY: 'Kho tri thức chưa sẵn sàng. Câu hỏi của bạn vẫn được giữ để gửi lại.',
  RAG_TIMEOUT: 'Trợ lý trả lời quá lâu. Bạn có thể gửi lại.',
  RATE_LIMITED: 'Bạn đang gửi quá nhanh. Hãy chờ khoảng một phút.',
  UNAUTHENTICATED: 'Cần đăng nhập để hỏi về kết quả buổi tập của bạn.',
  VALIDATION_ERROR: 'Kiểm tra lại nội dung câu hỏi.',
  GEMINI_KNOWLEDGE_ONLY: 'Gemini API hiện chỉ nhận câu hỏi độc lập về kiến thức thể hình.',
  QWEN_KNOWLEDGE_ONLY: 'Qwen API hiện chỉ nhận câu hỏi độc lập về kiến thức thể hình.',
  GEMINI_DISABLED: 'Gemini API hiện chưa được bật trên máy chủ.',
  QWEN_DISABLED: 'Qwen API hiện chưa được bật trên máy chủ.',
};

export function RagDock({
  session,
  minimized = false,
  onToggleMinimize,
}: {
  /** The result on screen right now; questions are answered about exactly these numbers. */
  session?: { exercise: string; reps: number; errors: string[]; resultId?: string };
  minimized?: boolean;
  onToggleMinimize?: () => void;
}) {
  const [message, setMessage] = React.useState('');
  const [turns, setTurns] = React.useState<Turn[]>([]);
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState('');
  const [errorCode, setErrorCode] = React.useState('');
  const [expanded, setExpanded] = React.useState(false);
  const [elapsedDuration, setElapsedDuration] = React.useState(0);
  const pendingStartRef = React.useRef(0);
  const abortRef = React.useRef<AbortController | null>(null);
  // One saved conversation per dock session, listed with the others on the Hỏi đáp page.
  const chatId = React.useRef('');
  const poseConversation = React.useRef<{ id?: string; questions: string[] }>({ questions: [] });
  const scrollRef = React.useRef<HTMLDivElement | null>(null);
  async function send(text: string, withSession = Boolean(session)) {
    const question = text.trim();
    if (question.length < 2 || pending) return;
    if (withSession && !session?.resultId) {
      setError('Kết quả này chưa có bản ghi Pose. Hãy lưu kết quả video để hỏi về động tác.');
      return;
    }
    const resultId = withSession ? session?.resultId : undefined;
    if (poseConversation.current.id !== resultId) poseConversation.current = { id: resultId, questions: [] };
    const controller = new AbortController();
    abortRef.current = controller;
    pendingStartRef.current = Date.now();
    setElapsedDuration(0);
    setPending(true);
    setError('');
    setErrorCode('');
    setExpanded(true); // Khi ấn gửi chat thì mới mở to hơn để trả lời
    try {
      // Turns about an attached result stay out of what goes to the cloud model.
      const conversation = resultId
        ? poseConversation.current.questions.map(content => ({ role: 'user', content }))
        : turns
        .filter((t, i) => !t.attachment && !turns[i - 1]?.attachment)
        .slice(-8)
        .map(t => ({ role: t.role, content: t.content.slice(0, 3000) }));
      const res = await fetch('/api/v1/chat', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: controller.signal,
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({
          message: question.slice(0, 3000),
          task: inferTask(question, Boolean(resultId)),
          provider: 'gemini',
          poseResultIds: resultId ? [resultId] : [],
          conversation,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.code ?? 'RAG_UNAVAILABLE');
      if (resultId && poseConversation.current.id === resultId && data.status !== 'unavailable') {
        poseConversation.current.questions = [...poseConversation.current.questions, question.slice(0, 3000)].slice(-8);
      }
      const durationMs = Date.now() - pendingStartRef.current;
      const next: Turn[] = [
        ...turns,
        { role: 'user' as const, content: question, timestamp: Date.now(),
          ...(withSession && session ? { attachment: { name: session.exercise, type: sessionLine(session) } } : {}) },
        { role: 'assistant' as const, content: data.reply, answer: data as Answer, durationMs, timestamp: Date.now() },
      ];
      setTurns(next.slice(-20));
      chatId.current ||= crypto.randomUUID();
      const first = next[0].content;
      void saveConversationRemote(chatId.current, first.slice(0, 32).trim() + (first.length > 32 ? '…' : ''), next as unknown as SavedTurn[]);
      if (data.status !== 'unavailable') setMessage('');
    } catch (e) {
      if (!controller.signal.aborted) {
        const rawCode = (e as Error).message;
        setErrorCode(rawCode);
        setError(
          ERROR_TEXT[rawCode] ??
            'Trợ lý hiện chưa trả lời được. Câu hỏi của bạn vẫn được giữ lại.',
        );
      }
    } finally {
      setPending(false);
    }
  }

  if (minimized) {
    return null;
  }

  return (
    <div className="pointer-events-auto flex w-full flex-col">
      {/* Khung hội thoại mở rộng lên trên (chỉ mở to khi ấn gửi hoặc đã có tin nhắn) */}
      {expanded && (turns.length > 0 || pending || error) && (
        <div className="mb-2 flex max-h-[340px] flex-col overflow-hidden rounded-2xl border border-foreground/15 bg-card/95 text-foreground shadow-2xl backdrop-blur-2xl">
          <div className="flex items-center justify-between border-b border-foreground/10 px-3.5 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
              <Sparkles size={13} className="text-primary" />
              <span>Trợ lý SmartGym</span>
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setTurns([]);
                  chatId.current = '';
                  poseConversation.current = { questions: [] };
                  setError('');
                  setPending(false);
                  setExpanded(false);
                }}
                title="Bắt đầu cuộc mới (cuộc cũ vẫn nằm trong Hỏi đáp)"
                className="inline-flex h-6 px-1.5 items-center justify-center rounded text-[11px] text-muted-foreground hover:bg-foreground/10 hover:text-foreground transition-colors"
              >
                <Trash2 size={12} className="mr-1" />
                <span>Cuộc mới</span>
              </button>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                title="Thu gọn"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-foreground/10 hover:text-foreground transition-colors"
              >
                <ChevronDown size={14} />
              </button>
            </div>
          </div>

          <div ref={scrollRef} className="flex-1 space-y-2.5 overflow-y-auto p-3 text-xs [scrollbar-width:thin]">
            {turns.map((turn, i) => (
              <div key={i} className={cn('flex', turn.role === 'user' && 'justify-end')}>
                <div
                  className={cn(
                    'max-w-[88%] rounded-2xl px-3 py-1.5 text-[12px] leading-relaxed',
                    turn.role === 'user'
                      ? 'bg-[#e0183a] text-white shadow-xs'
                      : 'bg-muted/80 text-foreground border border-foreground/5',
                  )}
                >
                  <p className="m-0 whitespace-pre-wrap">{readable(turn)}</p>
                  {turn.answer?.references && turn.answer.references.length > 0 && (
                    <details className="mt-1 text-[10.5px] text-muted-foreground">
                      <summary className="cursor-pointer select-none font-semibold text-primary">
                        {turn.answer.references.length} nguồn tham khảo
                      </summary>
                      <ol className="m-0 mt-1 space-y-0.5 pl-3.5">
                        {turn.answer.references.map(ref => (
                          <li key={ref.number} value={ref.number}>
                            <strong className="text-foreground">{ref.title}</strong>
                            {ref.url && (
                              <a
                                href={ref.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="ml-1 text-primary font-semibold hover:underline"
                              >
                                [Xem]
                              </a>
                            )}
                          </li>
                        ))}
                      </ol>
                    </details>
                  )}
                  <div className="mt-1.5 flex items-center justify-between text-[10px] text-muted-foreground/80">
                    <span className="font-mono">{turn.role === 'assistant' ? (turn.answer?.generation_used ? 'Gemini' : 'SmartGym') : ''}</span>
                    {turn.durationMs != null && (
                      <span className="inline-flex items-center gap-1 font-mono">
                        <Clock size={10} />
                        <span>{(turn.durationMs / 1000).toFixed(1)}s</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
            {pending && (
              <div className="flex">
                <div className="flex items-center gap-1.5 rounded-2xl bg-muted px-3 py-1.5 text-xs text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary animate-ping" />
                  <span>Đang xử lý ({elapsedDuration}s)…</span>
                </div>
              </div>
            )}
            {error && (
              <p role="alert" className="m-0 text-xs text-rose-500">
                {error}
                {errorCode === 'UNAUTHENTICATED' && (
                  <>
                    {' '}
                    <Link href="/dang-nhap?next=%2F" className="text-primary font-semibold hover:underline">
                      Đăng nhập
                    </Link>
                  </>
                )}
              </p>
            )}
          </div>
        </div>
      )}

      {session && (
        <div className="mb-1.5 flex flex-col gap-1.5 rounded-2xl border border-foreground/15 bg-card/95 p-2.5 text-[11px] text-muted-foreground shadow-lg">
          <p className="m-0 text-xs font-semibold text-foreground">Bạn muốn tìm hiểu gì về kết quả buổi tập này?</p>
          <div className={cn('flex gap-1.5', turns.length ? 'flex-row flex-wrap' : 'flex-col')}>
            {QUICK_QUESTIONS.map(({ label, Icon }) => (
              <button key={label} type="button" disabled={pending}
                onClick={() => void send(label, true)}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-foreground/10 px-2.5 py-1.5 text-left text-foreground transition-colors hover:bg-foreground/10 disabled:opacity-50">
                <Icon size={12} className="shrink-0 text-primary" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Thanh nhập chat nhỏ gọn (chỉ cao ~40px), ôm sát mép phải */}
      <form
        onSubmit={e => {
          e.preventDefault();
          void send(message);
        }}
        className="flex items-center gap-1.5 rounded-2xl border border-foreground/15 bg-card/95 p-1.5 shadow-2xl backdrop-blur-2xl"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-primary/10 text-primary shrink-0">
          <Sparkles size={13} />
        </span>
        <input
          type="text"
          value={message}
          maxLength={2500}
          spellCheck={false}
          autoComplete="off"
          onChange={e => setMessage(e.target.value)}
          placeholder="Hỏi trợ lý SmartGym..."
          aria-label="Câu hỏi cho trợ lý SmartGym"
          className="flex-1 min-w-0 bg-transparent px-2 py-1 text-xs text-foreground outline-none placeholder:text-muted-foreground/60"
        />

        {turns.length > 0 && !expanded && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            title="Mở lại câu trả lời"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground hover:bg-foreground/10 hover:text-foreground transition-colors"
          >
            <ChevronDown size={13} className="rotate-180" />
          </button>
        )}
        <button
          type="submit"
          disabled={pending || message.trim().length < 2}
          title="Gửi câu hỏi"
          className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-primary text-primary-foreground shadow transition-all hover:bg-primary/90 disabled:opacity-30"
        >
          <ArrowUp size={13} />
        </button>
        {onToggleMinimize && (
          <button
            type="button"
            onClick={onToggleMinimize}
            title="Đóng trợ lý"
            className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted-foreground hover:bg-foreground/10 hover:text-foreground transition-colors"
          >
            <X size={13} />
          </button>
        )}
      </form>
    </div>
  );
}
