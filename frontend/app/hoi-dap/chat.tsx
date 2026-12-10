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
import { confirmDialog } from '../../components/ui/confirm-dialog';
import {
  Activity,
  SquarePen,
  Pencil,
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
  Trash2,
  ExternalLink,
  BookOpen,
} from 'lucide-react';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { workout, type Page } from '../workout/api';
import type { Log } from '../progress/types';
import { dayTimeLabel } from '../progress/log-format';
import { nameOf, repsOf } from '../ket-qua-tap/result-format';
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
import { deleteConversationRemote, fetchConversation, listConversations, renameConversationRemote, saveConversationRemote } from './chat-history';

/** 71,5 instead of 71.5, as numbers read in Vietnamese. */
const vi = (value: number) => String(value).replace('.', ',');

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

const sessionWhen = (log: Log) => dayTimeLabel(log.performedAt, Intl.DateTimeFormat().resolvedOptions().timeZone);
const sessionErrors = (log: Log) => log.aiSummary?.labels?.filter(label => label.kind === 'error').map(label => label.nameVi) ?? [];
const sessionDetail = (log: Log) => `${repsOf(log)} rep · ${sessionErrors(log).length ? `Lỗi: ${sessionErrors(log).join(', ')}` : 'Không ghi nhận lỗi'}`;
// What goes with the question: only what the card shows, no personal fields or notes.

