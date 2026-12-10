'use client';

import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ClipboardList,
  Clock,
  FileVideo,
  MessageCircle,
  Pencil,
  Repeat,
  RotateCcw,
  Sparkles,
  Target,
} from 'lucide-react';
import { Badge, ButtonLink, Loading, Notice } from '../../components/ui/page-kit';
import { message } from '../workout/api';
import { useResource } from '../workout/shared';
import { dayTimeLabel, durationLabel, userNotes } from '../progress/log-format';
import type { Log } from '../progress/types';
import { FORM_LABEL, nameOf, repsOf } from './result-format';

const FORM_HINT: Record<string, string> = {
  ASSESSED: 'Đủ khung hình rõ để phân tích kỹ thuật.',
  INSUFFICIENT_EVIDENCE: 'Khung hình chưa đủ rõ — đứng xa hơn và đủ sáng ở lần sau.',
  UNSUPPORTED: 'Bài này hiện chỉ hỗ trợ đếm số lần lặp.',
};

export function AiLogDetail({ id, zone, saved = false }: { id: string; zone: string; saved?: boolean }) {
  const { data: log, error, retry } = useResource<Log>('progress/logs/' + id);

  if (error) {
    return (
      <div className="space-y-4">
        <BackToResults />
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <AlertCircle size={28} className="mx-auto text-muted-foreground" aria-hidden="true" />
          <p role="alert" aria-label="Lỗi kết quả AI" className="mt-3 font-semibold text-foreground">
            {message(error)}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={retry}
              className="inline-flex h-10 cursor-pointer items-center rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted"
            >
              Thử tải lại
            </button>
            <ButtonLink href="/app/tap-ai" variant="primary">
              Tập lượt mới
            </ButtonLink>
          </div>
        </div>
      </div>
    );
  }

  if (!log) return <Loading>Đang tải kết quả...</Loading>;

  return <Detail log={log} zone={zone} saved={saved} />;
}

function BackToResults() {
  return (
    <Link
      href="/ket-qua-tap"
      className="-ml-1 inline-flex items-center gap-1 rounded-md px-1 py-1 text-sm font-semibold text-muted-foreground no-underline transition-colors hover:text-foreground"
    >
      <ChevronLeft size={16} aria-hidden="true" />
      Kết quả tập
    </Link>
  );
}

