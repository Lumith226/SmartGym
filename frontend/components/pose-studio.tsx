'use client';

import { analyzeVideo, pose } from '../app/app/tap-ai/pose-client';
import { openPoseLink, OPEN, type PoseLink } from './pose-live-link';
import * as React from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { MoreHorizontal,
  Camera,
  Check,
  ChevronDown,
  Download,
  Dumbbell,
  FileVideo,
  FlipHorizontal2,
  Maximize,
  Minimize,
  Pause,
  PanelRight,
  Play,
  RotateCcw,
  Search,
  Activity,
  Sparkles,
  Square,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  DEFAULT_V4_EXERCISES,
  POSE_SKELETON_PAIRS,
  type V4ExerciseConfig,
} from './pose-studio-contracts';
import {
  formatSeconds,
  noDisabledExercises,
  poseStartupMessages,
  type ExercisePickerItem,
  type InferencePayload,
  type LabelResultRow,
} from './pose-studio-helpers';

/** Gợi ý sửa lỗi hiện ngay trên video, theo bài tập và nhãn lỗi. */


const RagDock = dynamic(
  () => import('./rag-dock').then(m => m.RagDock),
  { ssr: false },
);
import { cn } from '../lib/utils';
import { FORM_FIX, DEFAULT_FIX } from './pose-form-fix';
import { drawFrame, framesFromFile, toJpeg, uploadRepImages, MAX_IMAGES, type RepImage } from '../lib/rep-media';
import { RepLog, formatRepTime, type RepLogEntry } from './pose-rep-log';
import { Button } from './ui/button';

/** Studio exercise id -> the Pose service's exercise id (same ids for whole-video scoring and live sessions). */
const POSE_TARGET: Record<string, string> = {
  squat: 'bodyweight_squat', push_up: 'push_up', jump_jack: 'jumping_jacks',
  situp: 'reverse_crunch', high_knees: 'high_knees', butt_kickers: 'butt_kickers',
};
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from './ui/dialog';
import {
  clearPoseVideoDraft,
  loadPoseVideoDraft,
  savePoseVideoDraft,
  savePoseVideoPosition,
} from '../lib/pose-video-draft';

type RepDetail = { atSeconds: number; usable: boolean; errors: string[] };
type SavedLabel = { key: string; nameVi: string; kind: 'error' | 'attribute' };

/** One rep as it is saved with the result; its error labels are also added to the set's labels. */
function repDetailOf(row: any, atSeconds: number, exercise: { labels: any[] } | undefined, labels: Map<string, SavedLabel>): RepDetail {
  const errors: string[] = [];
  for (const result of (row?.label_results ?? []) as { key: string; detected?: boolean; kind?: string }[]) {
    const known = exercise?.labels.find(label => label.key === result.key);
    if (!result.detected || (result.kind ?? known?.kind) !== 'error' || !/^[a-z0-9_]{1,80}$/.test(result.key) || errors.length >= 10) continue;
    errors.push(result.key);
    if (labels.size < 40) labels.set(result.key, { key: result.key, nameVi: String(known?.name_vi ?? result.key).slice(0, 120), kind: 'error' });
  }
  return { atSeconds: Math.max(0, Math.min(14400, Math.round(atSeconds) || 0)), usable: row?.quality?.usable !== false, errors };
}