export function Chat({
  resultIds,
  invalidSelection = false,
  initialPrompt,
  geminiEnabled: initialGemini = true,
}: {
  resultIds: string[];
  invalidSelection?: boolean;
  initialPrompt?: string;
  geminiEnabled?: boolean;
}) {
  const [geminiEnabled, setGeminiEnabled] = useState(initialGemini);
  const [message, setMessage] = useState(initialPrompt ?? '');
  const [promptBanner, setPromptBanner] = useState(Boolean(initialPrompt));
  // Titles the account already has (saved or renamed) are kept when the conversation is saved again.
  const knownTitles = useRef(new Map<string, string>());
  const [renaming, setRenaming] = useState<{ id: string; value: string } | null>(null);
  const [savedBodyGoal, setSavedBodyGoal] = useState<{
    sex: string; age: number; heightCm: number; weightKg: number;
    bmi: number; tdee: number; targetCalories: number; goal: string; advisory?: string | null;
    waterMl: number; macros: { proteinGrams: number; carbsGrams: number; fatGrams: number };
  } | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [error, setError] = useState(
    invalidSelection ? 'Liên kết kết quả tập không hợp lệ.' : '',
  );
  const [pending, setPending] = useState(false);
  const [attached, setAttached] = useState<Selection[]>([]);
  const [usageVersion, setUsageVersion] = useState(0);
  const [attachMenu, setAttachMenu] = useState(false);
  const [session, setSession] = useState<Log | null>(null);
  const [sessions, setSessions] = useState<Log[] | null>(null);
  const [sessionsError, setSessionsError] = useState(false);
  // A quick question on a result page arrives with ?log=<id>: attach that session.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('log');
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return;
    let live = true;
    workout<Log>('progress/logs/' + id).then(
      ({ data }) => { if (live) { setSession(data); setPromptBanner(false); } },
      () => { if (live) setError('Không đính kèm được buổi tập này. Hãy chọn lại bằng nút +.'); },
    );
    return () => { live = false; };
  }, []);
  useEffect(() => {
    if (!attachMenu) return;
    let live = true;
    setSessionsError(false);
    workout<Page<Log>>('progress/logs?limit=50').then(
      ({ data }) => { if (live) setSessions(data.items.filter(log => log.aiSummary).slice(0, 15)); },
      () => { if (live) setSessionsError(true); },
    );
    return () => { live = false; };
  }, [attachMenu]);
  const geminiUsage = useGeminiUsage(true, usageVersion);
  const [searchVisible, setSearchVisible] = useState(false);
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
  const [sidebarWidth, setSidebarWidth] = useState<number>(300);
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
        if (val >= 260 && val <= 560) setSidebarWidth(val);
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
        const clamped = Math.max(260, Math.min(560, newWidth));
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
      if (items) {
        for (const item of items) knownTitles.current.set(item.id, item.title);
        setConversations(prev => [...prev, ...items.filter(item => !prev.some(c => c.id === item.id))]);
      }
    });
    return () => controller.abort();
  }, []);

  const saveConversation = useCallback(
    (newTurns: Turn[]) => {
      if (!newTurns.length) return;
      const chatId = !activeChatId || activeChatId === 'new' ? crypto.randomUUID() : activeChatId;
      setActiveChatId(chatId);
      const firstUser = newTurns.find((t) => t.role === 'user');
      const remoteTitle = knownTitles.current.get(chatId) ?? (firstUser
        ? firstUser.content.slice(0, 32).trim() + (firstUser.content.length > 32 ? '…' : '')
        : 'Cuộc trò chuyện mới');
      knownTitles.current.set(chatId, remoteTitle || 'Cuộc trò chuyện mới');
      void saveConversationRemote(chatId, remoteTitle || 'Cuộc trò chuyện mới', newTurns);
      try {
        setConversations((prev) => {
          let list = [...prev];

          const title = remoteTitle || 'Cuộc trò chuyện mới';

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
    setSession(null);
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

  async function deleteConversation(id: string, e: React.MouseEvent) {
    e.stopPropagation();
    const title = conversations.find(c => c.id === id)?.title ?? 'này';
    const ok = await confirmDialog({
      title: `Xóa cuộc trò chuyện “${title}”?`,
      description: 'Cuộc trò chuyện sẽ bị xóa vĩnh viễn và không thể khôi phục.',
      confirmLabel: 'Xóa',
      cancelLabel: 'Hủy',
      variant: 'destructive',
    });
    if (!ok) return;
    void deleteConversationRemote(id);
    setConversations((prev) => {
      const next = prev.filter((c) => c.id !== id);
      return next;
    });
    if (activeChatId === id) {
      startNewChat();
    }
  }

  function commitRename() {
    if (!renaming) return;
    const title = renaming.value.trim().slice(0, 120);
    setRenaming(null);
    if (!title || title === conversations.find(c => c.id === renaming.id)?.title) return;
    knownTitles.current.set(renaming.id, title);
    setConversations(prev => prev.map(c => (c.id === renaming.id ? { ...c, title } : c)));
    void renameConversationRemote(renaming.id, title);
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

  const poseConversation = useRef<{key: string; questions: string[]}>({key: '', questions: []});

  async function send(event?: FormEvent) {
    event?.preventDefault();
    if (active.current || selecting || blockedSelection || message.trim().length < 2) return;
    const question = message;
    const poseIds = attached.length ? attached.map(x => x.id) : session?.poseResultId ? [session.poseResultId] : [];
    if (session && !poseIds.length) {
      setError('Nhật ký này chưa có kết quả Pose để hỏi. Hãy mở kết quả video hoặc gỡ nhật ký để hỏi kiến thức.');
      return;
    }
    const chosenTask = inferTask(question, poseIds.length > 0);
    const poseKey = poseIds.join(':');
    if (poseConversation.current.key !== poseKey) poseConversation.current = {key: poseKey, questions: []};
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
          ? { name: `Dữ liệu ${attached[0].name}`, type: 'Buổi tập ở Phòng tập AI' }
          : session
            ? { name: `${nameOf(session)} · ${sessionWhen(session)}`, type: sessionDetail(session) }
            : undefined,
      },
    ];
    setTurns(nextTurns);
    setMessage('');
    setPromptBanner(false);

    try {
      // Attached turns stay scoped to these server-owned results. Only user questions are needed
      // to resolve a follow-up such as "that rep". Prior generated claims are not observations.
      const conversation = poseKey ? poseConversation.current.questions.map(content => ({role: 'user', content})) : turns
        .filter((t, i) => !t.attachment && !turns[i - 1]?.attachment)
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
          poseResultIds: poseIds,
          provider: 'gemini',
          conversation,
        }),
      });
      const data = await r.json();
      if (current !== generation.current || c.signal.aborted) return;
      if (r.status === 401) throw new Error('UNAUTHENTICATED');
      if (!r.ok || data.status === 'unavailable') {
        throw new Error(data.code ?? 'RAG_UNAVAILABLE');
      }
      if (poseKey) poseConversation.current.questions = [...poseConversation.current.questions, question].slice(-8);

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
          setError('SmartGym chưa xử lý xong trong thời gian chờ. Hãy thử một câu hỏi ngắn hơn.');
        } else if (code === 'RAG_EXERCISE_UNSUPPORTED') {
          setError('Hỏi đáp chưa hỗ trợ đọc kết quả Pose của bài này. Bạn có thể xem các nhãn trong Kết quả tập.');
        } else if (code === 'NO_RAW_OBSERVATION') {
          setError('Video này chưa có lượt tập hoàn chỉnh nên không có nhãn để giải thích.');
        } else if (code === 'UNAUTHENTICATED') {
          setError('Phiên đã hết hạn. Hãy đăng nhập lại để hỏi về kết quả tập.');
          setConversations([]);
          setActiveChatId('new');
          setAttached([]);
        } else if (code === 'RAG_NOT_READY') {
          setError('Kho tri thức chưa sẵn sàng. Hãy thử lại sau.');
        } else if (quotaExhaustedMessage(geminiUsage)) {
          setError(quotaExhaustedMessage(geminiUsage)!);
        } else {
          setError('Hỏi đáp chưa nhận được câu trả lời hợp lệ. Hãy thử lại sau.');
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
    <div className="relative flex h-full w-full overflow-hidden bg-card text-foreground font-sans antialiased select-text">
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
          'relative z-30 flex h-full max-w-[calc(100%-3rem)] shrink-0 flex-col border-r border-border bg-muted',
          !isResizing && 'transition-[width] duration-200 ease-in-out',
          sidebarOpen
            ? 'absolute inset-y-0 left-0 md:relative'
            : 'w-0 -translate-x-full absolute md:relative overflow-hidden border-r-0',
        )}
      >
        <div className="flex min-h-0 flex-1 flex-col px-3 pb-3">
          {/* 1 hàng 3 nút icon tối giản: Thu gọn (trái) + Tìm kiếm & Trò chuyện mới (phải) */}
          <div className="flex h-12 shrink-0 items-center justify-between gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setSidebarOpen(false)}
              className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
              title="Thu gọn"
              aria-label="Thu gọn thanh cuộc trò chuyện"
            >
              <PanelLeft className="size-4" aria-hidden="true" />
            </Button>
            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  setSearchVisible(v => {
                    if (v) setHistoryQuery('');
                    return !v;
                  });
                }}
                className={cn('size-8 shrink-0 text-muted-foreground hover:text-foreground', searchVisible && 'bg-muted text-foreground')}
                title="Tìm cuộc trò chuyện"
                aria-label="Tìm cuộc trò chuyện"
                aria-pressed={searchVisible}
              >
                <Search className="size-4" aria-hidden="true" />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => {
                  setHistoryQuery('');
                  setSearchVisible(false);
                  startNewChat();
                  if (window.matchMedia('(max-width: 767px)').matches) setSidebarOpen(false);
                }}
                className="size-8 shrink-0 text-muted-foreground hover:text-foreground"
                title="Trò chuyện mới"
                aria-label="Trò chuyện mới"
              >
                <SquarePen className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          {searchVisible && (
            <label className="mt-2.5 flex shrink-0 items-center gap-2 rounded-lg border border-border bg-card px-2.5">
              <Search className="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                autoFocus
                value={historyQuery}
                onChange={event => setHistoryQuery(event.target.value)}
                aria-label="Tìm cuộc trò chuyện"
                placeholder="Tìm cuộc trò chuyện..."
                className="h-8 min-w-0 flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
            </label>
          )}

          <h2 className="px-1 pb-2 pt-4 font-display text-xl text-muted-foreground uppercase">Gần đây</h2>
          <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto [scrollbar-width:thin]">
            {filteredConversations.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">
                {conversations.length ? 'Không tìm thấy cuộc trò chuyện.' : 'Chưa có cuộc trò chuyện nào.'}
              </p>
            ) : filteredConversations.map(chat => (
              <div key={chat.id} className={cn('group flex items-center gap-1 rounded-md hover:bg-muted',
                chat.id === activeChatId && 'bg-muted')}>
                {renaming?.id === chat.id ? (
                  <input autoFocus value={renaming.value} maxLength={120} aria-label="Tên cuộc trò chuyện"
                    onChange={event => setRenaming({ id: chat.id, value: event.target.value })}
                    onBlur={commitRename}
                    onKeyDown={event => {
                      if (event.key === 'Enter') { event.preventDefault(); commitRename(); }
                      if (event.key === 'Escape') setRenaming(null);
                    }}
                    className="my-1 ml-1 h-8 min-w-0 flex-1 rounded border border-primary bg-background px-2 text-sm text-foreground" />
                ) : (
                <button type="button" aria-current={chat.id === activeChatId ? 'true' : undefined}
                  title={chat.title} onClick={() => {
                    loadConversation(chat);
                    if (window.matchMedia('(max-width: 767px)').matches) setSidebarOpen(false);
                  }}
                  className="line-clamp-2 min-w-0 flex-1 break-words border-l-2 border-transparent py-2 pl-2 text-left text-sm leading-snug text-foreground aria-current:border-primary aria-current:font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2">
                  {chat.title}
                </button>
                )}
                <button type="button" onClick={event => { event.stopPropagation(); setRenaming({ id: chat.id, value: chat.title }); }}
                  aria-label={`Đổi tên cuộc trò chuyện ${chat.title}`} title="Đổi tên"
                  className="grid size-7 shrink-0 place-items-center rounded text-muted-foreground hover:bg-card hover:text-foreground md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100">
                  <Pencil className="size-3.5" aria-hidden="true" />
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
            onDoubleClick={() => setSidebarWidth(300)}
            className="absolute -right-1 top-0 bottom-0 w-2 cursor-col-resize-adaptive z-40 bg-transparent select-none"
            title="Kéo sang ngang để chỉnh độ rộng"
          />
        )}
      </aside>

      {/* 2. KHÔNG GIAN TRÒ CHUYỆN CHÍNH */}
      <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden bg-card">
        {/* Top Header thanh điều hướng */}
        <header className="flex h-12 shrink-0 items-center justify-between px-3 sm:px-4 text-foreground bg-card">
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

            <h1 className="min-w-0 max-w-[min(420px,60vw)] truncate px-2.5 font-display text-2xl leading-none text-foreground uppercase">{activeTitle}</h1>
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
            {empty && (
              <div className="py-4 text-center">
                <h2 className="font-display text-4xl leading-tight font-bold text-foreground uppercase sm:text-5xl">Hỏi SmartGym</h2>
                <p className="mt-1 text-muted-foreground">Hỏi về kỹ thuật squat, hít đất, jumping jack, gập bụng ngược và kiến thức cơ bản về cơ.</p>
              </div>
            )}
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
                      <FormattedContent content={turn.content} onCitationClick={hasReferences ? () => setOpenReferences(prev => ({ ...prev, [index]: true })) : undefined} />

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
                            className="flex items-center gap-1.5 text-xs font-medium text-[#856000] hover:underline dark:text-primary h-8 px-2"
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
                                        className="text-[#856000] dark:text-primary hover:underline flex items-center gap-1"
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
        <footer className="shrink-0 pb-[max(.75rem,env(safe-area-inset-bottom))] pt-1 px-3 sm:px-6 bg-card z-10">
          <div className="mx-auto max-w-[760px] space-y-2">
            {/* Banner ngữ cảnh từ Công cụ hoặc nút đính kèm chỉ số cơ thể đã lưu */}
            {promptBanner && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-primary/10 border border-primary/40 text-xs text-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>{initialPrompt?.startsWith('Hồ sơ cơ thể') ? 'Đã đính kèm chỉ số cơ thể.' : 'Đã điền sẵn câu hỏi gợi ý.'}</span>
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

            {savedBodyGoal && savedBodyGoal.advisory !== 'MINOR' && !promptBanner && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const gLabel = savedBodyGoal.goal === 'cut' ? 'Giảm mỡ' : savedBodyGoal.goal === 'bulk' ? 'Tăng cơ' : 'Duy trì';
                    const prefix = `Hồ sơ của tôi: ${savedBodyGoal.sex === 'male' ? 'Nam' : 'Nữ'}, ${savedBodyGoal.age}t, ${vi(savedBodyGoal.heightCm)}cm, ${vi(savedBodyGoal.weightKg)}kg (BMI ${vi(savedBodyGoal.bmi)}, TDEE ${savedBodyGoal.tdee} kcal, mục tiêu ${gLabel} ${savedBodyGoal.targetCalories} kcal — P:${savedBodyGoal.macros.proteinGrams}g / C:${savedBodyGoal.macros.carbsGrams}g / F:${savedBodyGoal.macros.fatGrams}g).\n`;
                    setMessage(prev => (prev.startsWith('Hồ sơ của tôi:') ? prev : prefix + prev));
                    input.current?.focus();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/60 px-3 py-1 text-[11px] font-medium text-foreground hover:border-primary hover:bg-primary/10 cursor-pointer transition-colors"
                >
                  <Sparkles className="h-3 w-3 text-primary" />
                  <span>
                    Đính kèm chỉ số cơ thể ({vi(savedBodyGoal.weightKg)} kg · {savedBodyGoal.targetCalories} kcal)
                  </span>
                </button>
              </div>
            )}

            {/* Hiển thị tệp đính kèm kết quả tập thật nếu có */}
            {attached.length > 0 && (
              <section aria-label="Kết quả được gắn" className="flex flex-wrap items-center gap-2 px-3 py-1.5 rounded-full bg-muted border border-border w-fit text-xs text-foreground">
                <Activity className="h-3.5 w-3.5 text-primary" />
                <span className="break-all">Đã đính kèm: {attached.map((a) => <a key={a.id} href="/ket-qua-tap" className="font-semibold underline">{a.name}{' '}</a>)}</span>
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

            {attached.length > 0 && !pending && (
              <div className="flex flex-wrap gap-2">
                {['Tôi đã tập sai ở đâu?', 'Tóm tắt kết quả tập luyện', 'Hướng dẫn tôi cải thiện động tác'].map(question => (
                  <button key={question} type="button"
                    onClick={() => { setMessage(question); input.current?.focus(); }}
                    className="cursor-pointer rounded-full border border-border bg-muted/60 px-3 py-1 text-[11px] font-medium text-foreground transition-colors hover:border-primary hover:bg-primary/10">
                    {question}
                  </button>
                ))}
              </div>
            )}
            <form
              ref={formRef}
              onSubmit={send}
              className="flex min-w-0 flex-col gap-1 rounded-xl border border-border bg-card px-3 py-2 transition-colors focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-ring/20"
            >
              {session && attached.length === 0 && (
                <div className="flex w-fit max-w-full items-start gap-2 rounded-xl border border-border bg-muted px-3 py-2 text-xs text-foreground" aria-label="Buổi tập đính kèm">
                  <Activity className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <div className="min-w-0">
                    <p className="m-0 font-semibold">{nameOf(session)} · {sessionWhen(session)}</p>
                  </div>
                  <button type="button" title="Gỡ đính kèm" className="cursor-pointer hover:text-destructive" onClick={() => setSession(null)}>✕</button>
                </div>
              )}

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

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="relative">
                    <button type="button" aria-label="Đính kèm" title="Đính kèm" aria-expanded={attachMenu}
                      disabled={pending}
                      onClick={() => setAttachMenu(open => !open)}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border text-lg leading-none text-foreground transition-colors hover:bg-muted disabled:opacity-40">
                      +
                    </button>
                    {attachMenu && (
                      <>
                        <button type="button" aria-label="Đóng menu đính kèm" className="fixed inset-0 z-10 cursor-default" onClick={() => setAttachMenu(false)} />
                        <div className="absolute bottom-10 left-0 z-20 max-h-80 w-80 max-w-[80vw] overflow-y-auto rounded-xl border border-border bg-card p-1.5 text-xs text-foreground shadow-xl">
                          <p className="m-0 px-2 py-1 font-semibold">Buổi tập đã lưu</p>
                          {sessionsError && <p className="m-0 px-2 pb-1 text-destructive">Chưa tải được danh sách buổi tập.</p>}
                          {!sessionsError && sessions === null && <p className="m-0 px-2 pb-1 text-muted-foreground">Đang tải…</p>}
                          {sessions?.length === 0 && <p className="m-0 px-2 pb-1 text-muted-foreground">Chưa có buổi tập với AI nào được lưu.</p>}
                          {sessions?.map(log => (
                            <button key={log.id} type="button"
                              onClick={() => { setAttached([]); setBlockedSelection(false); setSession(log); setAttachMenu(false); input.current?.focus(); }}
                              className="block w-full cursor-pointer rounded-lg px-2 py-1.5 text-left hover:bg-muted">
                              <span className="block font-medium">{nameOf(log)}</span>
                              <span className="block text-[11px] text-muted-foreground">{sessionWhen(log)}</span>
                              <span className="block truncate text-[11px] text-muted-foreground">{sessionDetail(log)}</span>
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                  <GeminiUsageChip usage={geminiUsage} />
                </div>
                <div className="ml-auto flex min-w-0 items-center gap-1.5">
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
                      disabled={message.trim().length < 2 || selecting || blockedSelection}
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
