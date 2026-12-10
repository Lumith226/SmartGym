'use client';

import * as React from 'react';
import { Copy, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { Button, FIELD, Notice } from '../ui/page-kit';

/** Makes an independent copy of a template: its name (never one already used) and duration. */
export function CopyDialog({ open, onClose, templateTitle, name, onNameChange, weeks, onWeeksChange, daysPerWeek, taken, onCreate }: {
  open: boolean;
  onClose: () => void;
  templateTitle: string;
  name: string;
  onNameChange: (name: string) => void;
  weeks: number;
  onWeeksChange: (weeks: number) => void;
  daysPerWeek: number;
  taken: string[];
  onCreate: () => Promise<string | null>;
}) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const clean = name.trim().toLowerCase();
  const clash = [templateTitle, ...taken].some(n => n.trim().toLowerCase() === clean);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !clean || clash) return;
    setBusy(true); setError(null);
    try { setError(await onCreate()); } catch { setError('Không tạo được bản sao lúc này. Vui lòng thử lại.'); } finally { setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={next => { if (!next && !busy) onClose(); }}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] max-w-md overflow-y-auto p-5 sm:p-6">
        <div className="space-y-2 border-b border-border pb-4 pr-8">
          <DialogTitle className="text-xl">Tạo bản sao</DialogTitle>
          <DialogDescription className="break-words">{templateTitle}</DialogDescription>
        </div>
        <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Tên kế hoạch của bạn</span>
            <input type="text" maxLength={60} required disabled={busy} value={name} onChange={e => onNameChange(e.target.value)} className={FIELD} />
            {clash && clean && <span role="alert" className="block text-destructive">Tên này đã dùng, hãy chọn tên khác.</span>}
          </label>
          <label className="block space-y-1.5 text-xs font-semibold">
            <span className="block text-muted-foreground">Thời lượng kế hoạch (tuần)</span>
            <input type="number" inputMode="numeric" min={1} max={52} required disabled={busy} value={weeks} data-no-spin
              onChange={e => onWeeksChange(Math.max(1, Math.min(52, Math.round(Number(e.target.value)) || 1)))} className={FIELD} />
          </label>
          <dl className="divide-y divide-border rounded-lg border border-border bg-muted/30 px-3 text-sm">
            <div className="grid grid-cols-[auto_1fr] gap-3 py-2.5">
              <dt className="text-muted-foreground">Tần suất</dt>
              <dd className="text-right font-medium text-foreground">{daysPerWeek} buổi/tuần · {weeks} tuần</dd>
            </div>
          </dl>
          {error && <Notice tone="error" className="text-xs"><p role="alert" className="font-semibold">{error}</p></Notice>}
          <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
            <Button type="button" onClick={onClose} disabled={busy}>Hủy</Button>
            <Button type="submit" variant="primary" disabled={busy || !clean || clash}>
              {busy ? <><Loader2 size={15} className="animate-spin" /> Đang tạo...</> : <><Copy size={15} /> Tạo bản sao</>}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