export function PoseStudio({
  ownerId,
  isAdmin = false,
  initialExercise = 'squat',
  initialExercises = DEFAULT_V4_EXERCISES,
  disabledExerciseIds = noDisabledExercises,
  exerciseFromLink = false,
  libraryExercises = [],
  catalogIds = {},
  catalogNames = {},
  onResult,
  target,
}: {
  /** Shows the result panel and the connection diagnostics. */
  isAdmin?: boolean;
  /** Inside a workout session: the counted result is handed back instead of being saved here. */
  onResult?: (result: { reps: number; aiSummary: Record<string, unknown> }) => void;
  /** Repetitions of the current set; reaching it ends the count. */
  target?: number;
  ownerId: string;
  initialExercise?: V4ExerciseConfig['id'];
  initialExercises?: V4ExerciseConfig[];
  disabledExerciseIds?: string[];
  exerciseFromLink?: boolean;
  libraryExercises?: { id: string; name: string; slug: string }[];
  /** Pose exercise id to Catalog exercise id, so a counted session can become a log. */
  catalogIds?: Record<string, string>;
  /** Vietnamese library names by pose exercise id, for exercises the AI server adds later. */
  catalogNames?: Record<string, string>;
}) {
  const [settingsOpen, setSettingsOpen] = React.useState(false);
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [moreOpen, setMoreOpen] = React.useState(false);
  const [uiIdle, setUiIdle] = React.useState(false);
  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const wake = () => {
      setUiIdle(false);
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => setUiIdle(true), 3000);
    };
    wake();
    const events = ['pointermove', 'pointerdown', 'keydown', 'touchstart'] as const;
    events.forEach(e => window.addEventListener(e, wake, { passive: true }));
    return () => { if (timer) clearTimeout(timer); events.forEach(e => window.removeEventListener(e, wake)); };
  }, []);
  React.useEffect(() => {
  }, []);

  const [exercises, setExercises] = React.useState<V4ExerciseConfig[]>(initialExercises);
  const exercisesRef = React.useRef(exercises);
  exercisesRef.current = exercises;
  const [selectedId, setSelectedId] = React.useState<V4ExerciseConfig['id']>(initialExercise);
  const [exercisePickerOpen, setExercisePickerOpen] = React.useState(false);
  const [exerciseQuery, setExerciseQuery] = React.useState('');
  const pickerRef = React.useRef<HTMLDivElement | null>(null);
  const idlePickerRef = React.useRef<HTMLButtonElement | null>(null);
  /** Opens the exercise list just above the picker button of the waiting screen. */
  const idlePickerStyle = (): React.CSSProperties | undefined => {
    const box = idlePickerRef.current?.getBoundingClientRect();
    return box ? { left: box.left, bottom: window.innerHeight - box.top + 8, width: Math.max(box.width, 288) } : undefined;
  };
  const [source, setSource] = React.useState<'camera' | 'video'>('camera');
  const [mirrored, setMirrored] = React.useState(true);

  const [connected, setConnected] = React.useState(false);
  const [configured, setConfigured] = React.useState(false);
  const [connection, setConnection] = React.useState<'checking' | 'ready' | 'retrying' | 'login'>('checking');
  const [connectionProgress, setConnectionProgress] = React.useState('Đang kiểm tra dịch vụ Pose…');
  const [connectionFailure, setConnectionFailure] = React.useState<string | null>(null);
  const [connectionAttempt, setConnectionAttempt] = React.useState(0);
  const [runtime, setRuntime] = React.useState<string | null>(null);
  const [webOrigin, setWebOrigin] = React.useState('');

  const [cameras, setCameras] = React.useState<{ id: string; label: string }[]>([]);
  const [selectedCameraId, setSelectedCameraId] = React.useState('');

  const [hasMedia, setHasMedia] = React.useState(false);
  const [mediaBusy, setMediaBusy] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [busyWhole, setBusyWhole] = React.useState(false);
  const [videoPaused, setVideoPaused] = React.useState(false);
  const [videoCurrentTime, setVideoCurrentTime] = React.useState(0);
  const [videoDuration, setVideoDuration] = React.useState(0);
  const [videoMuted, setVideoMuted] = React.useState(true);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  const studioContainerRef = React.useRef<HTMLDivElement | null>(null);
  const bottomStackRef = React.useRef<HTMLDivElement | null>(null);
  const topStackRef = React.useRef<HTMLDivElement | null>(null);
  // A still of each wrong rep goes with the saved result, only as an illustration. For a video file it is
  // read from the file after the analysis, so nothing extra runs while reps are being detected.
  const [keepImages, setKeepImages] = React.useState(true);
  const keepImagesRef = React.useRef(true);
  const framesRef = React.useRef<{ at: number; canvas: HTMLCanvasElement }[]>([]);
  const lastRepAtRef = React.useRef(0);
  React.useEffect(() => {
    try { setKeepImages(localStorage.getItem('smartgym.pose.keep-images') !== '0'); } catch { /* keep the default */ }
  }, []);
  React.useEffect(() => { keepImagesRef.current = keepImages; }, [keepImages]);
  /** The camera has no file to go back to, so a few small recent frames are kept. */
  const rememberFrame = (at: number, keypoints: number[][]) => {
    const video = videoRef.current, ring = framesRef.current;
    if (poseConfigurationRef.current.source !== 'camera' || !keepImagesRef.current || !video || at - (ring[ring.length - 1]?.at ?? 0) < 500) return;
    const slot = ring.length >= 12 ? ring.shift()!.canvas : document.createElement('canvas');
    if (drawFrame(video, slot, keypoints, POSE_SKELETON_PAIRS)) ring.push({ at, canvas: slot });
  };
  const repPicture = (now: number) => {
    const wanted = Math.max((lastRepAtRef.current + now) / 2, now - 3000);
    const best = [...framesRef.current].sort((a, b) => Math.abs(a.at - wanted) - Math.abs(b.at - wanted))[0];
    return best ? toJpeg(best.canvas) : null;
  };
  const repDetail = (row: any, atSeconds: number, exerciseId: string, labels: Map<string, SavedLabel>) =>
    repDetailOf(row, atSeconds, exercisesRef.current.find(item => item.id === exerciseId), labels);
  const addRepsRef = React.useRef<(rows: any[], timeOf: (row: any) => number) => void>(() => {});
  const [repLog, setRepLog] = React.useState<RepLogEntry[]>([]);
  /** null until the user opens or closes it: then it follows whether there is room beside the video. */
  const [logOpen, setLogOpen] = React.useState<boolean | null>(null);
  const [sideRoom, setSideRoom] = React.useState(false);
  const [wide, setWide] = React.useState(false);
  const [fullscreenLogOpen, setFullscreenLogOpen] = React.useState<boolean | null>(null);
  const [columnWidth, setColumnWidth] = React.useState(360);
  React.useEffect(() => {
    try {
      const saved = Number(localStorage.getItem('smartgym.pose.column-width'));
      if (saved) setColumnWidth(Math.max(340, Math.min(560, saved)));
    } catch { /* storage unavailable: keep the default */ }
  }, []);
  const resizeColumn = (width: number) => {
    // The video keeps at least 600px however far the handle is dragged.
    const room = (studioContainerRef.current?.clientWidth ?? 1200) - 600;
    const next = Math.round(Math.max(340, Math.min(560, room, width)));
    setColumnWidth(next);
    try { localStorage.setItem('smartgym.pose.column-width', String(next)); } catch { /* not remembered */ }
  };
  const [flash, setFlash] = React.useState<RepLogEntry | null>(null);
  const cameraStartRef = React.useRef(0);
  const [logSource, setLogSource] = React.useState<'live' | 'whole'>('live');
  const logSourceRef = React.useRef(logSource);
  logSourceRef.current = logSource;
  const [videoFile, setVideoFile] = React.useState<File | null>(null);
  const videoFileRef = React.useRef<File | null>(null);
  React.useEffect(() => { videoFileRef.current = videoFile; }, [videoFile]);
  const [resolutionText, setResolutionText] = React.useState('—');
  const [poseStatusText, setPoseStatusText] = React.useState('CHƯA CÓ NGUỒN HÌNH');
  const [noticeText, setNoticeText] = React.useState(
    'Chọn nguồn Camera trực tiếp hoặc Tải tệp video để bắt đầu quan sát chuyển động.',
  );
  const [noticeKind, setNoticeKind] = React.useState<'normal' | 'busy' | 'error' | 'success'>('normal');

  const [repCount, setRepCount] = React.useState(0);
  const repCountRef = React.useRef(0);
  repCountRef.current = repCount;
  const [measuredRepCount, setMeasuredRepCount] = React.useState<number | null>(null);
  const [displayFps, setDisplayFps] = React.useState('—');
  const [analysisFps, setAnalysisFps] = React.useState('—');
  const [roundtripMs, setRoundtripMs] = React.useState('—');

  const [viewScope, setViewScope] = React.useState<'live' | 'whole'>('live');
  const [liveResultId, setLiveResultId] = React.useState<string>();
  const [finishing, setFinishing] = React.useState(false);
  const finishingRef = React.useRef(0);
  const [liveResult, setLiveResult] = React.useState<InferencePayload | null>(null);
  const [wholeResultId, setWholeResultId] = React.useState<string>();
  const [wholeResult, setWholeResult] = React.useState<InferencePayload | null>(null);

  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const overlayRef = React.useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const socketRef = React.useRef<PoseLink | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const objectUrlRef = React.useRef<string | null>(null);
  const videoChoiceRef = React.useRef(0);
  const videoDraftRef = React.useRef<{ id: string; time: number } | null>(null);
  const resumeTimeRef = React.useRef<number | null>(null);
  // ADR 0034: every counted session is saved to the log by itself, no save button.
  const aiSessionRef = React.useRef<{ key: string; startedAt: number; baseline: number; reps: number; labels: Map<string, { key: string; nameVi: string; kind: 'error' | 'attribute' }>; usable: boolean; details: RepDetail[]; images: RepImage[] } | null>(null);
  const aiBaselineRef = React.useRef(0);
  const aiFlushRef = React.useRef<(keepalive?: boolean) => void>(() => {});
  const poseConfigurationRef = React.useRef({ exerciseId: initialExercise, source: 'camera' as 'camera' | 'video' });
  const generationRef = React.useRef(0);
  // Seeking starts a new tracker on the server: the counter carries on from here, and a stretch
  // already analysed is shown again without being saved twice.
  const countOffsetRef = React.useRef(0);
  // Opened for one exercise of a workout session: its result belongs to that exercise only.
  const [fromWorkout, setFromWorkout] = React.useState(false);
  React.useEffect(() => { setFromWorkout(Boolean(new URLSearchParams(window.location.search).get('handoff'))); }, []);
  const exerciseLocked = Boolean(onResult) || fromWorkout;
  const frameIdRef = React.useRef(0);
  const inFlightRef = React.useRef(false);
  const pendingRef = React.useRef<{ frameId: number; captureAt: number } | null>(null);
  const lastSentAtRef = React.useRef(-Infinity);
  const lastSentMediaRef = React.useRef(-1);
  const displayTimesRef = React.useRef<number[]>([]);
  const analysisTimesRef = React.useRef<number[]>([]);
  const pointsRef = React.useRef<number[][]>([]);
  const poseReceivedAtRef = React.useRef(0);
  const runningRef = React.useRef(false);
  const analysisAttemptRef = React.useRef(0);
  const configuredRef = React.useRef(false);
  const hasMediaRef = React.useRef(false);
  const reconnectTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const connectionAttemptRef = React.useRef<AbortController | null>(null);
  const countdownTimerRef = React.useRef<any>(null);
  const hasErrorRef = React.useRef(false);
  const handleToggleAnalysisRef = React.useRef<() => void>(() => {});

  const [countdown, setCountdown] = React.useState<number | null>(null);
  const [dockMinimized, setDockMinimized] = React.useState(true);

  const activeExercise = React.useMemo(
    () => exercises.find(e => e.id === selectedId) ?? exercises[0],
    [exercises, selectedId],
  );

  const filteredExercises = React.useMemo<ExercisePickerItem[]>(() => {
    const q = exerciseQuery.trim().toLowerCase();
    if (!q) {
      return exercises.map((item, idx) => ({
        id: item.id,
        name: item.name,
        isPoseSupported: true,
        enabled: item.enabled !== false,
        shortcutIndex: idx + 1,
      }));
    }

    // 1. Lọc các bài tập trong danh sách Pose
    const poseMatches: ExercisePickerItem[] = exercises
      .filter(
        e =>
          e.name.toLowerCase().includes(q) ||
          e.id.toLowerCase().includes(q) ||
          e.labels.some(l => l.name_vi.toLowerCase().includes(q)),
      )
      .map((item, idx) => ({
        id: item.id,
        name: item.name,
        isPoseSupported: true,
        enabled: item.enabled !== false,
        shortcutIndex: idx + 1,
      }));

    // 2. Lọc các bài tập trong Thư viện chung mà chưa hỗ trợ Pose
    const existingIds = new Set(exercises.map(e => e.id));
    const libraryMatches: ExercisePickerItem[] = libraryExercises
      .filter(
        lib =>
          !existingIds.has(lib.id) &&
          lib.name.toLowerCase().includes(q),
      )
      .map(lib => ({
        id: lib.id,
        name: lib.name,
        isPoseSupported: false,
        enabled: false,
        slug: lib.slug,
      }));

    return [...poseMatches, ...libraryMatches];
  }, [exerciseQuery, exercises, libraryExercises]);

  React.useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (pickerRef.current && !pickerRef.current.contains(e.target as Node)) {
        setExercisePickerOpen(false);
      }
    }
    if (exercisePickerOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [exercisePickerOpen]);

  const activeResult = viewScope === 'whole' ? wholeResult : liveResult;

  const noticeTimerRef = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const setNotice = React.useCallback(
    (msg: string, kind: 'normal' | 'busy' | 'error' | 'success' = 'normal') => {
      setNoticeText(msg);
      setNoticeKind(kind);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      if (kind !== 'busy') noticeTimerRef.current = setTimeout(() => setNoticeText(''), kind === 'error' ? 9000 : 5000);
    },
    [],
  );
  /** Thông báo hiện ngay trên video (dễ thấy khi đứng xa), thay cho toast nhỏ ở góc. */
  const notify = React.useMemo(() => ({
    success: (title: string, desc?: string) => setNotice(desc ? `${title} ${desc}` : title, 'success'),
    error: (title: string, desc?: string) => setNotice(desc ? `${title} ${desc}` : title, 'error'),
    info: (title: string, desc?: string) => setNotice(desc ? `${title} ${desc}` : title, 'normal'),
  }), [setNotice]);


  const clearObservations = React.useCallback((clearWhole = false) => {
    aiFlushRef.current();
    aiBaselineRef.current = 0;
    countOffsetRef.current = 0;
    setLiveResult(null);
    setLiveResultId(undefined);
    pointsRef.current = [];
    poseReceivedAtRef.current = 0;
    analysisTimesRef.current = [];
    setRepCount(0);
    setRepLog([]);
    setFlash(null);
    cameraStartRef.current = 0;
    setMeasuredRepCount(null);
    setAnalysisFps('—');
    setRoundtripMs('—');
    if (clearWhole) {
      setWholeResult(null);
      setWholeResultId(undefined);
      setViewScope('live');
    }
  }, []);

  const sendConfigure = React.useCallback(
    (nextExerciseId: string, nextSource: 'camera' | 'video', clearWhole = false, keepObservations = false) => {
      poseConfigurationRef.current = { exerciseId: nextExerciseId, source: nextSource };
      const draft = videoDraftRef.current;
      if (draft && nextSource === 'video') savePoseVideoPosition(ownerId, { ...draft, exerciseId: nextExerciseId });
      generationRef.current += 1;
      configuredRef.current = false;
      setConfigured(false);
      inFlightRef.current = false;
      pendingRef.current = null;
      lastSentMediaRef.current = -1;
      lastSentAtRef.current = -Infinity;
      if (!keepObservations) clearObservations(clearWhole);
      const ws = socketRef.current;
      if (ws && ws.readyState === OPEN) {
        ws.send(
          JSON.stringify({
            type: 'configure',
            exercise: nextExerciseId,
            source: nextSource,
            generation: generationRef.current,
          }),
        );
      }
    },
    [clearObservations],
  );

  // Pausing keeps the counted session open; only endAnalysis saves it.
  const [held, setHeld] = React.useState(false);
  const heldRef = React.useRef(false);
  const pauseAnalysis = React.useCallback(() => {
    heldRef.current = true;
    setHeld(true);
    analysisAttemptRef.current += 1;
    runningRef.current = false;
    setRunning(false);
    const video = videoRef.current;
    if (video && !video.srcObject) {
      video.pause();
      video.playbackRate = 1;
      setVideoPaused(true);
    }
  }, []);

  const endAnalysis = React.useCallback(() => {
    aiFlushRef.current();
    pauseAnalysis();
    heldRef.current = false;
    setHeld(false);
  }, [pauseAnalysis]);

  const stopMedia = React.useCallback(() => {
    endAnalysis();
    pointsRef.current = [];
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    const v = videoRef.current;
    if (v) {
      v.pause();
      v.srcObject = null;
      v.removeAttribute('src');
      v.load();
    }
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
    hasMediaRef.current = false;
    setHasMedia(false);
    displayTimesRef.current = [];
    setResolutionText('—');
    setDisplayFps('—');
    setPoseStatusText('CHƯA CÓ NGUỒN HÌNH');
  }, [endAnalysis]);

  const showVideo = React.useCallback((file: File, id: string, time: number, exerciseId: string) => {
    videoDraftRef.current = null;
    stopMedia();
    const video = videoRef.current;
    if (!video) return;

    videoDraftRef.current = { id, time };
    resumeTimeRef.current = time;
    setSource('video');
    setMirrored(false);
    setVideoFile(file);
    setSelectedId(exerciseId);
    setVideoPaused(true);
    setVideoCurrentTime(time);
    objectUrlRef.current = URL.createObjectURL(file);
    video.src = objectUrlRef.current;
    video.controls = false;
    sendConfigure(exerciseId, 'video', true);
    setNotice(
      `Đã nạp tệp "${file.name}". Bấm "Phân tích" để xem nhận xét ngay hoặc "Chấm cả video".`,
    );
  }, [sendConfigure, setNotice, stopMedia]);

  const checkpointVideo = React.useCallback((video?: HTMLVideoElement | null) => {
    const draft = videoDraftRef.current;
    if (!draft || resumeTimeRef.current !== null) return;
    if (video && video.readyState > 0) draft.time = video.currentTime;
    savePoseVideoPosition(ownerId, { ...draft, exerciseId: poseConfigurationRef.current.exerciseId });
  }, []);

  const listCameraDevices = React.useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = all
        .filter(d => d.kind === 'videoinput')
        .map((d, idx) => ({ id: d.deviceId, label: d.label || `Camera ${idx + 1}` }));
      setCameras(videoInputs);
    } catch {}
  }, []);

  const connectServer = React.useCallback(
    async (retry = false) => {
      connectionAttemptRef.current?.abort();
      const attempt = new AbortController();
      connectionAttemptRef.current = attempt;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = null;
      }
      if (socketRef.current) {
        const oldSocket = socketRef.current;
        socketRef.current = null;
        oldSocket.close();
      }
      configuredRef.current = false;
      setConfigured(false);
      inFlightRef.current = false;
      pendingRef.current = null;
      setConnected(false);
      setRuntime(null);
      setConnection('checking');
      setConnectionAttempt(count => count + 1);
      setConnectionProgress('Đang kiểm tra dịch vụ Pose…');

      function reconnect(reason: string) {
        if (attempt.signal.aborted) return;
        setConnected(false);
        setRuntime(null);
        setConnection('retrying');
        setConnectionFailure(reason);
        configuredRef.current = false;
        setConfigured(false);
        if (runningRef.current) endAnalysis();
        if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = setTimeout(() => void connectServer(true), 3000);
      }

      let failure = 'Web không nhận được phản hồi từ dịch vụ Pose.';
      try {
        const api = '/api/pose-studio';
        const healthRes = await fetch(`${api}/health`, {
          signal: AbortSignal.any([attempt.signal, AbortSignal.timeout(3500)]),
        });
        if (attempt.signal.aborted) return;
        if (healthRes.status === 401) {
          setConnection('login');
          setNotice('Hãy đăng nhập để phân tích bằng Camera hoặc Video.', 'error');
          return;
        }
        if (!healthRes.ok) {
          const problem = healthRes.status === 503 ? await healthRes.json().catch(() => null) : null;
          const stage = typeof problem?.detail === 'string' && Object.hasOwn(poseStartupMessages, problem.detail)
            ? poseStartupMessages[problem.detail] : null;
          reconnect(healthRes.status === 503
            ? stage ?? 'Web trả HTTP 503. Dịch vụ Pose có thể đang khởi động hoặc chưa phản hồi.'
            : `Kiểm tra dịch vụ Pose thất bại (HTTP ${healthRes.status}).`);
          return;
        }
        const health = await healthRes.json();
        if (!health.ready) {
          reconnect('Dịch vụ Pose đang nạp mô hình.');
          return;
        }

        setConnectionProgress('Dịch vụ Pose đã phản hồi. Đang mở kết nối phân tích…');
        failure = 'Dịch vụ Pose đã phản hồi nhưng chưa mở được kết nối phân tích.';
        const exRes = await fetch(`${api}/exercises`, {
          signal: AbortSignal.any([attempt.signal, AbortSignal.timeout(3500)]),
        }).catch(() => null);
        if (exRes?.ok) {
          const exData = await exRes.json().catch(() => null);
          if (Array.isArray(exData?.exercises) && exData.exercises.length) {
            setExercises(prev => {
              const current = new Map(prev.map(exercise => [exercise.id, exercise]));
              for (const remote of exData.exercises as V4ExerciseConfig[]) {
                const known = current.get(remote.id);
                current.set(remote.id, {
                  id: remote.id,
                  name: known?.name || catalogNames[remote.id] || remote.name,
                  subtitle: known?.subtitle || remote.subtitle || '',
                  version: remote.version || known?.version || '',
                  catalogSlug: known?.catalogSlug || '',
                  label_count: remote.label_count || known?.label_count || 0,
                  labels: Array.isArray(remote.labels) && remote.labels.length ? remote.labels : known?.labels ?? [],
                  enabled: !disabledExerciseIds.includes(remote.id),
                });
              }
              return [...current.values()];
            });
          }
        }

        if (attempt.signal.aborted) return;
        const ws = openPoseLink(POSE_TARGET);
        socketRef.current = ws;
        const handshake = setTimeout(() => {
          failure = 'Mở kết nối phân tích quá thời gian chờ.';
          ws.close();
        }, 7000);
        attempt.signal.addEventListener('abort', () => clearTimeout(handshake), { once: true });

        ws.onopen = () => {
          clearTimeout(handshake);
          if (socketRef.current !== ws || attempt.signal.aborted) return;
          if (reconnectTimerRef.current) {
            clearTimeout(reconnectTimerRef.current);
            reconnectTimerRef.current = null;
          }
          const gpuLabel =
            health.runtime?.device === 'dml'
              ? 'GPU · DirectML'
              : health.runtime?.device === 'cuda'
                ? 'GPU · CUDA'
                : health.runtime?.device === 'cpu' ? 'CPU' : null;
          setConnected(true);
          setConnection('ready');
          setConnectionFailure(null);
          setRuntime(gpuLabel);
          failure = 'Kết nối phân tích vừa bị ngắt.';
          const configuration = poseConfigurationRef.current;
          sendConfigure(configuration.exerciseId, configuration.source, false, retry);
          setNotice(retry ? 'Đã kết nối lại. Bấm Phân tích để tiếp tục.' : 'Đã kết nối Server AI.');
        };

        ws.onmessage = ({ data }) => {
          if (socketRef.current !== ws) return;
          let message: Record<string, any>;
          try {
            message = JSON.parse(data);
          } catch {
            return;
          }
          if (message.type === 'ready' && message.generation === generationRef.current) {
            configuredRef.current = true;
            setConfigured(true);
            inFlightRef.current = false;
            pendingRef.current = null;
          } else if (message.type === 'result' && message.generation === generationRef.current) {
            const pending = pendingRef.current;
            inFlightRef.current = false;
            pendingRef.current = null;
            if (!runningRef.current || (poseConfigurationRef.current.source === 'camera' && pending?.frameId !== message.frame_id)) return;
            const now = performance.now();
            const lag = (videoRef.current?.currentTime ?? 0) - Number(message.timestamp);
            pointsRef.current = poseConfigurationRef.current.source === 'video' && lag > 0.25 ? [] : message.keypoints || [];
            // A video does not wait for the analysis by itself. Slow it down while results fall behind, so the
            // skeleton stays on the person and the count appears in time; a pause would end the session instead.
            const playing = videoRef.current;
            if (playing && poseConfigurationRef.current.source === 'video' && !playing.srcObject) {
              // Full speed below 0.05 s, nearly still at 0.24 s: the balance stays under the 0.25 s drawing limit above.
              const target = Math.min(1, Math.max(0.0625, 1 - (lag - 0.05) / 0.2));
              if (Math.abs(playing.playbackRate - target) > 0.05) playing.playbackRate = target;
            }
            poseReceivedAtRef.current = now;
            setLiveResult(message.result || null);
            cameraStartRef.current ||= now;
            rememberFrame(now, message.keypoints || []);
            const repTime = poseConfigurationRef.current.source === 'video' ? Number(message.timestamp) : (now - cameraStartRef.current) / 1000;
            const completed: any[] = Array.isArray(message.completed_rep_results) ? message.completed_rep_results : [];
            if (completed.length) addRepsRef.current(completed, () => repTime);
            analysisTimesRef.current.push(now);
            analysisTimesRef.current = analysisTimesRef.current.filter(t => now - t < 2000);
            setRoundtripMs(poseConfigurationRef.current.source === 'video'
              ? `trễ ${Math.max(0, lag).toFixed(1)} s` : `${Math.round(now - (pending?.captureAt ?? now))} ms`);
            setRepCount(countOffsetRef.current + (Number(message.rep_count) || 0));
            setMeasuredRepCount(Number.isInteger(message.rep_count) && message.rep_count >= 0 ? message.rep_count : null);
            if (Number.isInteger(message.rep_count) && message.rep_count >= 0) {
              const count = message.rep_count as number;
              if (count < aiBaselineRef.current) aiBaselineRef.current = 0;
              let session = aiSessionRef.current;
              if (!session && count > aiBaselineRef.current) {
                session = aiSessionRef.current = { key: crypto.randomUUID(), startedAt: Date.now(), baseline: aiBaselineRef.current, reps: 0, labels: new Map(), details: [], images: [], usable: false };
              }
              if (session) {
                session.reps = Math.max(0, count - session.baseline);
                for (const row of completed) {
                  if (session.details.length >= 100) break;
                  const detail = repDetail(row, repTime, poseConfigurationRef.current.exerciseId, session.labels);
                  session.details.push(detail);
                  if (detail.errors.length && detail.usable && session.images.length < MAX_IMAGES) {
                    const jpegBase64 = repPicture(now);
                    if (jpegBase64) session.images.push({ rep: session.details.length, jpegBase64 });
                  }
                }
                if (message.result?.quality?.usable !== false && message.found) session.usable = true;
                for (const row of (message.result?.label_results ?? []) as LabelResultRow[]) {
                  if (!row.detected || session.labels.size >= 40) continue;
                  const known = exercisesRef.current.find(item => item.id === poseConfigurationRef.current.exerciseId)?.labels.find(label => label.key === row.key);
                  const nameVi = String(known?.name_vi ?? row.key).slice(0, 120);
                  if (/^[a-z0-9_]{1,80}$/.test(row.key)) session.labels.set(row.key, { key: row.key, nameVi, kind: (row.kind ?? known?.kind) === 'error' ? 'error' : 'attribute' });
                }
              }
            }
            if (completed.length) lastRepAtRef.current = now;
            setPoseStatusText(
              message.found
                ? ({ READY: 'SẴN SÀNG', IN_REP: 'ĐANG TRONG LƯỢT' } as Record<string, string>)[
                    message.state
                  ] || message.state
                : 'CHƯA THẤY KHỚP ĐỦ RÕ',
            );
          } else if (message.type === 'error') {
            inFlightRef.current = false;
            pendingRef.current = null;
            if (runningRef.current) endAnalysis();
            setNotice(message.message || 'Lỗi từ Server AI.', 'error');
          }
        };

        ws.onclose = () => {
          clearTimeout(handshake);
          if (socketRef.current !== ws) return;
          socketRef.current = null;
          reconnect(failure);
        };
      } catch (error) {
        reconnect(error instanceof DOMException && error.name === 'TimeoutError'
          ? 'Kiểm tra dịch vụ Pose quá thời gian chờ.'
          : failure);
      }
    },
    [disabledExerciseIds, endAnalysis, sendConfigure, setNotice],
  );

  React.useEffect(() => {
    setWebOrigin(window.location.origin);
    void connectServer();
    void listCameraDevices();
    return () => {
      connectionAttemptRef.current?.abort();
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      const socket = socketRef.current;
      socketRef.current = null;
      socket?.close();
      stopMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  React.useEffect(() => {
    const choice = videoChoiceRef.current;
    let mounted = true;
    void loadPoseVideoDraft(ownerId).then(draft => {
      if (!draft || !mounted || videoDraftRef.current || choice !== videoChoiceRef.current) return;
      const retainedExercise = initialExercises.find(exercise => exercise.id === draft.exerciseId);
      if (exerciseFromLink && draft.exerciseId !== initialExercise) { void clearPoseVideoDraft(ownerId); return; }
      const exerciseId = retainedExercise?.id ?? initialExercise;
      showVideo(draft.file, draft.id, draft.time, exerciseId);
    }).catch(() => {
      if (mounted && choice === videoChoiceRef.current) {
        setNotice('Chưa khôi phục được video. Bạn có thể chọn lại tệp.', 'error');
      }
    });
    const checkpoint = () => checkpointVideo(videoRef.current);
    window.addEventListener('pagehide', checkpoint);
    return () => {
      mounted = false;
      checkpoint();
      window.removeEventListener('pagehide', checkpoint);
    };
  }, [checkpointVideo, exerciseFromLink, initialExercise, initialExercises, setNotice, showVideo]);

  // Decided by what is on screen, not by document.fullscreenElement: where the browser refuses native
  // fullscreen the studio is still stretched over the window, and the same button has to bring it back.
  const handleToggleFullscreen = () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      void studioContainerRef.current?.requestFullscreen?.().catch(() => {});
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement) void document.exitFullscreen?.();
    }
  };

  React.useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Keyboard shortcuts 1–4 for selecting the 4 V4 exercises
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const tag = (e.target as HTMLElement | null)?.tagName ?? '';
      if (/input|select|textarea/i.test(tag) || busyWhole) return;
      if (e.code === 'Space') {
        if ((e.target as HTMLElement | null)?.closest('button, a, [contenteditable]')) return;
        e.preventDefault();
        if (!e.repeat) handleToggleAnalysisRef.current();
        return;
      }
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < exercises.length) {
        const next = exercises[idx];
        if (next.enabled !== false) {
          selectExerciseRef.current(next.id);
        } else {
          setNotice(`Bài tập ${next.name} hiện đang tắt trong Phòng tập AI.`, 'error');
        }
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [busyWhole, exercises, sendConfigure, source]);

  // Animation loop for skeleton overlay + FPS counters + sending frames
  React.useEffect(() => {
    const captureCanvas = document.createElement('canvas');
    const captureCtx = captureCanvas.getContext('2d');
    let rafId = 0;
    let lastMetricUpdate = 0;
    let lastMediaTime = -1;
    const video = videoRef.current;
    const usePresentationClock = source === 'video' && typeof video?.requestVideoFrameCallback === 'function';
    let videoCallback: number | undefined;
    // Read the presentation timestamp of the decoded picture, not the display refresh clock.
    function presented(now: number, metadata: VideoFrameCallbackMetadata) {
      if (!video) return;
      videoCallback = video.requestVideoFrameCallback(presented);
      maybeSendFrame(now, metadata.mediaTime);
    }

    function rate(times: number[], now: number) {
      const recent = times.filter(t => now - t < 2000);
      return recent.length > 1
        ? ((recent.length - 1) * 1000) / Math.max(1, recent[recent.length - 1] - recent[0])
        : 0;
    }

    function maybeSendFrame(now: number, mediaTime: number) {
      const v = videoRef.current;
      const ws = socketRef.current;
      if (
        !v ||
        !runningRef.current ||
        !configuredRef.current ||
        inFlightRef.current ||
        !hasMediaRef.current ||
        v.paused ||
        v.ended ||
        v.readyState < 2
      ) {
        return;
      }
      if (!ws || ws.readyState !== OPEN || ws.bufferedAmount > 256 * 1024) return;
      if (mediaTime <= lastSentMediaRef.current || (source === 'camera' && now - lastSentAtRef.current < 40)) return;

      if (source === 'video' && mediaTime - lastSentMediaRef.current < 1 / 30 - 0.001) return;
      const gen = generationRef.current;
      inFlightRef.current = true;
      lastSentAtRef.current = now;
      lastSentMediaRef.current = mediaTime;

      const scale = Math.min(1, 640 / Math.max(1, v.videoWidth), 480 / Math.max(1, v.videoHeight)); // the live API takes at most 640×480
      captureCanvas.width = Math.max(1, Math.round(v.videoWidth * scale));
      captureCanvas.height = Math.max(1, Math.round(v.videoHeight * scale));
      captureCtx?.drawImage(v, 0, 0, captureCanvas.width, captureCanvas.height);
      const frameId = ++frameIdRef.current;
      pendingRef.current = { frameId, captureAt: now };

      const meta = new TextEncoder().encode(JSON.stringify({ frame_id: frameId, timestamp: mediaTime, generation: gen }));
      const header = new ArrayBuffer(4);
      new DataView(header).setUint32(0, meta.length, true);
      if (source === 'video') {
        // Capture the current picture synchronously so "ended" cannot overtake the final JPEG.
        try {
          const jpeg = atob(captureCanvas.toDataURL('image/jpeg', 0.82).split(',')[1]);
          ws.send(new Blob([header, meta, Uint8Array.from(jpeg, c => c.charCodeAt(0))]));
        } catch {
          void ws.endSession(false);
          endAnalysis();
          setNotice('Không đọc được khung hình. Phiên phân tích chưa được lưu.', 'error');
        } finally { inFlightRef.current = false; }
      } else {
        captureCanvas.toBlob(blob => {
          if (gen !== generationRef.current || ws !== socketRef.current) return;
          if (!blob || !runningRef.current || ws.readyState !== OPEN) { inFlightRef.current = false; return; }
          ws.send(new Blob([header, meta, blob]));
        }, 'image/jpeg', 0.82);
      }
    }

    function tick(now: number) {
      const v = videoRef.current;
      const overlay = overlayRef.current;
      if (v && hasMediaRef.current && !v.paused && !v.ended && v.readyState >= 2) {
        if (v.currentTime !== lastMediaTime || source === 'camera') {
          lastMediaTime = v.currentTime;
          displayTimesRef.current.push(now);
          displayTimesRef.current = displayTimesRef.current.filter(t => now - t < 1500);
          if (!usePresentationClock) maybeSendFrame(now, source === 'camera' ? now / 1000 : v.currentTime);
        }
      }

      if (overlay && v) {
        const dpr = window.devicePixelRatio || 1;
        const w = Math.round(overlay.clientWidth * dpr);
        const h = Math.round(overlay.clientHeight * dpr);
        if (overlay.width !== w || overlay.height !== h) {
          overlay.width = w;
          overlay.height = h;
        }
        const ctx = overlay.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          const pts = pointsRef.current;
          const showCurrentPose = runningRef.current && now - poseReceivedAtRef.current < 500;
          const showPausedPose = !runningRef.current && source === 'video' && v.paused;
          if (pts.length && v.videoWidth && (showCurrentPose || showPausedPose)) {
            const scale = Math.min(w / v.videoWidth, h / v.videoHeight);
            const drawW = v.videoWidth * scale;
            const drawH = v.videoHeight * scale;
            const offX = (w - drawW) / 2;
            const offY = (h - drawH) / 2;
            const pt = (i: number): [number, number] => [
              offX + pts[i][0] * drawW,
              offY + pts[i][1] * drawH,
            ];
            const hasErr = hasErrorRef.current;
            ctx.lineWidth = (hasErr ? 3.2 : 2.4) * dpr;
            ctx.strokeStyle = hasErr ? '#ef4444' : '#e0183a';
            ctx.fillStyle = hasErr ? '#ef4444' : '#f43f5e';
            for (const [a, b] of POSE_SKELETON_PAIRS) {
              if (!pts[a] || !pts[b] || Math.min(pts[a][2], pts[b][2]) < 0.25) continue;
              const [x1, y1] = pt(a);
              const [x2, y2] = pt(b);
              ctx.beginPath();
              ctx.moveTo(x1, y1);
              ctx.lineTo(x2, y2);
              ctx.stroke();
            }
            for (let i = 0; i < pts.length; i++) {
              if (!pts[i] || pts[i][2] < 0.25) continue;
              const [x, y] = pt(i);
              ctx.beginPath();
              ctx.arc(x, y, (hasErr ? 4.0 : 3.2) * dpr, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }

      if (now - lastMetricUpdate > 500) {
        if (v && hasMediaRef.current && !v.paused && !v.ended) {
          const dfps = rate(displayTimesRef.current, now);
          setDisplayFps(dfps > 0 ? dfps.toFixed(1) : '—');
        }
        if (runningRef.current) {
          const afps = rate(analysisTimesRef.current, now);
          setAnalysisFps(afps > 0 ? afps.toFixed(1) : '—');
        }
        lastMetricUpdate = now;
      }

      rafId = requestAnimationFrame(tick);
    }

    rafId = requestAnimationFrame(tick);
    if (usePresentationClock && video) videoCallback = video.requestVideoFrameCallback(presented);
    return () => {
      cancelAnimationFrame(rafId);
      if (videoCallback !== undefined) video?.cancelVideoFrameCallback(videoCallback);
    };
  }, [source]);

  async function handleOpenCamera(customDeviceId?: string) {
    if (busyWhole || mediaBusy) return;
    const choice = ++videoChoiceRef.current;
    if (!navigator.mediaDevices?.getUserMedia) {
      setNotice('Trình duyệt chưa cấp quyền truy cập Camera.', 'error');
      return;
    }
    setSource('camera');
    setMirrored(true);
    checkpointVideo(videoRef.current);
    videoDraftRef.current = null;
    resumeTimeRef.current = null;
    setVideoFile(null);
    stopMedia();
    sendConfigure(selectedId, 'camera', true);
    setMediaBusy(true);
    setNotice('Đang mở camera trực tiếp...', 'busy');
    try {
      const targetDevice = customDeviceId ?? selectedCameraId;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          frameRate: { ideal: 30, max: 30 },
          ...(targetDevice ? { deviceId: { exact: targetDevice } } : { facingMode: 'user' }),
        },
        audio: false,
      });
      const v = videoRef.current;
      if (!v || choice !== videoChoiceRef.current) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      streamRef.current = stream;
      v.srcObject = stream;
      v.controls = false;
      await v.play();
      if (choice !== videoChoiceRef.current) return;
      hasMediaRef.current = true;
      setHasMedia(true);
      setResolutionText(`${v.videoWidth || 640} × ${v.videoHeight || 480}`);
      setPoseStatusText('CAMERA TRỰC TIẾP SẴN SÀNG');
      await listCameraDevices();
      setNotice('Camera đã sẵn sàng. Bấm "Bắt đầu phân tích" để đếm nhịp và kiểm tra kỹ thuật.');
    } catch {
      if (choice !== videoChoiceRef.current) return;
      stopMedia();
      setNotice(
        'Không mở được camera. Hãy kiểm tra quyền truy cập camera trên trình duyệt hoặc chuyển sang Tải tệp video.',
        'error',
      );
    } finally {
      setMediaBusy(false);
    }
  }

  function handleSelectVideoFile(file: File | undefined) {
    if (!file || busyWhole) return;
    if (!file.type.startsWith('video/') || file.size === 0 || file.size > 100*1024*1024) { setNotice('Chọn tệp video không rỗng, tối đa 100 MB.','error'); return; }
    const choice = ++videoChoiceRef.current;
    const id = window.crypto.randomUUID();
    void savePoseVideoDraft(ownerId, file, { id, time: 0, exerciseId: selectedId }).catch(() => {
      if (videoRef.current && choice === videoChoiceRef.current) {
        setNotice('Video dùng được trên trang này. Trình duyệt chưa lưu được tệp để mở lại.', 'error');
      }
    });
    showVideo(file, id, 0, selectedId);
  }

  function handleCloseSource() {
    videoChoiceRef.current += 1;
    videoDraftRef.current = null;
    resumeTimeRef.current = null;
    setVideoFile(null);
    if (source === 'video') void clearPoseVideoDraft(ownerId);
    stopMedia();
  }

  function selectExercise(id: V4ExerciseConfig['id']) {
    if (id === selectedId || exerciseLocked || busyWhole) return;
    // Stop first, so what was counted is saved under the exercise it was counted for.
    endAnalysis();
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
      setCountdown(null);
    }
    const removedVideo = source === 'video' && Boolean(videoFile);
    if (removedVideo) handleCloseSource();
    setSelectedId(id);
    sendConfigure(id, source, true);
    if (removedVideo) setNotice('Đã đổi bài tập nên video cũ được gỡ. Hãy chọn video của bài mới.');
  }
  const selectExerciseRef = React.useRef(selectExercise);
  selectExerciseRef.current = selectExercise;

  async function handleVideoMode() {
    if (busyWhole || mediaBusy) return;
    if (source === 'video') {
      fileInputRef.current?.click();
      return;
    }
    const choice = ++videoChoiceRef.current;
    checkpointVideo(videoRef.current);
    stopMedia();
    setSource('video');
    setNotice('Chọn video để xem trước. Video chỉ được gửi tới máy chủ khi bạn bắt đầu phân tích.');
    const draft = await loadPoseVideoDraft(ownerId).catch(() => null);
    if (!videoRef.current || choice !== videoChoiceRef.current) return;
    if (draft && draft.exerciseId === selectedId) {
      showVideo(draft.file, draft.id, draft.time, selectedId);
    } else {
      fileInputRef.current?.click();
    }
  }

  const startRunningInternal = React.useCallback(async () => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdown(null);

    const v = videoRef.current;
    if (!v || !hasMedia || runningRef.current) return;
    if (!connected) {
      setNotice('AI chưa kết nối. Hãy chờ kết nối lại rồi bấm Phân tích.', 'error');
      return;
    }
    if (finishingRef.current) { notify.info('Hãy chờ lưu xong phiên trước.'); return; }
    const attempt = ++analysisAttemptRef.current;
    const continuing = heldRef.current && socketRef.current?.hasSession();
    heldRef.current = false;
    setHeld(false);
    runningRef.current = true;
    setRunning(true);

    // A presented frame's mediaTime may be ahead of currentTime when paused.
    // onSeeking already invalidates the session for a change of position.
    const resumeVideo = continuing && configuredRef.current && !v.ended;
    if (source === 'video') {
      if (!resumeVideo) configuredRef.current = false;
      if (v.ended) v.currentTime = 0;
      if (!resumeVideo) {
        // Open the real-time session first and wait for the engine, so the start of the video is not lost.
        const carryOnVideo = false;
        sendConfigure(selectedId, source, false, carryOnVideo);
        const waitedFrom = performance.now();
        while (!configuredRef.current && performance.now() - waitedFrom < 8000 && attempt === analysisAttemptRef.current) {
          await new Promise(resolve => setTimeout(resolve, 50));
        }
        if (attempt !== analysisAttemptRef.current) return;
      }
      try {
        await v.play();
      } catch {
        if (attempt === analysisAttemptRef.current) {
          pauseAnalysis();
          setNotice('Hãy bấm phát video trước khi bắt đầu phân tích.', 'error');
        }
        return;
      }
    }
    if (attempt !== analysisAttemptRef.current) return;

    setViewScope('live');
    if (!resumeVideo && source !== 'video') {
      // Continuing after a pause keeps the count and log: the server tracker restarts at 0,
      // so the counter carries on from what is already shown.
      const carryOn = source === 'camera' && repCountRef.current > 0 && !exerciseLocked;
      sendConfigure(selectedId, source, false, carryOn);
      if (carryOn) { countOffsetRef.current = repCountRef.current; aiBaselineRef.current = 0; }
    }
    setDockMinimized(true);
    setPoseStatusText('ĐANG QUAN SÁT CHUYỂN ĐỘNG');
    setNotice('Đang gửi khung hình thời gian thực tới engine Pose...');
  }, [connected, hasMedia, pauseAnalysis, selectedId, sendConfigure, setNotice, source, videoFile, exerciseLocked]);

  const handleToggleAnalysis = React.useCallback(() => {
    if (countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
      setCountdown(null);
      setNotice('Đã hủy đếm ngược.');
      return;
    }

    if (runningRef.current) {
      pauseAnalysis();
      setNotice('Đã tạm dừng. Bấm Tiếp tục để tập tiếp, hoặc Kết thúc để lưu kết quả.');
      return;
    }

    const v = videoRef.current;
    if (!v || !hasMedia) return;

    // Camera trực tiếp: Bắt đầu đếm ngược 3s để người dùng lùi xa vào khung hình
    if (source === 'camera' && !heldRef.current) {
      let count = 3;
      setCountdown(count);
      setNotice('Chuẩn bị vào vị trí (cách 2–3m): 3 giây...', 'busy');

      countdownTimerRef.current = setInterval(() => {
        count -= 1;
        if (count > 0) {
          setCountdown(count);
          setNotice(`Chuẩn bị vào vị trí (cách 2–3m): ${count} giây...`, 'busy');
        } else {
          clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
          void startRunningInternal();
        }
      }, 1000);
    } else {
      void startRunningInternal();
    }
  }, [hasMedia, pauseAnalysis, repCount, setNotice, source, startRunningInternal]);

  React.useEffect(() => {
    handleToggleAnalysisRef.current = handleToggleAnalysis;
  }, [handleToggleAnalysis]);

  function saveWholeResult(rows: any[], file: File, poseResultId: string, note = 'Chấm cả video với AI') {
    if (!rows.length) return;
    const exercise = exercisesRef.current.find(item => item.id === selectedId);
    const labels = new Map<string, { key: string; nameVi: string; kind: 'error' | 'attribute' }>();
    for (const result of rows.flatMap(row => (row.label_results ?? []) as LabelResultRow[])) {
      if (!result.detected || labels.size >= 40 || !/^[a-z0-9_]{1,80}$/.test(result.key)) continue;
      const known = exercise?.labels.find(label => label.key === result.key);
      labels.set(result.key, { key: result.key, nameVi: String(known?.name_vi ?? result.key).slice(0, 120), kind: (result.kind ?? known?.kind) === 'error' ? 'error' : 'attribute' });
    }
    const details = rows.slice(0, 100).map(row => repDetail(row, Number(row.rep_interval?.end) || 0, selectedId, labels));
    saveAiLog(crypto.randomUUID(), selectedId, 'VIDEO', rows.length, Date.now() - Math.round(videoDuration * 1000), {
      poseResultId, usable: rows.some(row => row.quality?.usable !== false), labels: [...labels.values()], reps: details.slice(0, 100),
      images: keepImagesRef.current ? () => framesFromFile(file, rows.slice(0, 100)
        .map((row, i) => ({ rep: i + 1, seconds: (Number(row.rep_interval?.start ?? row.rep_interval?.end) + Number(row.rep_interval?.end)) / 2 || 0, wrong: details[i].usable && details[i].errors.length > 0 }))
        .filter(item => item.wrong)) : undefined,
      notes: note,
    });
  }

  async function handleAnalyzeWholeVideo(): Promise<boolean> {
    if (!videoFile || busyWhole) return false;
    endAnalysis();
    const choice = videoChoiceRef.current;
    setBusyWhole(true);
    setNotice('Đang gửi toàn bộ tệp video tới Server AI để phân tích chuỗi khớp V4...', 'busy');
    try {
      const target = POSE_TARGET;
      const start = performance.now();
      const signal = AbortSignal.timeout(190000);
      if (!target[selectedId]) throw new Error('Bài này chưa hỗ trợ phân tích toàn video.');
      setWholeResultId(undefined);
      const result = await analyzeVideo(videoFile, target[selectedId], signal);
      const display = await pose<InferencePayload>('/results/' + result.id + '/video', { signal });
      if (choice !== videoChoiceRef.current) return false;
      setWholeResult(display);
      setWholeResultId(result.id);
      setViewScope('whole');
      const rows: any[] = 'rep_results' in display && Array.isArray(display.rep_results) ? display.rep_results : [];
      setRepLog(rows.map((row, i) => toRepEntry(row, i + 1, Number(row.rep_interval?.end) || 0)));
      setRepCount(rows.length);
      setLogSource('whole');
      setLogOpen(true);
      saveWholeResult(rows, videoFile, result.id);
      setNotice(`Đã phân tích toàn bộ video trong ${((performance.now() - start) / 1000).toFixed(1)}s.`);
      notify.success('Đã chấm xong cả video.', rows.length ? 'Xem từng lượt trong Nhật ký tập.' : 'Không thấy lượt hoàn chỉnh nào nên không có gì để lưu.');
      return true;
    } catch (err: any) {
      if (choice !== videoChoiceRef.current) return false;
      setNotice(
        `Chưa thể phân tích toàn video: ${err?.message || 'Kiểm tra kết nối Server AI.'}`,
        'error',
      );
      return false;
    } finally {
      setBusyWhole(false);
    }
  }


  function handleSaveSnapshot() {
    const v = videoRef.current;
    if (!v || !hasMedia || !v.videoWidth) { notify.error('Chưa có khung hình để lưu.'); return; }
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    if (mirrored) {
      ctx.translate(c.width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(v, 0, 0);
    c.toBlob(blob => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `smartgym_${selectedId}_${Date.now()}.png`;
      a.click();
      notify.success('Đã lưu ảnh khung hình.');
    });
  }

  function handleExportJson() {
    if (!activeResult) return;
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exercise: selectedId,
            source,
            scope: viewScope,
            result: activeResult,
          },
          null,
          2,
        ),
      ],
      { type: 'application/json' },
    );
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `smartgym_${selectedId}_${viewScope}_${Date.now()}.json`;
    a.click();
    notify.success('Đã tải kết quả dạng JSON.');
  }

  /** Sends one AI session to the Progress log. The key makes retries and a second flush of the same session harmless. */
  // What was last written to the training log, so the assistant talks about the same numbers.
  const loggedRef = React.useRef<{ poseExerciseId: string; reps: number; errors: string[] } | null>(null);
  const saveAiLog = React.useCallback((key: string, poseExerciseId: string, aiSource: 'LIVE' | 'VIDEO', reps: number, startedAt: number, extra: { poseResultId?: string; usable: boolean; labels: { key: string; nameVi: string; kind: 'error' | 'attribute' }[]; feedback?: string; notes?: string; onFail?: () => void; reps?: RepDetail[] | null; images?: RepImage[] | (() => Promise<RepImage[]>) }, keepalive = false) => {
    const exercise = exercisesRef.current.find(item => item.id === poseExerciseId);
    const catalogId = catalogIds[poseExerciseId] ?? libraryExercises.find(item => item.slug && item.slug === exercise?.catalogSlug)?.id;
    if (!catalogId || reps < 1) {
      if (reps >= 1 && !keepalive) notify.info('Bài này chưa liên kết thư viện nên chưa lưu được vào nhật ký.');
      return;
    }
    // The log holds only what Pose measured; without its result code there is nothing to save.
    if (!extra.poseResultId) {
      if (!keepalive) notify.info('Chưa có mã kết quả từ hệ thống phân tích nên chưa lưu được vào nhật ký.');
      return;
    }
    const seconds = Math.round((Date.now() - startedAt) / 1000);
    const feedback = extra.feedback?.trim().slice(0, 500);
    const body = {
      performedAt: new Date(startedAt).toISOString(),
      ...(seconds >= 1 && seconds <= 14400 ? { durationSeconds: seconds } : {}),
      notes: extra.notes ?? 'Tập với AI',
      sets: [{ exerciseId: catalogId, ordinal: 1, repetitions: Math.min(reps, 500) }],
      aiSummary: {
        ...(extra.poseResultId ? { poseResultId: extra.poseResultId } : {}),
        source: aiSource, poseExerciseId, repCount: Math.min(reps, 500),
        formStatus: !exercise?.label_count ? 'UNSUPPORTED' : extra.usable ? 'ASSESSED' : 'INSUFFICIENT_EVIDENCE',
        ...(exercise?.version && /^[A-Za-z0-9._-]{1,120}$/.test(exercise.version) ? { modelVersion: exercise.version } : {}),
        ...(seconds >= 1 && seconds <= 14400 ? { activeSeconds: seconds } : {}),
        ...(feedback ? { feedbackVi: feedback } : {}),
        labels: extra.labels.slice(0, 40),
        ...(extra.reps?.length ? { reps: extra.reps.slice(0, 100) } : {}),
      },
    };
    loggedRef.current = { poseExerciseId, reps: body.aiSummary.repCount,
      errors: extra.labels.filter(label => label.kind === 'error').map(label => label.nameVi) };
    if (onResult) { onResult({ reps: body.aiSummary.repCount, aiSummary: body.aiSummary }); return; }
    // Opened from a workout session: the result goes into that session's log, not into a log of its own.
    const handoff = (() => { try { const k = new URLSearchParams(window.location.search).get('handoff'); return k && /^[A-Za-z0-9:_-]{1,160}$/.test(k) ? k : null; } catch { return null; } })();
    if (handoff) {
      try {
        const storeKey = 'smartgym:aihandoff:' + handoff;
        const list = (JSON.parse(localStorage.getItem(storeKey) ?? '[]') as { key: string }[]).filter(item => item.key !== key);
        list.push({ key, catalogId, startedAt, reps: body.aiSummary.repCount, aiSummary: body.aiSummary, savedAt: Date.now(), applied: false } as never);
        localStorage.setItem(storeKey, JSON.stringify(list));
        if (!keepalive) notify.success('Đã ghi kết quả vào buổi tập.', 'Quay lại tab buổi tập để lưu cùng các bài khác.');
      } catch { if (!keepalive) notify.error('Chưa chuyển được kết quả sang buổi tập. Hãy thử lại.'); }
      return;
    }
    void fetch('/api/v1/progress/logs', {
      method: 'POST', keepalive, cache: 'no-store', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-SmartGym-CSRF': '1', 'Idempotency-Key': key },
      body: JSON.stringify(body),
    }).then(async response => {
      if (response.ok && extra.images) {
        const saved = await response.clone().json().catch(() => null);
        if (saved?.id) void (async () => {
          const images = typeof extra.images === 'function' ? await extra.images() : extra.images ?? [];
          if (!images.length) return;
          const failed = await uploadRepImages(saved.id, images);
          if (!keepalive) {
            if (failed) notify.info(`Chưa lưu được ${failed} ảnh lượt sai.`);
            else notify.success(`Đã lưu ảnh ${images.length} lượt sai.`, 'Bạn có thể xóa ở trang kết quả.');
          }
        })();
      }
      if (keepalive) return;
      if (response.status === 401) { notify.info('Đăng nhập để lưu buổi tập AI vào nhật ký.'); return; }
      if (response.status === 409 && (await response.clone().json().catch(() => null))?.code === 'POSE_ALREADY_LOGGED') {
        notify.info('Kết quả này đã được ghi nhật ký. Nếu đã xóa, hãy khôi phục bản ghi cũ.');
        return;
      }
      if (!response.ok) throw new Error('save failed');
      const log = await response.json().catch(() => null);
      notify.success('Đã lưu kết quả vào Kết quả tập.', log?.id ? 'Bạn có thể xem lại ở mục Tiến độ.' : undefined);
    }).catch(() => { extra.onFail?.(); if (!keepalive) notify.error('Pose đã xử lý xong nhưng chưa ghi được nhật ký. Vui lòng kiểm tra kết nối.'); });
  }, [catalogIds, libraryExercises, onResult, notify]);

  const targetToastRef = React.useRef(false);
  React.useEffect(() => {
    if (target && repCount >= target && !targetToastRef.current) {
      endAnalysis();
      if (!targetToastRef.current) { targetToastRef.current = true; notify.success(`Đạt mục tiêu ${target} lần.`, 'Kết quả đang được lưu.'); }
    } else if (repCount === 0) targetToastRef.current = false;
  }, [repCount, target, endAnalysis]);

  const wasRunningRef = React.useRef(false);
  React.useEffect(() => {
    if (connection === 'retrying' && runningRef.current && wasRunningRef.current !== true) {
      wasRunningRef.current = true;
      notify.error('Mất kết nối Server AI.', 'Đang tự kết nối lại, phân tích tạm dừng.');
    }
    if (connection === 'ready') wasRunningRef.current = false;
  }, [connection]);

  React.useEffect(() => {
    aiFlushRef.current = (keepalive = false) => {
      const session = aiSessionRef.current ?? { key: crypto.randomUUID(), startedAt: Date.now(), images: [] };
      aiSessionRef.current = null;
      const link = socketRef.current;
      if (!link?.hasSession()) return;
      const generation = generationRef.current;
      aiBaselineRef.current = 0;
      const file = videoFileRef.current;
      const { exerciseId, source: mediaSource } = poseConfigurationRef.current;
      const fromFile = mediaSource === 'video';
      finishingRef.current++;
      setFinishing(true);
      if (!keepalive) notify.info('Đang xử lý các khung hình còn lại. Vui lòng giữ trang mở.');
      void link.endSession(true).then(async id => {
          if (!id) { notify.error('Phiên phân tích chưa được lưu. Kiểm tra kết nối và dữ liệu hình ảnh.'); return; }
          try {
            const summary = await pose<{ repCount: number | null }>('/results/' + id);
            if (!summary.repCount) { notify.info('Chưa ghi nhận được lượt tập hoàn chỉnh.'); return; }
            const display = await pose<{ rep_results?: any[] }>('/results/' + id + '/video');
            const rows = Array.isArray(display.rep_results) ? display.rep_results : [];
            if (!rows.length || summary.repCount !== rows.length) {
              notify.info('Chưa đủ dữ liệu để lưu chính xác số lượt. Hãy kiểm tra lại kết quả Pose.');
              return;
            }
            if (generation === generationRef.current && !runningRef.current) {
              setLiveResultId(id);
              setLogSource('live');
              setRepLog(rows.map((row, i) => toRepEntry(row, i + 1, Number(row.rep_interval?.end) || 0)));
              setRepCount(rows.length);
              setMeasuredRepCount(rows.length);
              setPoseStatusText('ĐÃ PHÂN TÍCH');
            }
            const exercise = exercisesRef.current.find(item => item.id === exerciseId);
            const labels = new Map<string, SavedLabel>();
            for (const result of rows.flatMap(row => (row.label_results ?? []) as LabelResultRow[])) {
              if (!result.detected || labels.size >= 40 || !/^[a-z0-9_]{1,80}$/.test(result.key)) continue;
              const known = exercise?.labels.find(label => label.key === result.key);
              labels.set(result.key, { key: result.key, nameVi: String(known?.name_vi ?? result.key).slice(0, 120), kind: (result.kind ?? known?.kind) === 'error' ? 'error' : 'attribute' });
            }
            const details = rows.map(row => repDetailOf(row, Number(row.rep_interval?.end) || 0, exercise, labels));
            saveAiLog(session.key, exerciseId, 'LIVE', rows.length, session.startedAt, { poseResultId: id, notes: fromFile ? 'Tập theo video' : undefined,
              usable: rows.some(row => row.quality?.usable !== false), labels: [...labels.values()], reps: details.slice(0, 100),
              images: !keepImagesRef.current ? undefined : fromFile && file
                ? () => framesFromFile(file, details.map((item, i) => ({ rep: i + 1, wrong: item.usable && item.errors.length > 0,
                    seconds: Math.max(((details[i - 1]?.atSeconds ?? item.atSeconds - 3) + item.atSeconds) / 2, item.atSeconds - 1.5) })).filter(item => item.wrong))
                : session.images }, false);
          } catch { notify.error('Pose đã lưu kết quả nhưng chưa đọc được để ghi nhật ký.'); }
        }).finally(() => {
          finishingRef.current--;
          if (!finishingRef.current) setFinishing(false);
        });
    };
  });

  React.useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => {
      if (finishingRef.current || socketRef.current?.hasSession()) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    window.addEventListener('beforeunload', warn);
    const flush = () => aiFlushRef.current(true);
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('beforeunload', warn); window.removeEventListener('pagehide', flush); aiFlushRef.current(true); };
  }, []);

  // Tóm tắt kết quả quan sát
  React.useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 2000);
    return () => clearTimeout(timer);
  }, [flash]);

  // The log opens by itself only when the black margin beside the video can hold it.
  React.useEffect(() => {
    const container = studioContainerRef.current;
    if (!container || !hasMedia) return;
    const measure = () => {
      const video = videoRef.current;
      if (!video?.videoWidth) return;
      const shownWidth = Math.min(container.clientWidth, container.clientHeight * (video.videoWidth / video.videoHeight));
      // The column takes the black margin, so it opens by itself only when the video keeps its size.
      setWide(container.clientWidth >= 1024);
      setSideRoom(container.clientWidth - shownWidth >= 360);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return () => observer.disconnect();
  }, [hasMedia, resolutionText]);

  const lookup = React.useMemo(() => {
    const map = new Map<string, LabelResultRow>();
    for (const row of activeResult?.label_results ?? []) {
      map.set(row.key, row);
    }
    return map;
  }, [activeResult]);

  const toRepEntry = (row: any, n: number, time: number): RepLogEntry => ({
    n, time, usable: row?.quality?.usable !== false,
    errors: ((row?.label_results ?? []) as LabelResultRow[]).flatMap(result => {
      const label = activeExercise.labels.find(item => item.key === result.key);
      if (!result.detected || (result.kind || label?.kind) !== 'error') return [];
      return [{ name: label?.name_vi ?? result.key, fix: FORM_FIX[`${activeExercise.id}:${result.key}`] ?? DEFAULT_FIX }];
    }),
  });
  addRepsRef.current = (rows, timeOf) => {
    const last = toRepEntry(rows[rows.length - 1], 0, timeOf(rows[rows.length - 1]));
    const added = rows.map(row => toRepEntry(row, 0, timeOf(row)));
    // Replays start a fresh session. Consecutive reps can be less than one second apart.
    // Live rows never mix with the rows of a whole-video run: the two read the video differently.
    const fresh = logSourceRef.current === 'whole';
    logSourceRef.current = 'live';
    setLogSource('live');
    setRepLog(previous => [...(fresh ? [] : previous), ...added]
      .sort((a, b) => a.time - b.time).map((entry, i) => ({ ...entry, n: i + 1 })));
    setFlash(last);
  };

  const detected = activeExercise.labels.filter(l => lookup.get(l.key)?.detected);
  const detectedErrors = detected.filter(l => (lookup.get(l.key)?.kind || l.kind) === 'error');
  const detectedAttributes = detected.length - detectedErrors.length;
  hasErrorRef.current = detectedErrors.length > 0;

  const workoutState = React.useMemo(() => {
    if (!running) {
      return {
        label: roundtripMs === '—' ? 'Sẵn sàng' : 'Đã tạm dừng',
        dot: 'bg-muted-foreground',
        badge: 'border border-border/80 bg-muted/80 text-foreground',
      };
    }
    if (detectedErrors.length > 0) {
      return {
        label: `Cần chỉnh form (${detectedErrors.length})`,
        dot: 'bg-white',
        badge: 'bg-rose-500 text-white animate-pulse shadow-[0_0_12px_rgba(244,63,94,0.5)]',
      };
    }
    if (poseStatusText === 'CHƯA THẤY KHỚP ĐỦ RÕ') {
      return {
        label: 'Chưa thấy đủ khớp',
        dot: 'bg-amber-400',
        badge: 'bg-amber-500/20 text-amber-500 border border-amber-500/30',
      };
    }
    if (poseStatusText === 'ĐANG TRONG LƯỢT') {
      return {
        label: 'Đang đếm nhịp',
        dot: 'bg-black',
        badge: 'bg-primary text-primary-foreground font-bold shadow-[0_0_12px_rgba(230,45,45,0.4)]',
      };
    }
    return {
      label: 'Đang tập',
      dot: 'bg-white',
      badge: 'bg-emerald-500 text-white font-bold shadow-[0_0_12px_rgba(16,185,129,0.4)]',
    };
  }, [detectedErrors.length, poseStatusText, roundtripMs, running]);

  const glass =
    'border border-border bg-card text-foreground shadow-md dark:border-white/[0.1] dark:bg-[#141413]';

  // Side-by-side layout: video on the left, everything about the session in a column on the right.
  const split = hasMedia && wide && !isFullscreen && (logOpen ?? (sideRoom && !(source === 'camera' && running)));
  // The controls at the bottom change height (counter, scrubber, buttons); panels above them follow it.
  React.useEffect(() => {
    const stack = bottomStackRef.current, root = studioContainerRef.current;
    if (!stack || !root) return;
    let frame = 0;
    const update = () => {
      const controls = Math.max(0, stack.offsetHeight - 56);
      root.style.setProperty('--pose-bottom', `${controls}px`);
      // On a phone an open sheet sits over the bottom of the video, so the picture moves up under the top bar instead of staying centred.
      const sheet = root.querySelector<HTMLElement>('[data-pose-sheet]');
      const phone = window.matchMedia('(max-width: 639px)').matches;
      root.style.setProperty('--pose-top', sheet && phone ? `${topStackRef.current?.offsetHeight ?? 0}px` : '0px');
      root.style.setProperty('--pose-pos', sheet && phone ? 'top' : 'center');
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(update); };
    update();
    const resize = new ResizeObserver(schedule);
    resize.observe(stack);
    const mutation = new MutationObserver(schedule);
    mutation.observe(root, { childList: true, subtree: true });
    window.addEventListener('resize', schedule);
    return () => { cancelAnimationFrame(frame); resize.disconnect(); mutation.disconnect(); window.removeEventListener('resize', schedule); };
  }, [hasMedia, split]);
  const logProps = {
    entries: repLog,
    emptyText: source === 'video' ? 'Chưa có lượt nào. Bấm "Phân tích" hoặc "Chấm cả video".' : 'Chưa có lượt nào. Bấm "Phân tích" rồi bắt đầu tập.',
    sourceLabel: source !== 'video' ? 'Camera trực tiếp' : logSource === 'whole' ? 'Chấm cả video' : 'Phân tích',
    onOpenChange: setLogOpen,
    onSeek: source === 'video' ? (seconds: number) => { if (videoRef.current) videoRef.current.currentTime = Math.max(0, seconds - 1); } : undefined,
  };
  const topBar = (
        <div className="relative z-30 flex flex-wrap items-start justify-between gap-2">
          {/* ===== BỘ CHỌN BÀI TẬP DẠNG DROPDOWN TỰ ĐỘNG MỞ RỘNG (SCALABLE PICKER) ===== */}
          <div ref={pickerRef} className={cn('pointer-events-auto relative', split && 'order-1 min-w-0 basis-[calc(100%-3rem)]')}>
            <button
              type="button"
              disabled={busyWhole || exerciseLocked}
              title={exerciseLocked ? 'Bài tập theo buổi tập đang mở' : undefined}
              onClick={() => setExercisePickerOpen(v => !v)}
              aria-haspopup="listbox"
              aria-expanded={exercisePickerOpen}
              className={cn(
                'group flex h-10 cursor-pointer items-center gap-2.5 rounded-[4px] px-3.5 text-xs font-semibold transition-all hover:bg-card active:scale-[0.98]',
                glass,
                split && 'w-full min-w-0',
                !hasMedia && 'hidden',
                exercisePickerOpen && 'border-primary ring-2 ring-primary/20 bg-card',
              )}
            >
              <div className="flex h-5 w-5 items-center justify-center rounded-[4px] bg-primary text-primary-foreground">
                <Dumbbell size={12} />
              </div>
              <span className="truncate font-bold tracking-tight text-foreground">{activeExercise.name}</span>
              <ChevronDown
                size={13}
                className={cn('shrink-0 text-foreground/50 transition-transform duration-200', split && 'ml-auto', exercisePickerOpen && 'rotate-180 text-foreground')}
              />
            </button>

            {/* Menu Popover chọn & tìm kiếm bài tập */}
            {exercisePickerOpen && (
              <div style={hasMedia ? undefined : idlePickerStyle()} className={cn(hasMedia ? 'absolute left-0 top-full mt-2 w-72 sm:w-80' : 'fixed', split && '!w-[calc(var(--pose-column)-24px)]', 'z-50 overflow-hidden rounded-[10px] border border-border bg-card/98 p-2 shadow-2xl backdrop-blur-2xl dark:border-white/[0.12] dark:bg-[#141413]/98 animate-in fade-in zoom-in-95 duration-150')}>
                {/* Ô tìm kiếm */}
                <div className="relative mb-2">
                  <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-foreground/45" />
                  <input
                    type="text"
                    value={exerciseQuery}
                    onChange={e => setExerciseQuery(e.target.value)}
                    placeholder="Tìm bài tập (squat, chống đẩy...)"
                    spellCheck={false}
                    autoComplete="off"
                    autoFocus
                    className="w-full rounded-[4px] border border-border bg-background/70 py-1.5 pl-8 pr-3 text-xs text-foreground placeholder:text-foreground/40 focus:border-primary focus:outline-none"
                  />
                  {exerciseQuery && (
                    <button
                      type="button"
                      onClick={() => setExerciseQuery('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-foreground/40 hover:text-foreground"
                    >
                      <X size={12} />
                    </button>
                  )}
                </div>

                {/* Danh sách bài tập */}
                <div className="max-h-64 space-y-1 overflow-y-auto pr-1 text-xs [scrollbar-width:thin]">
                  {filteredExercises.length === 0 ? (
                    <div className="p-4 text-center text-xs text-foreground/50">
                      Không tìm thấy bài tập phù hợp
                    </div>
                  ) : (
                    filteredExercises.map(item => {
                      const active = item.id === selectedId;
                      const canSelect = item.isPoseSupported && item.enabled;

                      return (
                        <div
                          key={item.id}
                          role={canSelect ? 'button' : undefined}
                          tabIndex={canSelect ? 0 : -1}
                          onClick={() => {
                            if (!canSelect) return;
                            selectExercise(item.id);
                            setExercisePickerOpen(false);
                            setExerciseQuery('');
                          }}
                          className={cn(
                            'group flex w-full items-center justify-between rounded-[4px] px-3 py-2 text-left transition-all',
                            canSelect
                              ? 'cursor-pointer'
                              : 'cursor-not-allowed opacity-45 select-none bg-foreground/[0.03]',
                            active && canSelect
                              ? 'bg-primary text-primary-foreground font-semibold shadow-xs'
                              : canSelect
                                ? 'hover:bg-foreground/10 text-foreground'
                                : 'text-muted-foreground',
                          )}
                        >
                          <div className="flex flex-col min-w-0 pr-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="truncate font-medium">{item.name}</span>
                              {!item.isPoseSupported && (
                                <span className="shrink-0 rounded-[4px] bg-foreground/10 px-1.5 py-0.5 text-[12px] font-semibold text-muted-foreground">
                                  Chưa hỗ trợ
                                </span>
                              )}
                              {item.isPoseSupported && !item.enabled && (
                                <span className="shrink-0 rounded-[4px] bg-rose-500/15 border border-rose-500/25 px-1.5 py-0.5 text-[12px] font-bold text-rose-500">
                                  Tạm tắt
                                </span>
                              )}
                            </div>
                            <span
                              className={cn(
                                'text-[12px] mt-0.5',
                                active && canSelect
                                  ? 'text-black/75'
                                  : 'text-foreground/50',
                              )}
                            >
                              {canSelect && item.shortcutIndex
                                ? `Phím tắt ${item.shortcutIndex}`
                                : item.isPoseSupported && !item.enabled
                                  ? 'Tạm dừng phân tích ở Phòng tập AI'
                                  : 'Bài tập trong Thư viện (Chưa có phân tích tư thế)'}
                            </span>
                          </div>
                          {active && canSelect && (
                            <Check size={14} className="shrink-0 text-black" />
                          )}
                          {!canSelect && (
                            <span className="shrink-0 text-[12px] tabular-nums text-muted-foreground/60">
                              ✕ Khóa
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Footer liên kết Thư viện thêm bài tập */}
                <div className="mt-2 border-t border-foreground/10 pt-2">
                  <Link
                    href="/bai-tap"
                    className="flex items-center justify-between rounded-xl px-2.5 py-1.5 text-[12px] font-medium text-foreground/70 transition-colors hover:bg-foreground/10 hover:text-foreground"
                  >
                    <span>Khám phá thêm bài tập trong Thư viện</span>
                    <span className="text-primary font-bold">→</span>
                  </Link>
                </div>
              </div>
            )}
          </div>

          <div className={cn('pointer-events-auto flex flex-wrap items-center justify-end gap-1.5 sm:gap-2', split && 'contents')}>
            <div className={cn('flex h-12 items-center gap-1 rounded-[4px] p-1 sm:h-10', split && 'pointer-events-auto order-3 flex-1 [&>button]:flex-1 [&>button]:justify-center', glass, (!hasMedia || running || busyWhole) && 'hidden')}>
              <button
                type="button"
                onClick={() => void handleOpenCamera()}
                aria-label="Dùng camera"
                aria-pressed={source === 'camera'}
                className={cn(
                  'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[4px] px-3.5 text-xs font-semibold transition-all sm:h-8 sm:px-3',
                  source === 'camera'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Camera size={13} />
                <span className="hidden sm:inline">Camera</span>
              </button>
              <button
                type="button"
                onClick={() => void handleVideoMode()}
                aria-label="Dùng video"
                aria-pressed={source === 'video'}
                className={cn(
                  'inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[4px] px-3.5 text-xs font-semibold transition-all sm:h-8 sm:px-3',
                  source === 'video'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <FileVideo size={13} />
                <span className="hidden sm:inline">Video</span>
              </button>
            </div>

            {isAdmin && (
            <button
              type="button"
              onClick={() => setPanelOpen(v => !v)}
              aria-label="Bật tắt bảng kết quả"
              aria-pressed={panelOpen}
              title="Chi tiết"
              className={cn(
                'inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 px-3 text-xs font-semibold transition-all',
                glass,
                split && 'order-4 size-10 px-0',
                panelOpen && 'border-primary/60 bg-primary/15 text-primary-ink',
                !hasMedia && 'hidden',
              )}
            >
              <PanelRight size={15} />
              <span className={split ? 'sr-only' : 'max-md:sr-only'}>Chi tiết</span>
            </button>
            )}

            <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
              {isAdmin && (
              <DialogTrigger asChild>
                <button type="button" aria-label="Trạng thái kết nối AI"
                  title={`${busyWhole ? 'Đang phân tích video' : running ? 'Đang phân tích' : activeResult ? 'Đã dừng phân tích' : 'Xem trước'} · ${connection === 'ready' ? runtime ?? 'Đã kết nối' : connection === 'login' ? 'Cần đăng nhập' : connection === 'retrying' ? 'Mất kết nối' : 'Đang kết nối'}`}
                  className={cn('relative inline-flex size-10 cursor-pointer items-center justify-center', split && 'order-5', glass, !hasMedia && 'hidden')}>
                  <Activity size={15} aria-hidden="true" className={connected ? 'text-emerald-500' : 'text-amber-500'} />
                  <span aria-hidden="true" className={cn('absolute right-1.5 top-1.5 size-2 rounded-full', running || busyWhole ? 'bg-emerald-500' : 'bg-amber-500')} />
                  <span role="status" className="sr-only">
                    {connection === 'ready' ? runtime ?? 'Đã kết nối'
                      : connection === 'login' ? 'Cần đăng nhập'
                        : connection === 'retrying' ? 'Mất kết nối' : 'Đang kết nối'}
                  </span>
                </button>
              </DialogTrigger>
              )}
              <DialogContent portalContainer={isFullscreen ? studioContainerRef.current : undefined}>
                <DialogTitle>Kết nối Phòng tập AI</DialogTitle>
                <DialogDescription>
                  {connection === 'ready'
                    ? runtime === 'CPU'
                      ? 'Đã kết nối. Phân tích đang chạy trên CPU của máy chủ.'
                      : runtime ? `Đã kết nối. Máy chủ đang dùng ${runtime}.`
                        : 'Đã kết nối. Máy chủ chưa báo thiết bị xử lý.'
                    : connection === 'login'
                      ? 'Hãy đăng nhập để sử dụng phân tích động tác.'
                      : connection === 'retrying'
                        ? 'Chưa kết nối được máy chủ AI. Sẽ tự thử lại sau 3 giây.'
                        : 'Đang kết nối tới máy chủ AI.'}
                </DialogDescription>
                {(connection === 'checking' || connection === 'retrying') && (
                  <div role="status" className="space-y-1 text-sm">
                    <p>{connection === 'checking' ? connectionProgress : connectionFailure}</p>
                    <p className="text-muted-foreground">Lần kiểm tra {connectionAttempt}</p>
                    {connection === 'checking' && connectionFailure && (
                      <p className="text-muted-foreground">Lần trước: {connectionFailure}</p>
                    )}
                  </div>
                )}
                <dl className="space-y-1 text-sm">
                  <dt className="font-medium">Thiết bị xử lý trên máy chủ</dt>
                  <dd className="text-muted-foreground">{runtime ?? 'Chờ Pose Engine xác nhận'}</dd>
                  <dt className="font-medium">Địa chỉ kết nối</dt>
                  <dd className="break-all text-muted-foreground">{webOrigin}/api/pose-studio</dd>
                </dl>
                {connection === 'login'
                  ? <Button asChild><Link href="/dang-nhap">Đăng nhập</Link></Button>
                  : (connection === 'retrying' || connection === 'checking') && (
                    <Button type="button" disabled={connection === 'checking'} onClick={() => void connectServer(true)}>
                      {connection === 'checking' ? 'Đang kiểm tra…' : 'Thử lại'}
                    </Button>
                  )}
              </DialogContent>
            </Dialog>

            <button type="button" onClick={handleCloseSource} aria-label="Đóng nguồn hình" title="Đóng video"
              className={cn('inline-flex h-10 cursor-pointer items-center gap-1.5 px-3 text-xs font-semibold hover:bg-rose-600 hover:text-white', glass, split && 'order-2 size-10 justify-center px-0', !hasMedia && 'hidden')}>
              <X size={14} aria-hidden="true" />
              <span className={split ? 'sr-only' : 'max-sm:sr-only'}>Thoát</span>
            </button>
          </div>
        </div>
  );
  const repCounter = (
          <div className={cn('flex items-center gap-3 px-4 py-2', glass, split && '!border-x-0 !bg-transparent px-1 !shadow-none')}>
            <p className="font-display text-6xl font-bold leading-none tabular-nums text-foreground sm:text-8xl" aria-live="polite"><span key={repCount} className={cn('inline-block', repCount > 0 && 'pose-count-pop')}>{repCount}</span></p>
            <div className={split ? 'flex flex-1 items-center justify-between gap-2' : 'space-y-1'}>
              <p className="font-display text-lg font-bold uppercase leading-none text-muted-foreground">Số lần lặp</p>
              <span className={cn('inline-block rounded px-2 py-0.5 text-xs font-medium', workoutState.badge)}>{workoutState.label}</span>
            </div>
          </div>
  );

  return (
    <div
      ref={studioContainerRef}
      style={{ '--pose-column': `${columnWidth}px` } as React.CSSProperties}
      className={cn(
        'overflow-hidden bg-background text-foreground',
        isFullscreen ? 'fixed inset-0 z-50' : 'relative h-full w-full flex-1',
        hasMedia && 'dark',
      )}
    >
      {/* ===== NỀN: VIDEO TOÀN MÀN HÌNH + KHUNG XƯƠNG PHÂN TÍCH TRỰC TIẾP ===== */}
      <div className={cn('absolute inset-0 max-sm:top-[var(--pose-top,0px)]', hasMedia && 'bg-black', split && 'right-[var(--pose-column)]')}>
      {finishing && <p role="status" className="absolute top-16 left-1/2 z-30 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 rounded bg-black/85 px-3 py-2 text-center text-sm text-white max-sm:top-[13.75rem]">Đang xử lý các khung hình còn lại. Hãy giữ trang mở.</p>}
      <video
        ref={videoRef}
        muted={videoMuted}
        playsInline
        preload="auto"
        onLoadedMetadata={({ currentTarget: video }) => {
          const time = resumeTimeRef.current;
          if (time === null) return;
          resumeTimeRef.current = null;
          const duration = Number.isFinite(video.duration) ? video.duration : time;
          if (time > 0) video.currentTime = Math.min(time, duration);
        }}
        onLoadedData={e => {
          const v = e.currentTarget;
          if (v.videoWidth) {
            hasMediaRef.current = true;
            setHasMedia(true);
            setResolutionText(`${v.videoWidth} × ${v.videoHeight}`);
            setPoseStatusText('SẴN SÀNG PHÂN TÍCH');
            setVideoDuration(v.duration || 0);
          }
        }}
        onTimeUpdate={({ currentTarget: video }) => {
          setVideoCurrentTime(video.currentTime);
          if (videoDraftRef.current && resumeTimeRef.current === null && video.readyState > 0) {
            videoDraftRef.current.time = video.currentTime;
          }
        }}
        onSeeked={({ currentTarget: video }) => checkpointVideo(video)}
        onDurationChange={e => setVideoDuration(e.currentTarget.duration)}
        onVolumeChange={e => setVideoMuted(e.currentTarget.muted)}
        onPlay={event => {
          if (event.currentTarget.paused) return;
          setVideoPaused(false);
          if (!runningRef.current) pointsRef.current = [];
        }}
        onSeeking={({ currentTarget: video }) => {
          pointsRef.current = [];
          video.playbackRate = 1;
          const sent = lastSentMediaRef.current;
          const time = video.currentTime;
          if (!socketRef.current?.hasSession() || video.srcObject || sent < 0 || Math.abs(time - sent) < 0.12) return;
          void socketRef.current?.endSession(false);
          aiSessionRef.current = null;
          sendConfigure(poseConfigurationRef.current.exerciseId, 'video', true);
          notify.info('Đã tua video. Phân tích lại từ vị trí mới, không cộng dồn đoạn trước.');
        }}
        onPause={event => {
          if (!event.currentTarget.paused) return;
          checkpointVideo(event.currentTarget);
          setVideoPaused(true);
          if (!event.currentTarget.srcObject && runningRef.current) pauseAnalysis();
        }}
        onEnded={() => {
          endAnalysis();
          setPoseStatusText('HẾT VIDEO');
        }}
        className={cn('absolute inset-0 h-full w-full object-contain max-sm:[object-position:center_var(--pose-pos,center)]', mirrored && 'scale-x-[-1]')}
      />
      <canvas
        ref={overlayRef}
        aria-hidden="true"
        className={cn(
          'pointer-events-none absolute inset-0 h-full w-full',
          mirrored && 'scale-x-[-1]',
        )}
      />

      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        className="hidden"
        onChange={e => {
          handleSelectVideoFile(e.currentTarget.files?.[0]);
          e.currentTarget.value = '';
        }}
      />

      {/* ===== MÀN HÌNH CHỜ: khung ngắm cố định tỷ lệ, thanh điều khiển cùng chiều rộng ===== */}
      {!hasMedia && (
        <div className="absolute inset-0 z-10 flex items-center justify-center [container-type:size]">
          <div className="flex w-[min(100cqw_-_2rem,(100cqh_-_13rem)_*_0.75)] flex-col gap-3 sm:w-[min(100cqw_-_1.5rem,var(--content-max))]">
            <div className="relative aspect-[3/4] overflow-hidden rounded-lg border border-border bg-card text-foreground sm:aspect-auto sm:h-[calc(100cqh_-_9rem)]">
              <div className="absolute inset-x-0 top-0 z-10 px-6 pt-6 pr-36 sm:px-8 sm:pt-8 sm:pr-40">
                <h1 className="font-display text-2xl leading-tight font-bold text-foreground uppercase sm:text-4xl">Chuẩn bị tập với AI</h1>
              </div>
              {['left-3 top-3 border-l-4 border-t-4 rounded-tl-lg', 'right-3 top-3 border-r-4 border-t-4 rounded-tr-lg', 'left-3 bottom-3 border-l-4 border-b-4 rounded-bl-lg', 'right-3 bottom-3 border-r-4 border-b-4 rounded-br-lg'].map(c => (
                <span key={c} aria-hidden="true" className={cn('absolute size-7 border-foreground/25 sm:size-10', c)} />
              ))}
              <svg viewBox="0 0 120 260" className="absolute left-1/2 top-[46%] h-[72%] -translate-x-1/2 -translate-y-1/2 sm:top-1/2 sm:h-[74%] text-foreground/30" fill="currentColor" fillOpacity="0.08" stroke="currentColor" strokeWidth="1.6" strokeDasharray="5 5" strokeLinecap="round" strokeLinejoin="round"><ellipse cx="60" cy="24" rx="13" ry="16" /><path d="M54 41 C54 46 52 48 46 49 C36 51 31 55 30 63 C29 79 27 97 25 115 C24 125 22 135 21 145 C20 151 24 153 26 148 C29 137 32 123 34 111 C36 99 38 87 39 77 C40 91 40 105 41 117 C41 127 40 135 41 143 C41 169 43 195 45 221 C45 233 44 243 43 249 C42 255 50 256 54 251 C55 237 56 209 57 185 C58 175 59 165 60 159 C61 165 62 175 63 185 C64 209 65 237 66 251 C70 256 78 255 77 249 C76 243 75 233 75 221 C77 195 79 169 79 143 C80 135 79 127 79 117 C80 105 80 91 81 77 C82 87 84 99 86 111 C88 123 91 137 94 148 C96 153 100 151 99 145 C98 135 96 125 95 115 C93 97 91 79 90 63 C89 55 84 51 74 49 C68 48 66 46 66 41 Z" /></svg>
              <button type="button" onClick={() => setSettingsOpen(true)}
                title={connection === 'ready' ? 'Máy chủ AI' + (runtime ? ': ' + runtime : '') : undefined}
                className="absolute right-6 top-6 z-10 inline-flex h-8 cursor-pointer items-center gap-2 rounded-full border border-border bg-card/90 px-3 text-xs font-semibold text-foreground hover:bg-card sm:right-8 sm:top-8">
                <span aria-hidden="true" className={cn('size-2 rounded-full', connection === 'ready' ? 'bg-emerald-500' : connection === 'checking' ? 'bg-amber-500 animate-pulse' : 'bg-rose-500')} />
                {connection === 'ready' ? 'AI sẵn sàng' : connection === 'login' ? 'Cần đăng nhập' : connection === 'retrying' ? 'Mất kết nối AI' : 'Đang kết nối AI'}
              </button>
              <p className="absolute inset-x-0 bottom-6 px-6 text-center text-xs font-medium text-muted-foreground sm:bottom-8 sm:text-sm">{source === 'camera' ? 'Căn camera để thấy cả người từ đầu đến chân' : 'Chọn video thấy rõ toàn bộ động tác'}</p>
            </div>

            <div className="rounded-xl border border-border bg-card p-3 sm:p-4">
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <button ref={idlePickerRef} type="button" disabled={busyWhole || exerciseLocked} aria-haspopup="listbox" aria-expanded={exercisePickerOpen}
                  onMouseDown={e => e.stopPropagation()} onClick={() => setExercisePickerOpen(v => !v)}
                  className="group flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg border border-border px-3 text-left transition-colors hover:border-foreground/30 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring">
                  <span className="grid size-9 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground"><Dumbbell size={18} aria-hidden="true" /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-semibold text-foreground">{activeExercise.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">{activeExercise.subtitle ? activeExercise.subtitle + ', ' : ''}bấm để đổi bài</span>
                  </span>
                  <ChevronDown size={18} aria-hidden="true" className={cn('shrink-0 text-muted-foreground transition-transform', exercisePickerOpen && 'rotate-180')} />
                </button>

                <div className="flex flex-wrap items-stretch gap-2">
                  <div role="radiogroup" aria-label="Nguồn hình" className="flex h-12 shrink-0 items-center gap-1 rounded-lg bg-muted p-1">
                    {(['camera', 'video'] as const).map(kind => (
                      <button key={kind} type="button" role="radio" aria-checked={source === kind} disabled={mediaBusy || busyWhole}
                        onClick={() => { if (kind === 'camera') { if (source !== 'camera') setSource('camera'); } else void handleVideoMode(); }}
                        className={cn('inline-flex h-full cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm font-semibold transition-colors sm:px-3',
                          source === kind ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:text-foreground')}>
                        {kind === 'camera' ? <Camera size={16} aria-hidden="true" /> : <Upload size={16} aria-hidden="true" />}
                        {kind === 'camera' ? 'Camera' : 'Tải video'}
                      </button>
                    ))}
                  </div>
                  <button type="button" disabled={mediaBusy}
                    onClick={() => source === 'camera' ? void handleOpenCamera() : fileInputRef.current?.click()}
                    className="inline-flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-md bg-primary px-4 text-base sm:px-6 font-bold text-primary-foreground transition-colors hover:bg-primary/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-40 lg:flex-none">
                    {source === 'camera' ? <Camera size={20} aria-hidden="true" /> : <Upload size={20} aria-hidden="true" />}
                    {mediaBusy ? 'Đang mở...' : source === 'camera' ? 'Mở camera' : 'Chọn video'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {!split && <div ref={topStackRef} className="pointer-events-none absolute inset-x-0 top-0 flex flex-col gap-2 p-3 sm:p-5">{topBar}</div>}

      {/* ===== BẢNG KẾT QUẢ NỔI (BÊN PHẢI) ===== */}
      {panelOpen && hasMedia && (
        <aside
          data-pose-sheet
          aria-label="Kết quả quan sát"
          className={cn(
            split && '!right-[calc(var(--pose-column)+16px)]',
            // Phone: a sheet above the controls. Wider screens: floats at the top right.
            'absolute inset-x-3 bottom-[calc(var(--pose-bottom,11rem)_+_0.5rem)] z-10 flex max-h-[30%] flex-col overflow-hidden rounded-[10px] sm:inset-x-auto sm:right-5 sm:bottom-auto sm:top-[76px] sm:max-h-[calc(100%-15rem)] sm:w-[min(300px,calc(100%-1.5rem))]',
            glass,
          )}
        >
          <div className="flex items-center justify-between border-b border-border px-3.5 py-2.5 dark:border-white/[0.08]">
            <div>
              <strong className="block text-xs font-semibold">
                {!activeResult
                  ? (running || busyWhole ? 'Đang chờ chuyển động' : 'Chưa phân tích')
                  : activeResult.status === 'insufficient_data'
                    ? 'Chưa đủ dữ liệu quan sát'
                    : detectedErrors.length > 0
                      ? `${detectedErrors.length} lỗi kỹ thuật cần lưu ý`
                      : detectedAttributes > 0
                        ? `${detectedAttributes} thuộc tính tư thế`
                        : 'Chưa có nhãn vượt ngưỡng'}
              </strong>
              <span className="tabular-nums text-[12px] text-foreground/55">
                {activeExercise.name}
              </span>
            </div>
            <div className="flex items-center gap-1 text-[12px]">
              {wholeResult && (
                <button
                  type="button"
                  onClick={() => setViewScope(viewScope === 'whole' ? 'live' : 'whole')}
                  className="cursor-pointer rounded-[4px] bg-foreground/10 px-2 py-1 font-medium hover:bg-foreground/20"
                >
                  {viewScope === 'whole' ? 'Toàn video' : 'Trực tiếp'}
                </button>
              )}
              <button
                type="button"
                disabled={!activeResult}
                onClick={handleExportJson}
                aria-label="Tải JSON"
                className="cursor-pointer rounded-[4px] p-1.5 hover:bg-foreground/15 disabled:opacity-30"
              >
                <Download size={13} />
              </button>
            </div>
          </div>

          {!activeResult ? (
            <p className="px-3.5 py-3 text-xs text-muted-foreground">Kết quả tư thế sẽ xuất hiện khi AI có dữ liệu để nhận xét.</p>
          ) : (
          <ul className="m-0 list-none overflow-y-auto p-0 text-xs">
            {activeExercise.labels.map(label => {
              const row = lookup.get(label.key);
              const supported = row
                ? row.supported !== false
                : label.calibrated !== false &&
                  (viewScope === 'whole' ||
                    (activeResult?.scope === 'rep' ? label.rep_supported !== false :
                      (label.window_supported ?? label.rep_supported) !== false));
              const active = Boolean(row?.detected);
              const kind = row?.kind || label.kind;
              const prob = row?.probability;
              return (
                <li
                  key={label.key}
                  className={cn(
                    'm-0 flex items-center justify-between gap-2 border-b border-border/60 px-3.5 py-1.5 transition-colors',
                    !supported && 'opacity-35',
                    active && kind === 'error' && 'bg-rose-500/15 text-rose-600 dark:text-rose-400 font-semibold',
                    active && kind !== 'error' && 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold',
                  )}
                >
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        'h-1.5 w-1.5 shrink-0 rounded-full',
                        kind === 'error'
                          ? 'bg-rose-500 shadow-xs shadow-rose-500/50'
                          : kind === 'positive' || kind === 'attribute'
                            ? 'bg-emerald-500 shadow-xs shadow-emerald-500/50'
                            : 'bg-muted-foreground/40',
                      )}
                    />
                    <span className="truncate">{label.name_vi}</span>
                  </span>
                  <span className="shrink-0 tabular-nums text-[12px] text-muted-foreground">
                    {!supported ? 'N/A' : prob == null ? '—' : `${(prob * 100).toFixed(0)}%`}
                  </span>
                </li>
              );
            })}
          </ul>
          )}
        </aside>
      )}

      {/* ===== ĐẾM NGƯỢC CHUẨN BỊ VÀO VỊ TRÍ (3... 2... 1...) ===== */}
      {countdown !== null && (
        <div className="pointer-events-auto absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm">
          <div className="flex flex-col items-center text-center">
            <span className="tabular-nums text-xs font-semibold text-primary sm:text-sm">
              Lùi về vị trí tập (cách 2–3m)
            </span>
            <span className="my-3 font-display text-8xl font-black text-white drop-shadow-2xl sm:text-9xl">
              {countdown}
            </span>
            <button
              type="button"
              onClick={() => void startRunningInternal()}
              className="mt-4 cursor-pointer rounded-[4px] bg-primary px-6 py-2.5 text-xs font-bold text-primary-foreground transition-colors hover:bg-primary/85 active:scale-[0.98]"
            >
              Bắt đầu ngay (Bỏ qua đếm ngược)
            </button>
          </div>
        </div>
      )}

      {/* ===== NHÁY KẾT QUẢ 2 GIÂY SAU MỖI LẦN LẶP, ĐỦ TO ĐỂ ĐỨNG XA VẪN THẤY ===== */}
      {running && flash && flash.usable && (
        <div role="status" className={cn(
          'pointer-events-none absolute left-1/2 top-[4.5rem] z-30 w-max max-w-[calc(100%-1.5rem)] -translate-x-1/2 max-sm:top-[14rem] px-5 py-3 text-center font-display text-2xl uppercase leading-none text-white shadow-lg sm:top-[76px]',
          flash.errors.length ? 'bg-rose-600' : 'bg-emerald-600',
          split && '!left-[calc(50%-var(--pose-column)/2)]',
        )}>
          {flash.errors.length ? `✕ ${flash.errors[0].name}` : '✓ Đúng kỹ thuật'}
        </div>
      )}

      {hasMedia && !split && !panelOpen && (
        <RepLog {...logProps}
          open={isFullscreen ? fullscreenLogOpen ?? repLog.length > 0 : !wide && (logOpen ?? false)}
          onOpenChange={isFullscreen ? setFullscreenLogOpen : setLogOpen}
          className={cn('pointer-events-auto', glass)} />
      )}

      {split && (
        <div className="pose-column-in absolute inset-y-0 right-0 z-30 flex w-[var(--pose-column)] flex-col gap-3 border-l border-white/10 bg-background p-3">
          <div
            role="separator" aria-orientation="vertical" aria-label="Chỉnh độ rộng cột" tabIndex={0}
            aria-valuenow={columnWidth} aria-valuemin={340} aria-valuemax={560}
            title="Kéo để chỉnh độ rộng, bấm đúp để về mặc định"
            className="group absolute inset-y-0 -left-1.5 z-40 w-3 touch-none cursor-col-resize-adaptive outline-none"
            onPointerDown={event => { event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); }}
            onPointerMove={event => {
              if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
              const right = studioContainerRef.current?.getBoundingClientRect().right ?? window.innerWidth;
              // Dragging only resizes (down to the minimum); the arrow button in the log is what closes the column.
              resizeColumn(right - event.clientX);
            }}
            onDoubleClick={() => resizeColumn(360)}
            onKeyDown={event => {
              if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
              event.preventDefault();
              resizeColumn(columnWidth + (event.key === 'ArrowLeft' ? 20 : -20));
            }}
          >
            <span aria-hidden="true" className="absolute inset-y-0 left-1 w-0.5 transition-colors group-hover:bg-primary group-focus-visible:bg-primary group-active:bg-primary" />
          </div>
          {topBar}
          {repCounter}
          <RepLog {...logProps} docked open className="-mx-3 -mb-3" />
        </div>
      )}

      {/* ===== ĐIỀU KHIỂN PHIÊN (CHÍNH GIỮA ĐÁY MÀN HÌNH - ALL-IN-ONE STUDIO ISLAND) ===== */}
      {hasMedia && (
        <div ref={bottomStackRef} className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col justify-end bg-[linear-gradient(to_top,rgba(0,0,0,0.88),rgba(0,0,0,0.45)_60%,transparent)] px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-16',
          split && 'right-[var(--pose-column)]',
        )}>
          {!split && <div className="mb-2 w-fit">{repCounter}</div>}
          <div
            className={cn(
              'pointer-events-auto flex w-full min-w-0 flex-col gap-1.5 px-1 text-white transition-opacity duration-300',
              running && uiIdle && !moreOpen && 'opacity-0 [&_*]:!pointer-events-none',
            )}
          >
            {(analysisFps !== '—' || roundtripMs !== '—') && (
              <span className="self-end px-1 tabular-nums text-xs text-white/70">{analysisFps} fps · {roundtripMs}</span>
            )}
            {/* Tầng 1: Timeline Scrubber (chỉ hiện khi là nguồn video) */}
            {source === 'video' && videoDuration > 0 && (
              <div className="flex items-center gap-2.5 px-1">
                <span className="shrink-0 tabular-nums text-[12px] font-semibold text-[#b58400] dark:text-primary-ink">
                  {formatSeconds(videoCurrentTime)}
                </span>
                <div className="group relative flex min-w-0 flex-1 items-center py-2.5 sm:min-w-[240px] sm:py-0.5">
                  <input
                    type="range"
                    min={0}
                    max={videoDuration}
                    step={0.1}
                    value={videoCurrentTime}
                    onChange={e => {
                      const val = Number(e.target.value);
                      setVideoCurrentTime(val);
                      if (videoRef.current) {
                        videoRef.current.currentTime = val;
                      }
                    }}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-foreground/20 accent-primary transition-all group-hover:h-2"
                    aria-label="Tua thời gian video"
                  />
                  {repLog.filter(entry => entry.errors.length > 0).map(entry => (
                    <span key={entry.n} aria-hidden="true" title={`Lần ${entry.n} · ${formatRepTime(entry.time)}`}
                      className="pointer-events-none absolute top-1/2 h-3 w-1 -translate-y-1/2 bg-rose-500"
                      style={{ left: `${Math.min(99.5, (entry.time / videoDuration) * 100)}%` }} />
                  ))}
                </div>
                <span className="shrink-0 tabular-nums text-[12px] text-foreground/50">
                  {formatSeconds(videoDuration)}
                </span>
              </div>
            )}

            {/* Tầng 2: Thanh phím chức năng phân cụm trực quan */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
              {/* Cụm 2: Video Player Controls (Play/Pause, Mute) */}
              {source === 'video' && (
                <div className="flex items-center gap-0.5 rounded-[4px] bg-foreground/5 p-0.5 border border-foreground/10">

                  <button
                    type="button"
                    onClick={() => {
                      const v = videoRef.current;
                      if (!v) return;
                      v.muted = !v.muted;
                      setVideoMuted(v.muted);
                    }}
                    aria-label={videoMuted ? 'Bật âm thanh video' : 'Tắt tiếng video'}
                    title={videoMuted ? 'Bật âm thanh video' : 'Tắt tiếng video'}
                    className="inline-flex size-10 cursor-pointer items-center justify-center rounded-[4px] hover:bg-foreground/15 text-foreground transition-colors sm:size-8"
                  >
                    {videoMuted ? <VolumeX size={14} /> : <Volume2 size={14} />}
                  </button>
                </div>
              )}

              {/* Cụm 1: AI Analysis */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={busyWhole}
                  onClick={() => void handleToggleAnalysis()}
                  title={source === 'video' ? 'Khung xương chạy cùng video, nhận xét sau mỗi lượt (phím Cách)' : 'Phím tắt: Phím Cách (Space)'}
                  className={cn(
                    'inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[4px] px-3.5 text-xs font-semibold shadow-sm transition-all active:scale-[0.98] disabled:opacity-50',
                    running
                      ? 'bg-rose-600 text-white hover:bg-rose-700'
                      : 'bg-primary text-primary-foreground hover:bg-primary/85',
                  )}
                >
                  {running ? <Pause size={13} /> : <Play size={13} />}
                  <span>{running ? 'Tạm dừng' : held ? 'Tiếp tục' : source === 'video' ? 'Phân tích (Space)' : 'Phân tích (Space)'}</span>
                </button>

                {(running || held) && (
                  <button type="button" onClick={() => { endAnalysis(); }}
                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[4px] border border-foreground/20 px-3 text-xs font-semibold text-foreground hover:bg-foreground/10">
                    <Square size={13} /><span>Kết thúc &amp; lưu</span>
                  </button>
                )}

                {source === 'video' && videoFile && (
                  <button
                    type="button"
                    disabled={busyWhole}
                    onClick={() => void handleAnalyzeWholeVideo()}
                    title="Chấm toàn bộ video rồi trả bảng kết quả từng lượt"
                    className="h-9 cursor-pointer rounded-[4px] border border-border bg-muted/70 px-3 text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50 dark:border-white/10 dark:bg-[#1f1f1f] dark:hover:bg-[#2a2a2a]"
                  >
                    {busyWhole ? 'Đang chấm…' : '⚡ Chấm cả video'}
                  </button>
                )}
              </div>

              {/* Cụm 3: Tiện ích & Trợ lý SmartGym */}
              <div className="ml-auto flex items-center gap-1">
                <div className="relative">
                  <button type="button" onClick={() => setMoreOpen(v => !v)} aria-label="Thêm" aria-expanded={moreOpen} title="Thêm"
                    className={cn('inline-flex h-9 w-9 cursor-pointer items-center justify-center hover:bg-foreground/15 text-foreground transition-colors', moreOpen && 'bg-foreground/20')}>
                    <MoreHorizontal size={16} />
                  </button>
                  {moreOpen && (
                    <div className="absolute bottom-full right-0 mb-2 w-56 border border-border bg-card text-sm shadow-lg">
                      <button type="button" disabled={busyWhole} className="flex min-h-10 w-full cursor-pointer items-center gap-3 px-3 text-left text-foreground hover:bg-muted disabled:opacity-50"
                        onClick={() => {
                          void socketRef.current?.endSession(false);
                          aiSessionRef.current = null;
                          sendConfigure(selectedId, source, false);
                          if (source === 'video') {
                            if (videoRef.current) videoRef.current.currentTime = 0;
                            setVideoCurrentTime(0);
                          }
                          setNotice('Đã tải lại từ đầu.');
                          setMoreOpen(false);
                        }}>
                        <RotateCcw size={15} aria-hidden="true" /> Tải lại từ đầu
                      </button>
                      <button type="button" className="flex min-h-10 w-full cursor-pointer items-center gap-3 px-3 text-left text-foreground hover:bg-muted"
                        onClick={() => { handleSaveSnapshot(); setMoreOpen(false); }}>
                        <Download size={15} aria-hidden="true" /> Lưu ảnh khung hình
                      </button>
                      <button type="button" aria-pressed={mirrored} className={cn('flex min-h-10 w-full cursor-pointer items-center gap-3 px-3 text-left text-foreground hover:bg-muted', mirrored && 'font-semibold text-primary-ink')}
                        onClick={() => { setMirrored(v => !v); setMoreOpen(false); }}>
                        <FlipHorizontal2 size={15} aria-hidden="true" /> Lật gương
                      </button>
                      <label className="flex min-h-10 w-full cursor-pointer items-center gap-3 border-t border-border px-3 text-foreground hover:bg-muted">
                        <input type="checkbox" checked={keepImages} className="size-[15px] accent-[var(--primary)]"
                          onChange={event => { setKeepImages(event.target.checked); try { localStorage.setItem('smartgym.pose.keep-images', event.target.checked ? '1' : '0'); } catch { /* not remembered */ } }} />
                        Lưu ảnh lượt sai
                      </label>
                    </div>
                  )}
                </div>

                <button type="button" onClick={handleToggleFullscreen}
                  aria-label={isFullscreen ? 'Thu nhỏ màn hình' : 'Toàn màn hình'} title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
                  className="inline-flex h-9 w-9 cursor-pointer items-center justify-center hover:bg-foreground/15 text-foreground transition-colors">
                  {isFullscreen ? <Minimize size={16} /> : <Maximize size={16} />}
                </button>

                <button type="button" onClick={() => setDockMinimized(v => !v)} aria-label="Hỏi SmartGym"
                  title="Hỏi trợ lý SmartGym (Phân tích lỗi & Kỹ thuật)" aria-pressed={!dockMinimized}
                  className={cn('inline-flex h-9 cursor-pointer items-center gap-1.5 px-3 text-xs font-semibold transition-all',
                    !dockMinimized ? 'bg-primary text-primary-foreground' : 'border border-border text-foreground hover:bg-foreground/10')}>
                  <Sparkles size={14} />
                  <span className="hidden sm:inline">Hỏi SmartGym</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===== THÔNG BÁO TRẠNG THÁI ===== */}
      {noticeText && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            'pointer-events-none absolute bottom-[calc(var(--pose-bottom,6.5rem)_+_0.5rem)] left-1/2 z-30 w-[min(36rem,calc(100%-1.5rem))] -translate-x-1/2 px-4 py-3 text-sm font-medium text-white shadow-lg',
            // On a phone the bottom is crowded (counter, scrubber, buttons), so the message goes under the top bar instead.
            'max-sm:top-[13.75rem] max-sm:bottom-auto',
            noticeKind === 'error' ? 'bg-rose-600' : noticeKind === 'success' ? 'bg-emerald-600' : 'bg-zinc-800',
          )}
        >
          {noticeText}
        </div>
      )}

      {/* ===== KHUNG CHAT TRỢ LÝ SMARTGYM (CÙNG ĐƯỜNG CƠ SỞ VỚI THANH ĐIỀU KHIỂN ĐÁY) ===== */}
      {!dockMinimized && (
        <div className={cn('pointer-events-auto absolute right-3 bottom-[6.5rem] z-30 w-[min(440px,calc(100%-1.5rem))] max-sm:bottom-[calc(var(--pose-bottom,6.5rem)_+_0.5rem)] sm:right-4 transition-all duration-300', split && '!right-[calc(var(--pose-column)+16px)]')}>
          <RagDock key={viewScope === 'whole' ? wholeResultId : selectedId}
            session={(activeResult || (viewScope === 'live' && liveResultId)) && activeExercise ? (() => {
              // The running or just-saved set (all reps), else what is on screen.
              const open = aiSessionRef.current;
              const set = open && open.reps >= 1
                ? { reps: open.reps, errors: [...open.labels.values()].filter(label => label.kind === 'error').map(label => label.nameVi) }
                : loggedRef.current?.poseExerciseId === activeExercise.id ? loggedRef.current
                : { reps: repCount, errors: detectedErrors.map(label => label.name_vi) };
              return { exercise: activeExercise.name, reps: set.reps, errors: set.errors, resultId: viewScope === 'whole' ? wholeResultId : liveResultId };
            })() : undefined}
            minimized={false}
            onToggleMinimize={() => setDockMinimized(true)}
          />
        </div>
      )}
    </div>
  );
}



