'use client';

import Link from 'next/link';
import {
  AlertCircle,
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  Clock,
  FileVideo,
  MessageCircle,
  Pencil,
  Repeat,
  RotateCcw,
  Sparkles,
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

  const askPrompt =
    `Tôi vừa tập ${exerciseName} với AI được ${reps} rep` +
    (errors.length ? `, AI báo lỗi: ${errors.map(e => e.nameVi).join(', ')}` : '') +
    '. Tôi nên cải thiện gì?';

  return (
    <div className="space-y-5">
      {/* Top Bar: Single back link + quick actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <BackToResults />
        <div className="flex items-center gap-2">
          <ButtonLink href={'/app/tap-ai' + (ai ? '?exercise=' + ai.poseExerciseId : '')} variant="primary">
            <RotateCcw size={14} aria-hidden="true" />
            Tập lượt mới
          </ButtonLink>
        </div>
      </div>

      {saved && <Notice tone="success">Đã lưu kết quả buổi tập.</Notice>}

      {/* Hero Summary Card */}
      <section className="overflow-hidden rounded-2xl border border-border bg-card" aria-label="Tóm tắt buổi tập">
        <div className="p-5 sm:p-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="accent">
              <span className="inline-flex items-center gap-1">
                {video ? <FileVideo size={12} aria-hidden="true" /> : <Camera size={12} aria-hidden="true" />}
                {video ? 'Tập theo video' : 'Tập với camera'}
              </span>
            </Badge>
            <span className="text-xs text-muted-foreground">{dayTimeLabel(log.performedAt, zone)}</span>
          </div>
          <h1 className="mt-2.5 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {exerciseName}
          </h1>
        </div>

        {/* 3-Column Metrics Bar */}
        <div className="grid grid-cols-1 divide-y divide-border border-t border-border bg-muted/25 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Repeat size={14} aria-hidden="true" />
              Số rep ghi nhận
            </div>
            <div className="mt-1.5 flex items-baseline gap-1.5">
              <span className="text-3xl font-extrabold tabular-nums text-foreground">{reps}</span>
              <span className="text-xs text-muted-foreground">lần lặp</span>
            </div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Clock size={14} aria-hidden="true" />
              Thời gian tập
            </div>
            <div className="mt-1.5 text-2xl font-extrabold tabular-nums text-foreground">{duration}</div>
          </div>

          <div className="p-4 sm:p-5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
              <Sparkles size={14} aria-hidden="true" />
              Trạng thái kỹ thuật
            </div>
            <div className="mt-2">
              <Badge tone={form.tone}>{form.label}</Badge>
            </div>
          </div>
        </div>
      </section>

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
          <div className="rounded-xl border-l-4 border-[#fcc100] bg-muted/35 px-4 py-3">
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-muted/30 p-4">
        <div className="text-sm text-muted-foreground">
          Muốn biết cách khắc phục lỗi hoặc tăng độ khó cho bài <strong className="text-foreground">{exerciseName}</strong>?
        </div>
        <ButtonLink href={'/hoi-dap?prompt=' + encodeURIComponent(askPrompt)}>
          <MessageCircle size={15} aria-hidden="true" />
          Hỏi trợ lý SmartGym
        </ButtonLink>
      </div>
    </div>
  );
}
