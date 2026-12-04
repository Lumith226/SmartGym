'use client';

import {
  useEffect,
  useRef,
  useState,
  useCallback,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { toast } from '../../lib/toast';
import {
  Activity,
  SquarePen,
  ChevronDown,
  Square,
  ArrowUp,
  ThumbsUp,
  ThumbsDown,
  Copy,
  Check,
  PanelLeft,
  Sparkles,
  Search,
  Clock,
  Cloud,
  Trash2,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger } from '../../components/ui/select';
import { OllamaRuntime } from './ollama-runtime';
import { GeminiUsageChip, quotaExhaustedMessage, useGeminiUsage } from './gemini-usage';
import { cn } from '../../lib/utils';
import {
  exerciseNames,
  formatDuration,
  FormattedContent,
  inferTask,
  resolveAnswerModel,
  taskLabels,
  type StoredConversation,
} from './chat-helpers';
import { deleteConversationRemote, fetchConversation, listConversations, saveConversationRemote } from './chat-history';

export type Task = 'knowledge' | 'score' | 'summary' | 'practice';

export type Reference = {
  number: number;
  title: string;
  publisher: string;
  url: string | null;
  pdf_page: number | null;
  section: string | null;
  excerpt: string;
};

export type Answer = {
  reply: string;
  task: Task;
  status: string;
  generation_used: boolean;
  generation_mode?: string;
  kb_version: string;
  model_version?: string;
  provider?: string;
  model?: string;
  references: Reference[];
  user_notices: string[];
  session: {
    penalty_total: null;
    scoring_policy: null;
    errors: { name_vi: string; observed_units: number }[];
  };
};

export type Turn = {
  role: 'user' | 'assistant';
  content: string;
  attachment?: { name: string; type: string };
  answer?: Answer;
  timestamp?: number;
  durationMs?: number;
};

export type Selection = { id: string; name: string };

export function Chat({
  resultIds,
  invalidSelection = false,
  initialPrompt,
  qwenEnabled: initialQwen = false,
  geminiEnabled: initialGemini = false,
}: {
  resultIds: string[];
  invalidSelection?: boolean;
  initialPrompt?: string;
  qwenEnabled?: boolean;
  geminiEnabled?: boolean;
}) {
  const [qwenEnabled, setQwenEnabled] = useState(initialQwen);
  const [geminiEnabled, setGeminiEnabled] = useState(initialGemini);
  const [message, setMessage] = useState(initialPrompt ?? '');
  const [promptBanner, setPromptBanner] = useState(Boolean(initialPrompt));
  const [savedBodyGoal, setSavedBodyGoal] = useState<{
    sex: string; age: number; heightCm: number; weightKg: number;
    bmi: number; tdee: number; targetCalories: number; goal: string;
    waterMl: number; macros: { proteinGrams: number; carbsGrams: number; fatGrams: number };
  } | null>(null);
  const [provider, setProvider] = useState<'ollama' | 'qwen' | 'gemini'>(
    initialGemini ? 'gemini' : initialQwen ? 'qwen' : 'ollama',
  );
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState(
    invalidSelection ? 'Liên kết kết quả tập không hợp lệ.' : '',
  );
  const [pending, setPending] = useState(false);
  const [attached, setAttached] = useState<Selection[]>([]);
  const cloudProvider = provider !== 'ollama';
  const providerName = provider === 'gemini' ? 'Gemini API' : 'Qwen API';
  const [usageVersion, setUsageVersion] = useState(0);
  const geminiUsage = useGeminiUsage(provider === 'gemini' && geminiEnabled, usageVersion);
  const cloudHost = provider === 'gemini' ? 'Google' : 'Alibaba Cloud';
  const cloudKnowledgeOnly = cloudProvider && attached.length > 0;
  const [selecting, setSelecting] = useState(resultIds.length > 0);
  const [blockedSelection, setBlockedSelection] = useState(
    invalidSelection || resultIds.length > 0,
  );

  // Modern chat history sidebar state (NO MOCK DATA)
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [historyQuery, setHistoryQuery] = useState('');
  useEffect(() => {
    if (window.matchMedia('(max-width: 767px)').matches) setSidebarOpen(false);
  }, []);

  useEffect(() => {
    fetch('/api/v1/chat', { credentials: 'same-origin' })
      .then(async (res) => {
        if (!res.ok) return;
        const data = await res.json();
        if (data?.qwenEnabled !== undefined) setQwenEnabled(Boolean(data.qwenEnabled));
        if (data?.geminiEnabled !== undefined) setGeminiEnabled(Boolean(data.geminiEnabled));
      })
      .catch(() => undefined);
  }, []);
  const [conversations, setConversations] = useState<StoredConversation[]>([]);
  const [activeChatId, setActiveChatId] = useState<string>('new');
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [feedbackState, setFeedbackState] = useState<Record<number, 'up' | 'down'>>({});
  const [expandedUserTurns, setExpandedUserTurns] = useState<Record<number, boolean>>({});
  const [openReasoning, setOpenReasoning] = useState<Record<number, boolean>>({});
  const [openReferences, setOpenReferences] = useState<Record<number, boolean>>({});
  const [elapsedDuration, setElapsedDuration] = useState<number>(0);
  const pendingStartRef = useRef<number>(0);

  // Resizable sidebar state
  const [sidebarWidth, setSidebarWidth] = useState<number>(260);
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const sidebarRef = useRef<HTMLElement>(null);

  const generation = useRef(0);
  const inFlight = useRef<AbortController | undefined>(undefined);
  const pendingDraft = useRef<{ question: string; turns: Turn[] } | undefined>(undefined);
  const selection = useRef<AbortController | undefined>(undefined);
  const active = useRef(false);
  const focusInput = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem('smartgym_preferred_provider');
      if ((saved === 'qwen' && qwenEnabled) || (saved === 'gemini' && geminiEnabled)) {
        setProvider(saved);
      } else {
        setProvider(geminiEnabled ? 'gemini' : qwenEnabled ? 'qwen' : 'ollama');
      }
    } catch {}
  }, [qwenEnabled, geminiEnabled]);

  useEffect(() => {
    fetch('/api/v1/progress/metrics/goal', { credentials: 'same-origin', cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (data?.goal && typeof data.goal.bmi === 'number') setSavedBodyGoal(data.goal);
      })
      .catch(() => {});
  }, []);

  // Layout preferences may persist; transcript content stays in this tab (ADR 0023).
  useEffect(() => {
    try {
      const savedWidth = localStorage.getItem('smartgym.chat.sidebar-width');
      if (savedWidth) {
        const val = parseInt(savedWidth, 10);
        if (val >= 180 && val <= 560) setSidebarWidth(val);
      }
    } catch {
      // Ignore
    }

  }, []);

  // Bộ đếm thời gian tải khi đang xử lý câu trả lời
  useEffect(() => {
    if (!pending) return;
    const interval = setInterval(() => {
      const sec = Math.max(0, (Date.now() - pendingStartRef.current) / 1000);
      setElapsedDuration(Number(sec.toFixed(1)));
    }, 100);
    return () => clearInterval(interval);
  }, [pending]);

  // Xử lý kéo thanh trượt mở rộng / thu gọn thanh lịch sử
  const startResizing = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  }, []);

  useEffect(() => {
    if (!isResizing) return;

    function handleMouseMove(e: MouseEvent) {
      if (!sidebarRef.current) return;
      const sidebarLeft = sidebarRef.current.getBoundingClientRect().left;
      const newWidth = e.clientX - sidebarLeft;

      if (newWidth < 140) {
        setSidebarOpen(false);
      } else {
        if (!sidebarOpen) setSidebarOpen(true);
        const clamped = Math.max(180, Math.min(560, newWidth));
        setSidebarWidth(clamped);
      }
    }

    function handleMouseUp() {
      setIsResizing(false);
    }

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    document.body.classList.add('cursor-col-resize-adaptive');
    document.body.style.userSelect = 'none';

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      document.body.classList.remove('cursor-col-resize-adaptive');
      document.body.style.userSelect = '';
      try {
        localStorage.setItem('smartgym.chat.sidebar-width', sidebarWidth.toString());
      } catch {
        // Ignore
      }
    };
  }, [isResizing, sidebarOpen, sidebarWidth]);

  // Load this account's saved conversations (titles only; turns load when one is opened).
  useEffect(() => {
    const controller = new AbortController();
    void listConversations(controller.signal).then(items => {
      if (items) setConversations(prev => [...prev, ...items.filter(item => !prev.some(c => c.id === item.id))]);
    });
    return () => controller.abort();
  }, []);

  const saveConversation = useCallback(
    (newTurns: Turn[]) => {
      if (!newTurns.length) return;
      const chatId = !activeChatId || activeChatId === 'new' ? crypto.randomUUID() : activeChatId;
      setActiveChatId(chatId);
      const firstUser = newTurns.find((t) => t.role === 'user');
      const remoteTitle = firstUser
        ? firstUser.content.slice(0, 32).trim() + (firstUser.content.length > 32 ? '…' : '')
        : 'Cuộc trò chuyện mới';
      void saveConversationRemote(chatId, remoteTitle || 'Cuộc trò chuyện mới', newTurns);
      try {
        setConversations((prev) => {
          let list = [...prev];

          const firstUserTurn = newTurns.find((t) => t.role === 'user');
          const title = firstUserTurn
            ? firstUserTurn.content.slice(0, 32).trim() + (firstUserTurn.content.length > 32 ? '…' : '')
            : 'Cuộc trò chuyện mới';

          const existingIndex = list.findIndex((c) => c.id === chatId);
          const updatedItem: StoredConversation = {
            id: chatId,
            title,
            turns: newTurns,
            createdAt: existingIndex >= 0 ? list[existingIndex].createdAt : Date.now(),
            updatedAt: Date.now(),
          };

          if (existingIndex >= 0) {
            list[existingIndex] = updatedItem;
          } else {
            list.unshift(updatedItem);
          }
          list = list.slice(0, 30);
          return list;
        });
      } catch {}
    },
    [activeChatId],
  );

  useEffect(() => {
    if (!pending && focusInput.current) {
      focusInput.current = false;
      input.current?.focus();
    }
  }, [pending]);

  useEffect(() => {
    if (messagesContainerRef.current) {
      messagesContainerRef.current.scrollTo({
        top: messagesContainerRef.current.scrollHeight,
        behavior: 'smooth',
      });
    }
  }, [turns, pending]);

  useEffect(() => {
    if (input.current) {
      input.current.style.height = 'auto';
      input.current.style.height = Math.min(input.current.scrollHeight, 180) + 'px';
    }
  }, [message]);

  // Load real attached pose results if given via URL params
  useEffect(() => {
    const c = new AbortController();
    selection.current = c;
    setSelecting(resultIds.length > 0);
    if (resultIds.length) {
      void Promise.all(
        resultIds.map(async (id) => {
          const r = await fetch('/api/v1/pose/results/' + id, {
            cache: 'no-store',
            signal: c.signal,
          });
          const data = await r.json();
          if (!r.ok) throw new Error(data.code);
          if (data.id !== id) throw new Error('POSE_UNAVAILABLE');
          return { id, name: exerciseNames[data.exerciseId] ?? 'Kết quả tập AI' };
        }),
      ).then(
        (rows) => {
          if (!c.signal.aborted) {
            setAttached(rows);
            setSelecting(false);
            setBlockedSelection(false);
          }
        },
        (failure) => {
          if (!c.signal.aborted) {
            setSelecting(false);
            setError(failure instanceof Error && failure.message === 'UNAUTHENTICATED'
              ? 'Phiên đã hết hạn. Hãy đăng nhập lại.'
              : 'Không tìm thấy kết quả tập còn hiệu lực thuộc tài khoản của bạn.');
          }
        },
      );
    }
    return () => {
      c.abort();
      generation.current++;
      inFlight.current?.abort();
    };
  }, [resultIds]);

  function startNewChat() {
    cancel();
    setTurns([]);
    setActiveChatId('new');
    setError('');
    setMessage('');
    input.current?.focus();
  }

  function loadConversation(conv: StoredConversation) {
    cancel();
    setActiveChatId(conv.id);
    setTurns(conv.turns ?? []);
    setError('');
    setMessage('');
    if (conv.turns) return;
    void fetchConversation(conv.id).then(loaded => {
      if (!loaded) { setError('Chưa tải được cuộc trò chuyện này. Hãy thử lại.'); return; }
      setConversations(prev => prev.map(c => (c.id === conv.id ? { ...c, turns: loaded } : c)));
      setActiveChatId(current => {
        if (current === conv.id) setTurns(loaded);
        return current;
      });
    });
  }

  function deleteConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    void deleteConversationRemote(id);
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      return next;
    });
    if (activeChatId === id) {
      startNewChat();
    }
  }

  function cancel() {
    generation.current++;
    inFlight.current?.abort();
    active.current = false;
    focusInput.current = true;
    setPending(false);
    if (pendingDraft.current) {
      setTurns(pendingDraft.current.turns);
      setMessage(pendingDraft.current.question);
      pendingDraft.current = undefined;
    }
    input.current?.focus();
  }

  function discardSelection() {
    cancel();
    selection.current?.abort();
    setAttached([]);
    setSelecting(false);
    setBlockedSelection(false);
    setTurns([]);
    setError('');
  }

  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!pending && !selecting && !blockedSelection && message.trim().length >= 2) {
        formRef.current?.requestSubmit();
      }
    }
  }

  function handleCopy(text: string, index: number) {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedIndex(index);
      toast.success('Đã sao chép vào bộ nhớ tạm');
      setTimeout(() => setCopiedIndex(null), 2000);
    });
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (active.current || selecting || blockedSelection || cloudKnowledgeOnly || message.trim().length < 2) return;
    const question = message;
    const chosenTask = cloudProvider ? 'knowledge' : inferTask(question, attached.length > 0);
    const current = ++generation.current;
    const c = new AbortController();
    inFlight.current = c;
    active.current = true;
    pendingStartRef.current = Date.now();
    setElapsedDuration(0);
    setPending(true);
    setError('');
    pendingDraft.current = { question, turns };

    const nextTurns: Turn[] = [
      ...turns.slice(-38),
      {
        role: 'user',
        content: question,
        timestamp: Date.now(),
        attachment: attached.length
          ? { name: `Dữ liệu ${attached[0].name}`, type: 'Buổi tập AI Pose' }
          : undefined,
      },
    ];
    setTurns(nextTurns);
    setMessage('');

    try {
      const conversation = turns
        .slice(-8)
        .map((t) => ({ role: t.role, content: t.content.slice(0, 3000) }));
      const r = await fetch('/api/v1/chat', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        signal: c.signal,
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({
          message: question,
          task: chosenTask,
          poseResultIds: attached.map((x) => x.id),
          provider,
          conversation: cloudProvider ? [] : conversation,
        }),
      });
      const data = await r.json();
      if (current !== generation.current || c.signal.aborted) return;
      if (r.status === 401) throw new Error('UNAUTHENTICATED');
      if (!r.ok || (cloudProvider && data.status === 'unavailable')) {
        throw new Error(data.code ?? 'RAG_UNAVAILABLE');
      }

      const durationMs = Date.now() - pendingStartRef.current;
      const completedTurns: Turn[] = [
        ...nextTurns,
        {
          role: 'assistant',
          content: data.reply,
          answer: data as Answer,
          timestamp: Date.now(),
          durationMs,
        },
      ];
      setTurns(completedTurns);
      if (data.status === 'unavailable') setMessage(question);
      saveConversation(completedTurns);
    } catch (failure) {
      if (current === generation.current && !c.signal.aborted) {
        const code = failure instanceof Error ? failure.message : '';
        if (code === 'RATE_LIMITED') {
          setError('Bạn đã gửi nhiều câu hỏi trong thời gian ngắn. Hãy thử lại sau một phút.');
        } else if (code === 'RAG_TIMEOUT') {
          setError('SmartGym chưa xử lý xong trong thời gian chờ. Hãy thử một câu hỏi ngắn hơn hoặc chọn mô hình API.');
        } else if (code === 'RAG_EXERCISE_UNSUPPORTED') {
          setError('Hỏi đáp chưa hỗ trợ đọc kết quả Pose của bài này. Bạn có thể xem các nhãn trong Kết quả tập.');
        } else if (code === 'UNAUTHENTICATED') {
          setError('Phiên đã hết hạn. Hãy đăng nhập lại để hỏi về kết quả tập.');
          setConversations([]);
          setActiveChatId('new');
          setAttached([]);
        } else if (code === 'RAG_NOT_READY') {
          setError('Kho tri thức chưa sẵn sàng. Hãy thử lại sau.');
        } else if (provider === 'gemini' && quotaExhaustedMessage(geminiUsage)) {
          setError(quotaExhaustedMessage(geminiUsage)!);
        } else {
          setError(cloudProvider
            ? `${providerName} chưa trả lời được. Hãy thử lại hoặc chọn Ollama local.`
            : 'Hỏi đáp chưa nhận được câu trả lời hợp lệ. Hãy thử lại hoặc kiểm tra kết nối Ollama.');
        }
        setTurns(code === 'UNAUTHENTICATED' ? [] : turns);
        setMessage(question);
      }
    } finally {
      if (current === generation.current) {
        active.current = false;
        pendingDraft.current = undefined;
        focusInput.current = true;
        setPending(false);
        setUsageVersion(v => v + 1);
      }
    }
  }

  useEffect(() => {
    if (error) toast.error(error);
  }, [error]);

  const empty = turns.length === 0 && !pending && !blockedSelection;
  const activeConversation = conversations.find((c) => c.id === activeChatId);
  const filteredConversations = conversations.filter(chat => chat.title.toLocaleLowerCase('vi').includes(historyQuery.trim().toLocaleLowerCase('vi')));
  const activeTitle = activeConversation ? activeConversation.title : 'Cuộc trò chuyện mới';

  return (
    <div className="relative flex h-full w-full overflow-hidden bg-background text-foreground font-sans antialiased select-text">
      {sidebarOpen && (
        <button type="button" aria-label="Đóng thanh cuộc trò chuyện" onClick={() => setSidebarOpen(false)} className="absolute inset-0 z-20 bg-black/25 md:hidden" />
      )}
      {/* 1. THANH LỊCH SỬ CHAT (Collapsible & Resizable Sidebar) */}
      <aside
        ref={sidebarRef}
        aria-label="Cuộc trò chuyện"
        inert={!sidebarOpen}
        style={{
          width: sidebarOpen ? `${sidebarWidth}px` : 0,
        }}
        className={cn(
          'relative z-30 flex h-full max-w-[calc(100%-3rem)] shrink-0 flex-col border-r border-border bg-sidebar',
          !isResizing && 'transition-[width] duration-200 ease-in-out',
          sidebarOpen
            ? 'absolute inset-y-0 left-0 md:relative'
            : 'w-0 -translate-x-full absolute md:relative overflow-hidden border-r-0',
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
          <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-border">
            <span className="truncate text-sm font-bold text-foreground">SmartGym</span>
            <div className="flex shrink-0 items-center">
              <Button type="button" variant="ghost" size="icon" onClick={() => {
                setHistoryQuery('');
                startNewChat();
                if (window.matchMedia('(max-width: 767px)').matches) setSidebarOpen(false);
              }} className="size-8 text-muted-foreground" title="Trò chuyện mới" aria-label="Trò chuyện mới">
                <SquarePen className="size-4" aria-hidden="true" />
              </Button>
              <Button type="button" variant="ghost" size="icon" onClick={() => setSidebarOpen(false)}
                className="size-8 text-muted-foreground" title="Thu gọn" aria-label="Thu gọn thanh cuộc trò chuyện">
                <PanelLeft className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>
          <h2 className="px-1 pb-2 pt-4 text-xs font-semibold text-muted-foreground">Gần đây</h2>
          {conversations.length > 0 && (
            <label className="mb-2 flex shrink-0 items-center gap-2 rounded-md border border-border bg-card px-2">
              <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input type="search" value={historyQuery} onChange={event => setHistoryQuery(event.target.value)}
                aria-label="Tìm cuộc trò chuyện" placeholder="Tìm cuộc trò chuyện"
                className="h-8 min-w-0 flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground" />
            </label>
          )}
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto [scrollbar-width:thin]">
            {filteredConversations.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">
                {conversations.length ? 'Không tìm thấy cuộc trò chuyện.' : 'Chưa có cuộc trò chuyện nào.'}
              </p>
            ) : filteredConversations.map(chat => (
              <div key={chat.id} className={cn('group flex items-center gap-1 rounded-md hover:bg-muted',
                chat.id === activeChatId && 'bg-muted')}>
                <button type="button" aria-current={chat.id === activeChatId ? 'true' : undefined}
                  title={chat.title} onClick={() => {
                    loadConversation(chat);
                    if (window.matchMedia('(max-width: 767px)').matches) setSidebarOpen(false);
                  }}
                  className="min-w-0 flex-1 truncate border-l-2 border-transparent py-2 pl-2 text-left text-sm text-foreground aria-current:border-primary aria-current:font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2">
                  {chat.title}
                </button>
                <button type="button" onClick={event => deleteConversation(chat.id, event)}
                  aria-label={`Xóa cuộc trò chuyện ${chat.title}`}
                  className="mr-1 grid size-7 shrink-0 place-items-center rounded text-muted-foreground hover:bg-card hover:text-destructive md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100">
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Vùng kéo chỉnh kích thước chiều ngang hoàn toàn tàng hình (không hiện bất kỳ thanh màu nào) */}
        {sidebarOpen && (
          <div
            onMouseDown={startResizing}
            onDoubleClick={() => setSidebarWidth(260)}
            className="absolute -right-1 top-0 bottom-0 w-2 cursor-col-resize-adaptive z-40 bg-transparent select-none"
            title="Kéo sang ngang để chỉnh độ rộng"
          />
        )}
      </aside>

      {/* 2. KHÔNG GIAN TRÒ CHUYỆN CHÍNH */}
      <div className="flex flex-1 flex-col h-full overflow-hidden bg-background relative">
        {/* Top Header thanh điều hướng */}
        <header className="flex h-12 shrink-0 items-center justify-between px-3 sm:px-4 text-foreground bg-background/80 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2">
            {!sidebarOpen && (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setSidebarOpen(true)}
                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                title="Mở thanh lịch sử"
              >
                <PanelLeft className="h-4 w-4" />
              </Button>
            )}

            <h1 className="max-w-[320px] truncate px-2.5 text-sm font-medium">{activeTitle}</h1>
          </div>

          <div className="flex items-center gap-1.5 text-muted-foreground">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={startNewChat}
              className="h-8 w-8 hover:text-foreground"
              title="Đoạn chat mới"
              aria-label="Tạo đoạn chat mới"
            >
              <SquarePen className="h-4 w-4" />
            </Button>
          </div>
        </header>

        <div className={cn('flex min-h-0 flex-1 flex-col', empty && 'sm:justify-center')}>
        <div ref={messagesContainerRef} className={cn('min-h-0 overflow-y-auto px-4 sm:px-8',
          empty ? 'py-5' : 'flex-1 py-6')}>
          <div className="mx-auto max-w-[760px] space-y-7">
            {/* Danh sách tin nhắn qua lại */}
            {turns.map((turn, index) => {
              const isUser = turn.role === 'user';
              const isExpanded = expandedUserTurns[index];
              const isLong = turn.content.length > 320;
              const referenceCount = turn.answer?.references?.length ?? 0;
              const hasReferences = referenceCount > 0;
              const duration = formatDuration(turn.durationMs);
              const model = resolveAnswerModel(turn.answer);

              return (
                <article
                  key={index}
                  aria-label={isUser ? 'Câu hỏi của bạn' : 'Câu trả lời SmartGym'}
                  className={cn(
                    'flex flex-col',
                    isUser ? 'items-end' : 'items-start',
                  )}
                >
                  {isUser ? (
                    /* Hộp thoại người dùng: Sử dụng màu Primary đồng bộ toàn hệ thống */
                    <div className="max-w-[85%] sm:max-w-[80%] rounded-[24px] bg-primary text-primary-foreground p-4 shadow-sm space-y-2.5">
                      {/* Thẻ đính kèm dữ liệu buổi tập (nếu có) */}
                      {turn.attachment && (
                        <div className="flex items-center gap-2.5 rounded-xl bg-black/20 dark:bg-white/10 border border-white/20 px-3 py-2 text-left">
                          <div className="h-7 w-7 rounded-lg bg-white/20 flex items-center justify-center shrink-0">
                            <Activity className="h-3.5 w-3.5 text-white" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-white truncate">
                              {turn.attachment.name}
                            </p>
                            <p className="text-[10.5px] text-white/80">
                              {turn.attachment.type}
                            </p>
                          </div>
                        </div>
                      )}

                      {/* Nội dung câu hỏi */}
                      <div className="text-[14.5px] leading-relaxed whitespace-pre-wrap">
                        {isLong && !isExpanded
                          ? turn.content.slice(0, 360) + '…'
                          : turn.content}
                      </div>

                      {isLong && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedUserTurns((prev) => ({
                              ...prev,
                              [index]: !prev[index],
                            }))
                          }
                          className="text-xs text-primary-foreground/90 hover:text-primary-foreground font-medium flex items-center gap-1 cursor-pointer pt-0.5"
                        >
                          <span>{isExpanded ? 'Thu gọn' : 'Xem thêm'}</span>
                          <ChevronDown
                            className={cn(
                              'h-3 w-3 transition-transform',
                              isExpanded && 'rotate-180',
                            )}
                          />
                        </button>
                      )}
                    </div>
                  ) : (
                    /* Phản hồi từ SmartGym AI: Trình bày trên nền canvas chuẩn shadcn */
                    <div className="w-full space-y-3 text-left">
                      {(hasReferences || duration || model) && (
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border pb-1 text-xs text-muted-foreground">
                          {hasReferences && (
                            <button
                              type="button"
                              aria-expanded={Boolean(openReasoning[index])}
                              onClick={() =>
                                setOpenReasoning((prev) => ({
                                  ...prev,
                                  [index]: !prev[index],
                                }))
                              }
                              className="flex cursor-pointer items-center gap-1.5 transition hover:text-foreground"
                            >
                              <Sparkles className="h-3 w-3 text-primary" />
                              <span>Nguồn tham khảo ({referenceCount})</span>
                              <ChevronDown
                                className={cn(
                                  'h-3.5 w-3.5 transition-transform',
                                  openReasoning[index] && 'rotate-180',
                                )}
                              />
                            </button>
                          )}
                          <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-2">
                            {duration && (
                              <span
                                className="inline-flex items-center gap-1 rounded bg-muted/80 px-1.5 py-0.5 text-[11px] font-mono text-muted-foreground border border-border/50"
                                title="Thời gian hoàn thành câu trả lời"
                              >
                                <Clock className="h-2.5 w-2.5 text-primary" aria-hidden="true" />
                                <span className="sr-only">Thời gian hoàn thành </span>
                                <span>{duration}</span>
                              </span>
                            )}
                            {model && (
                              <span className="break-all font-mono text-[11px] font-medium">
                                {model}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* Chi tiết suy luận / tri thức RAG mở rộng */}
                      {hasReferences && openReasoning[index] && turn.answer && (
                        <Card className="p-3 text-xs text-muted-foreground space-y-1.5">
                          <p className="font-semibold text-foreground">Chi tiết xử lý mô hình:</p>
                          <p>• Trạng thái: {turn.answer.status}</p>
                          <p>• Chế độ: {taskLabels[turn.answer.task] || turn.answer.task}</p>
                          <p>• Số tài liệu khoa học trích dẫn: {turn.answer.references?.length ?? 0}</p>
                        </Card>
                      )}

                      {/* Nội dung trả lời chính */}
                      {turn.answer?.status === 'insufficient_evidence' && <p className="text-sm text-muted-foreground">Chưa đủ căn cứ để kết luận.</p>}
                      {turn.answer?.task === 'score' && turn.answer.session.scoring_policy === null && <p className="text-sm text-muted-foreground">Chưa có bảng quy tắc điểm được phê duyệt.</p>}
                      {turn.answer?.user_notices?.map((notice, i) => <p key={i} className="text-sm text-muted-foreground">{notice}</p>)}
                      <FormattedContent content={turn.content} />

                      {/* Danh mục tài liệu trích dẫn khoa học (References) nếu có */}
                      {hasReferences && (
                        <section aria-label="Nguồn trích dẫn" className="pt-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() =>
                              setOpenReferences((prev) => ({
                                ...prev,
                                ...{ [index]: !prev[index] },
                              }))
                            }
                            className="flex items-center gap-1.5 text-xs font-medium text-[#856000] hover:underline dark:text-[#fcc100] h-8 px-2"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>Nguồn tài liệu khoa học ({turn.answer!.references.length})</span>
                            <ChevronDown
                              className={cn(
                                'h-3 w-3 transition-transform',
                                openReferences[index] && 'rotate-180',
                              )}
                            />
                          </Button>

                          {openReferences[index] && (
                            <Card className="mt-2 space-y-2 p-3 text-xs">
                              {turn.answer!.references.map((ref, rIdx) => (
                                <div key={rIdx} className="space-y-1 border-b border-border/50 pb-2 last:border-b-0 last:pb-0">
                                  <div className="flex items-center justify-between text-foreground font-medium">
                                    <span>
                                      [{ref.number}] {ref.title}
                                    </span>
                                    {ref.url && (
                                      <a
                                        href={ref.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="text-[#856000] dark:text-[#fcc100] hover:underline flex items-center gap-1"
                                      >
                                        Mở nguồn gốc <ExternalLink className="h-3 w-3" />
                                      </a>
                                    )}
                                  </div>
                                  <p className="text-[11px] text-muted-foreground">
                                    NXB: {ref.publisher} {ref.section ? `• ${ref.section}` : ''} {ref.pdf_page !== null ? `· trang ${ref.pdf_page}` : ''}
                                  </p>
                                  {ref.excerpt && (
                                    <details><summary className="cursor-pointer underline">Xem đoạn được trích dẫn</summary><p className="text-[11.5px] text-muted-foreground italic bg-muted/50 p-2 rounded-md">{ref.excerpt}</p></details>
                                  )}
                                </div>
                              ))}
                            </Card>
                          )}
                        </section>
                      )}

                      {/* Các thao tác dưới câu trả lời */}
                      <div className="flex items-center gap-1.5 pt-1 text-muted-foreground">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() => handleCopy(turn.content, index)}
                          className="h-7 w-7 text-muted-foreground hover:text-foreground"
                          title="Sao chép nội dung"
                        >
                          {copiedIndex === index ? (
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setFeedbackState((prev) => ({
                              ...prev,
                              ...{ [index]: prev[index] === 'up' ? undefined! : 'up' },
                            }))
                          }
                          className={cn(
                            'h-7 w-7 text-muted-foreground hover:text-foreground',
                            feedbackState[index] === 'up' && 'text-primary bg-primary/10',
                          )}
                          title="Hữu ích"
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          onClick={() =>
                            setFeedbackState((prev) => ({
                              ...prev,
                              ...{ [index]: prev[index] === 'down' ? undefined! : 'down' },
                            }))
                          }
                          className={cn(
                            'h-7 w-7 text-muted-foreground hover:text-foreground',
                            feedbackState[index] === 'down' && 'text-destructive bg-destructive/10',
                          )}
                          title="Chưa chính xác"
                        >
                          <ThumbsDown className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}

            {/* Trạng thái AI đang suy nghĩ / tra cứu tri thức kèm thời gian load */}
            {pending && (
              <div className="flex items-center gap-2 text-xs text-muted-foreground py-2">
                <span className="h-2 w-2 rounded-full bg-primary animate-ping shrink-0" />
                <span className="font-semibold text-foreground">Đang xử lý</span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] font-semibold text-primary bg-primary/10 border border-primary/25 px-1.5 py-0.5 rounded">
                  <Clock className="h-2.5 w-2.5" />
                  <span>{elapsedDuration}s</span>
                </span>
                <span>Đang tìm tài liệu và kiểm tra câu trả lời.</span>
              </div>
            )}

            {/* Thông báo lỗi nếu có */}
            {blockedSelection && !selecting && (
              <button type="button" onClick={discardSelection} className="text-sm underline">Bỏ kết quả và bắt đầu hội thoại mới</button>
            )}
          </div>
        </div>

        {/* 3. THANH NHẬP LIỆU NỔI DẠNG VIÊN NANG (COMPOSER PILL) */}
        <footer className="shrink-0 pb-3 pt-1 px-4 sm:px-6 bg-background/90 backdrop-blur-md z-10">
          <div className="mx-auto max-w-[760px] space-y-2">
            {/* Banner ngữ cảnh từ Công cụ hoặc nút đính kèm chỉ số cơ thể đã lưu */}
            {promptBanner && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[#fcc100]/10 border border-[#fcc100]/40 text-xs text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#fcc100] shrink-0" />
                  <span>Đã đính kèm chỉ số cơ thể.</span>
                </span>
                <button
                  type="button"
                  onClick={() => setPromptBanner(false)}
                  className="text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {savedBodyGoal && !promptBanner && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const gLabel = savedBodyGoal.goal === 'cut' ? 'Giảm mỡ' : savedBodyGoal.goal === 'bulk' ? 'Tăng cơ' : 'Duy trì';
                    const prefix = `Hồ sơ của tôi: ${savedBodyGoal.sex === 'male' ? 'Nam' : 'Nữ'}, ${savedBodyGoal.age}t, ${savedBodyGoal.heightCm}cm, ${savedBodyGoal.weightKg}kg (BMI ${savedBodyGoal.bmi}, TDEE ${savedBodyGoal.tdee} kcal, mục tiêu ${gLabel} ${savedBodyGoal.targetCalories} kcal — P:${savedBodyGoal.macros.proteinGrams}g / C:${savedBodyGoal.macros.carbsGrams}g / F:${savedBodyGoal.macros.fatGrams}g).\n`;
                    setMessage(prev => (prev.startsWith('Hồ sơ của tôi:') ? prev : prefix + prev));
                    input.current?.focus();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3 py-1 text-[11px] font-medium text-foreground hover:border-[#fcc100] hover:bg-[#fcc100]/10 cursor-pointer transition-colors"
                >
                  <Sparkles className="h-3 w-3 text-[#fcc100]" />
                  <span>
                    Đính kèm chỉ số cơ thể ({savedBodyGoal.weightKg}kg · {savedBodyGoal.targetCalories} kcal)
                  </span>
                </button>
              </div>
            )}

            {/* Hiển thị tệp đính kèm kết quả tập thật nếu có */}
            {attached.length > 0 && (
              <section aria-label="Kết quả được gắn" className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-full bg-muted border border-border w-fit text-xs text-foreground">
                <Activity className="h-3.5 w-3.5 text-primary" />
                <span>Kết quả đính kèm: {attached.map((a) => <a key={a.id} href="/ket-qua-tap" className="font-semibold underline">{a.name}{' '}</a>)}</span>
                <button
                  type="button"
                  onClick={discardSelection}
                  className="hover:text-destructive ml-1 cursor-pointer"
                  title="Gỡ đính kèm"
                >
                  ✕
                </button>
              </section>
            )}

            <form
              ref={formRef}
              onSubmit={send}
              className="flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-card px-3 py-2 transition-colors focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/20"
            >
              {/* Textarea tự co giãn */}
              <textarea
                ref={input}
                id="chat-message-input"
                aria-label="Câu hỏi của bạn"
                rows={1}
                minLength={2}
                maxLength={3000}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={pending}
                placeholder="Nhập câu hỏi của bạn…"
                className="min-h-[48px] w-full max-h-[160px] resize-none bg-transparent px-2 py-1.5 text-[14.5px] text-foreground placeholder:text-muted-foreground focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-end gap-x-2 gap-y-1">
                {cloudProvider ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-xs text-muted-foreground">
                    <Cloud aria-hidden="true" className="size-3.5" />
                    Đám mây
                  </span>
                ) : <OllamaRuntime busy={pending} />}
                {provider === 'gemini' && <GeminiUsageChip usage={geminiUsage} />}
                {cloudKnowledgeOnly && (
                  <span id="chat-provider-hint" className="min-w-0 grow basis-40 px-2 text-xs text-muted-foreground">
                    Chọn Ollama local để hỏi về kết quả tập.
                  </span>
                )}
                <div className="ml-auto flex min-w-0 items-center gap-1.5">
                  <Select
                    value={provider}
                    onValueChange={(val) => {
                      if (val === 'ollama' || val === 'qwen' || val === 'gemini') {
                        setProvider(val);
                        try {
                          localStorage.setItem('smartgym_preferred_provider', val);
                        } catch {}
                      }
                    }}
                    disabled={pending}
                  >
                    <SelectTrigger
                      id="chat-provider"
                      aria-label="Mô hình"
                      aria-describedby={cloudKnowledgeOnly ? 'chat-provider-hint' : undefined}
                      className="min-h-8 h-8 rounded-lg border-transparent bg-transparent px-2.5 py-1 text-xs font-medium hover:bg-muted/80 shadow-none focus:ring-1"
                    >
                      <span className="truncate">{cloudProvider ? providerName : 'Ollama local'}</span>
                    </SelectTrigger>
                    <SelectContent align="end" className="w-56">
                      <SelectItem value="ollama">Ollama local</SelectItem>
                      <SelectItem value="qwen" disabled={!qwenEnabled}>
                        {qwenEnabled ? 'Qwen API' : 'Qwen API · Chưa cấu hình'}
                      </SelectItem>
                      <SelectItem value="gemini" disabled={!geminiEnabled}>
                        {geminiEnabled ? 'Gemini API' : 'Gemini API · Chưa cấu hình'}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                  {/* Nút gửi / dừng hình tròn bằng Button shadcn */}
                  {pending ? (
                    <Button
                      key="stop"
                      type="button"
                      size="icon"
                      onClick={event => { event.preventDefault(); cancel(); }}
                      className="h-8 w-8 rounded-full bg-destructive text-destructive-foreground hover:bg-destructive/90 min-h-0"
                      title="Dừng sinh phản hồi"
                      aria-label="Dừng chờ"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                    </Button>
                  ) : (
                    <Button
                      key="send"
                      type="submit"
                      size="icon"
                      disabled={message.trim().length < 2 || cloudKnowledgeOnly || selecting || blockedSelection}
                      className="h-8 w-8 rounded-full bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed min-h-0 shadow-xs"
                      title="Gửi câu hỏi"
                      aria-label="Gửi câu hỏi"
                    >
                      <ArrowUp className="h-4 w-4 stroke-[2.5]" />
                    </Button>
                  )}
                </div>
              </div>
            </form>

          </div>
        </footer>
        </div>
      </div>
    </div>
  );
}