function Detail({ log, zone, saved }: { log: Log; zone: string; saved: boolean }) {
  const ai = log.aiSummary;
  const statusKey = ai?.formStatus ?? 'UNSUPPORTED';
  const form = FORM_LABEL[statusKey];
  const errors = ai?.labels?.filter(label => label.kind === 'error') ?? [];
  const attributes = ai?.labels?.filter(label => label.kind === 'attribute') ?? [];
  const video = ai?.source === 'VIDEO';
  const duration = durationLabel(ai?.activeSeconds ?? log.durationSeconds) || '—';
  const notes = userNotes(log.notes);
  const exerciseName = nameOf(log);
  const reps = repsOf(log);

  // Each one opens Hỏi đáp with this session attached and the question filled in, ready to send.
  const quickQuestions = [
    { label: 'Cách tập đúng kỹ thuật', Icon: Target,
      prompt: `Cách thực hiện ${exerciseName} đúng kỹ thuật như thế nào?` },
    // The knowledge base answers the muscle question only for these exercises.
    ...(['squat', 'push_up', 'situp'].includes(ai?.poseExerciseId ?? '')
      ? [{ label: 'Bài này tác động nhóm cơ nào?', Icon: ClipboardList, prompt: `${exerciseName} tác động vào những nhóm cơ nào?` }]
      : []),
    { label: 'Hỏi về buổi tập này', Icon: MessageCircle, prompt: '' },
  ];

  return (
    <div className="w-full space-y-5 pb-6">
      <nav aria-label="Đường dẫn" className="text-xs text-muted-foreground">
        <Link href="/ket-qua-tap" className="text-muted-foreground no-underline hover:text-foreground">Kết quả tập</Link> <span aria-hidden="true">›</span> {exerciseName}
      </nav>

      {saved && <Notice tone="success">Đã lưu kết quả buổi tập.</Notice>}

      <header className="bg-muted px-3 pt-10 pb-3 text-center" aria-label="Tóm tắt buổi tập">
        <p className="flex flex-wrap items-center justify-center gap-2 text-sm text-muted-foreground">
          <Badge tone="accent">
            <span className="inline-flex items-center gap-1">
              {video ? <FileVideo size={12} aria-hidden="true" /> : <Camera size={12} aria-hidden="true" />}
              {video ? 'Tập theo video' : 'Tập với camera'}
            </span>
          </Badge>
          {dayTimeLabel(log.performedAt, zone)}
        </p>
        <h1 className="mt-2 text-4xl leading-[1.2] font-bold text-balance sm:text-7xl">{exerciseName}</h1>
        <dl className="mt-8 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <div className="flex flex-col justify-center border border-border px-2 py-3">
            <dt className="font-display text-sm text-muted-foreground uppercase">Số rep ghi nhận</dt>
            <dd className="font-display text-3xl leading-tight tabular-nums">{reps}</dd>
          </div>
          <div className="flex flex-col justify-center border border-border px-2 py-3">
            <dt className="font-display text-sm text-muted-foreground uppercase">Thời gian tập</dt>
            <dd className="font-display text-3xl leading-tight tabular-nums">{duration}</dd>
          </div>
          <div className="flex flex-col items-center justify-center gap-1 border border-border px-2 py-3">
            <dt className="font-display text-sm text-muted-foreground uppercase">Trạng thái kỹ thuật</dt>
            <dd><Badge tone={form.tone}>{form.label}</Badge></dd>
          </div>
        </dl>
        <div className="mt-3 flex justify-center">
          <ButtonLink href={'/app/tap-ai' + (ai ? '?exercise=' + ai.poseExerciseId : '')} variant="primary">
            <RotateCcw size={14} aria-hidden="true" />
            Tập lượt mới
          </ButtonLink>
        </div>
      </header>

      {/* Unified AI Technique Analysis Card */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4" aria-labelledby="ai-analysis">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="ai-analysis" className="text-base font-bold text-foreground">
            Phân tích kỹ thuật AI
          </h2>
          <span className="text-xs text-muted-foreground">{FORM_HINT[statusKey]}</span>
        </div>

        {errors.length > 0 ? (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-destructive">Cần điều chỉnh</p>
            <ul className="grid gap-2 sm:grid-cols-2">
              {errors.map(label => (
                <li
                  key={label.key}
                  className="flex items-center gap-2.5 rounded-xl border border-destructive/25 bg-destructive/5 px-3.5 py-2.5 text-sm font-semibold text-destructive"
                >
                  <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
                  <span>{label.nameVi}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          statusKey === 'ASSESSED' && (
            <div className="flex items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 size={17} className="shrink-0" aria-hidden="true" />
              <span>Không phát hiện lỗi kỹ thuật nổi bật trong lượt tập này.</span>
            </div>
          )
        )}

        {attributes.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Đặc điểm động tác</p>
            <ul className="flex flex-wrap gap-2">
              {attributes.map(label => (
                <li
                  key={label.key}
                  className="rounded-lg border border-border bg-muted/50 px-3 py-1.5 text-xs font-medium text-foreground"
                >
                  {label.nameVi}
                </li>
              ))}
            </ul>
          </div>
        )}

        {ai?.feedbackVi && (
          <div className="rounded-xl border-l-4 border-primary bg-muted/35 px-4 py-3">
            <p className="text-xs font-semibold text-muted-foreground">Nhận xét tổng hợp</p>
            <p className="mt-1 text-sm leading-relaxed text-foreground">{ai.feedbackVi}</p>
          </div>
        )}
      </section>

      {notes && (
        <section className="rounded-2xl border border-border bg-card p-5" aria-label="Ghi chú cá nhân">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ghi chú của bạn</h2>
          <p className="mt-1.5 whitespace-pre-line text-sm text-foreground">{notes}</p>
        </section>
      )}

      {/* Helpful AI Coach CTA */}
      <section className="space-y-3 rounded-2xl border border-border bg-muted/30 p-4" aria-labelledby="ask-assistant">
        <h2 id="ask-assistant" className="text-sm text-muted-foreground">
          Hỏi trợ lý SmartGym về bài <strong className="text-foreground">{exerciseName}</strong>
        </h2>
        <div className="flex flex-wrap gap-2">
          {quickQuestions.map(({ label, prompt, Icon }) => (
            <ButtonLink key={label} href={'/hoi-dap?log=' + log.id + (prompt ? '&prompt=' + encodeURIComponent(prompt) : '')}>
              <Icon size={15} aria-hidden="true" />
              {label}
            </ButtonLink>
          ))}
        </div>
      </section>
    </div>
  );
}
