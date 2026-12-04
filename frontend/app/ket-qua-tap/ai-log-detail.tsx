'use client';

import Link from 'next/link';
import { AlertCircle, Camera, ChevronLeft, FileVideo, MessageCircle, Pencil, RotateCcw } from 'lucide-react';
import { Badge, ButtonLink, Loading, PAGE } from '../../components/ui/page-kit';
import { message } from '../workout/api';
import { useResource } from '../workout/shared';
import type { Log } from '../progress/types';
import { FORM_LABEL, nameOf, repsOf } from './training-results';

const dateTime = new Intl.DateTimeFormat('vi-VN', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const FORM_TEXT: Record<string, string> = {
  ASSESSED: 'AI đã quan sát đủ khung hình để nhận xét kỹ thuật.',
  INSUFFICIENT_EVIDENCE: 'Chưa đủ khung hình rõ để nhận xét kỹ thuật. Đứng xa hơn và đủ sáng ở lần sau.',
  UNSUPPORTED: 'Bài này chưa có nhận xét kỹ thuật, chỉ đếm rep.',
};
const duration = (seconds?: number) => (seconds ? (seconds >= 60 ? `${Math.floor(seconds / 60)} phút ${seconds % 60 ? (seconds % 60) + ' giây' : ''}` : `${seconds} giây`) : '—');

export function AiLogDetail({ id }: { id: string }) {
  const { data: log, error, retry } = useResource<Log>('progress/logs/' + id);
  return (
    <div className={PAGE + ' space-y-5 pt-4 pb-12'}>
      <Link href="/ket-qua-tap" className="-ml-1 inline-flex min-h-11 items-center gap-1 px-1 text-sm font-semibold text-muted-foreground no-underline hover:text-foreground">
        <ChevronLeft size={16} aria-hidden="true" />Kết quả tập
      </Link>
      {error ? (
        <div className="rounded-xl border border-dashed border-border bg-card p-8 text-center">
          <AlertCircle size={28} className="mx-auto text-muted-foreground" aria-hidden="true" />
          <p role="alert" aria-label="Lỗi kết quả AI" className="mt-3 font-semibold text-foreground">{message(error)}</p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <button type="button" onClick={retry} className="inline-flex h-11 cursor-pointer items-center rounded-md border border-border px-4 text-sm font-semibold hover:bg-muted">Thử tải lại</button>
            <ButtonLink href="/app/tap-ai" variant="primary">Tập lượt mới</ButtonLink>
          </div>
        </div>
      ) : !log ? (
        <Loading>Đang tải kết quả...</Loading>
      ) : (
        <Detail log={log} />
      )}
    </div>
  );
}

function Detail({ log }: { log: Log }) {
  const ai = log.aiSummary;
  const form = FORM_LABEL[ai?.formStatus ?? 'UNSUPPORTED'];
  const errors = ai?.labels?.filter(label => label.kind === 'error') ?? [];
  const attributes = ai?.labels?.filter(label => label.kind === 'attribute') ?? [];
  const video = ai?.source === 'VIDEO';
  return (
    <>
      <section className="overflow-hidden rounded-lg border border-border bg-card" aria-label="Tóm tắt buổi tập">
        <div className="grid gap-4 p-4 sm:grid-cols-[1fr_auto] sm:items-center sm:p-5">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-ink">
              {video ? <FileVideo size={16} aria-hidden="true" /> : <Camera size={16} aria-hidden="true" />}
              {video ? 'Tập theo video' : 'Tập với camera'}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground sm:text-3xl">{nameOf(log)}</h1>
            <p className="mt-1 text-sm text-muted-foreground first-letter:uppercase">{dateTime.format(new Date(log.performedAt))}</p>
          </div>
          <div className="sm:text-right">
            <div className="text-4xl font-bold leading-none tabular-nums text-foreground sm:text-5xl">{repsOf(log)}</div>
            <div className="mt-1 text-sm font-semibold text-muted-foreground">lần lặp ghi nhận</div>
          </div>
        </div>
        <dl className="grid border-t border-border sm:grid-cols-2 sm:divide-x sm:divide-border">
          <div className="p-5 sm:px-8">
            <dt className="text-xs text-muted-foreground">Kỹ thuật</dt>
            <dd className="mt-1.5 space-y-1"><Badge tone={form.tone}>{form.label}</Badge><p className="text-sm text-muted-foreground">{FORM_TEXT[ai?.formStatus ?? 'UNSUPPORTED']}</p></dd>
          </div>
          <div className="border-t border-border p-5 sm:border-t-0 sm:px-8">
            <dt className="text-xs text-muted-foreground">Thời gian tập</dt>
            <dd className="mt-1.5 text-sm text-foreground tabular-nums">{duration(ai?.activeSeconds ?? log.durationSeconds)}</dd>
          </div>
        </dl>
      </section>

      {(errors.length > 0 || attributes.length > 0) && (
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6" aria-labelledby="ai-labels">
          <h2 id="ai-labels" className="font-display text-base font-bold text-foreground">AI nhận ra trong lượt tập</h2>
          {errors.length > 0 && (
            <div className="mt-3">
              <p className="text-xs text-muted-foreground">Cần sửa</p>
              <ul className="mt-1.5 flex flex-wrap gap-2">{errors.map(label => <li key={label.key} className="rounded-full bg-destructive/10 px-3 py-1 text-sm font-semibold text-destructive">{label.nameVi}</li>)}</ul>
            </div>
          )}
          {attributes.length > 0 && (
            <div className="mt-3">
              <p className="text-xs text-muted-foreground">Đặc điểm tư thế</p>
              <ul className="mt-1.5 flex flex-wrap gap-2">{attributes.map(label => <li key={label.key} className="rounded-full bg-muted px-3 py-1 text-sm text-foreground">{label.nameVi}</li>)}</ul>
            </div>
          )}
        </section>
      )}

      {ai?.feedbackVi && (
        <section className="rounded-xl border border-border bg-card p-5 sm:p-6" aria-label="Nhận xét của AI">
          <h2 className="mb-2 text-base font-bold text-foreground">Nhận xét của AI</h2>
          <p className="text-sm leading-relaxed text-foreground">{ai.feedbackVi}</p>
        </section>
      )}

      <div className="flex flex-wrap gap-2">
        <ButtonLink href={'/app/tap-ai' + (ai ? '?exercise=' + ai.poseExerciseId : '')} variant="primary"><RotateCcw size={16} aria-hidden="true" />Tập lượt mới</ButtonLink>
        <ButtonLink href={'/app/nhat-ky/' + log.id}><Pencil size={16} aria-hidden="true" />Sửa trong nhật ký</ButtonLink>
        <ButtonLink href={'/hoi-dap?prompt=' + encodeURIComponent(`Tôi vừa tập ${nameOf(log)} với AI được ${repsOf(log)} rep` + (errors.length ? `, AI báo lỗi: ${errors.map(e => e.nameVi).join(', ')}` : '') + '. Tôi nên cải thiện gì?')} variant="ghost"><MessageCircle size={16} aria-hidden="true" />Hỏi SmartGym</ButtonLink>
      </div>
    </>
  );
}
