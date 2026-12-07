'use client';

import * as React from 'react';
import { BookOpen, CheckCircle2, Plus, RefreshCw, ShieldBan, Trash2, XCircle } from 'lucide-react';
import { cmsPanel } from '../cms-design';

interface RagStatus {
  ready: boolean;
  kbVersion: string | null;
  sources: { id: string; title: string; publisher?: string; chunks?: number }[];
  tombstones: string[];
}

export function RagManager() {
  const [data, setData] = React.useState<RagStatus | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [newTombstone, setNewTombstone] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/v1/admin/rag/status', { credentials: 'same-origin', cache: 'no-store' });
      if (!res.ok) throw new Error();
      setData(await res.json());
      setError('');
    } catch {
      setData(null);
      setError('Không tải được trạng thái kho tri thức. Bấm "Làm mới" để thử lại.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => { void load(); }, [load]);

  async function addTombstone(e: React.FormEvent) {
    e.preventDefault();
    if (!newTombstone.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/v1/admin/rag/tombstones', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({ id: newTombstone.trim() }),
      });
      if (!res.ok) throw new Error();
      setNewTombstone('');
      await load();
    } catch {
      setError('Chưa chặn được mã này. Kiểm tra lại mã và thử lại.');
    } finally {
      setBusy(false);
    }
  }

  async function removeTombstone(id: string) {
    setBusy(true);
    try {
      const res = await fetch('/api/v1/admin/rag/tombstones/' + encodeURIComponent(id), {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'x-smartgym-csrf': '1' },
      });
      if (!res.ok) throw new Error();
      await load();
    } catch {
      setError('Chưa gỡ chặn được mã ' + id + '.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {error && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive">{error}</p>}
      <div className={cmsPanel + ' flex flex-wrap items-center justify-between gap-4 p-5'}>
        <div className="flex items-center gap-3">
          {data?.ready ? <CheckCircle2 className="size-6 text-emerald-600" /> : <XCircle className="size-6 text-amber-600" />}
          <div>
            <div className="font-semibold">{loading ? 'Đang kiểm tra...' : data?.ready ? 'Dịch vụ KB/RAG đang sẵn sàng' : 'Dịch vụ KB/RAG tạm gián đoạn'}</div>
            <div className="font-mono text-xs text-muted-foreground">Phiên bản kho: {data?.kbVersion ?? '—'} · Số tài liệu nguồn: {data?.sources.length ?? '—'}</div>
          </div>
        </div>
        <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-1.5 text-xs font-semibold hover:bg-accent">
          <RefreshCw className="size-3.5" /> Làm mới
        </button>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className={cmsPanel + ' space-y-3 p-5'}>
          <h2 className="flex items-center gap-2 font-semibold"><BookOpen className="size-4 text-primary" /> Tài liệu nguồn đã lập chỉ mục</h2>
          {!data?.sources.length ? (
            <p className="text-sm text-muted-foreground">Chưa có danh sách tài liệu nguồn.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {data.sources.map(src => (
                <li key={src.id} className="flex items-center justify-between gap-2 py-2.5">
                  <div>
                    <div className="font-medium">{src.title}</div>
                    <div className="font-mono text-xs text-muted-foreground">{src.id} {src.publisher ? `· ${src.publisher}` : ''}</div>
                  </div>
                  <span className="rounded border border-border px-2 py-0.5 font-mono text-xs">{src.chunks ?? 0} đoạn</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className={cmsPanel + ' space-y-4 p-5'}>
          <div>
            <h2 className="flex items-center gap-2 font-semibold"><ShieldBan className="size-4 text-destructive" /> Mã bị chặn trích dẫn</h2>
            <p className="mt-1 text-xs text-muted-foreground">Thêm mã thủ công. Gỡ hoặc xóa bài tập không tự thêm vào danh sách này. Trợ lý sẽ không trích dẫn các mã dưới đây.</p>
          </div>
          <form onSubmit={addTombstone} className="flex gap-2">
            <input type="text" value={newTombstone} onChange={e => setNewTombstone(e.target.value)} placeholder="Nhập mã bài tập hoặc mã nguồn cần chặn..."
              className="h-9 flex-1 rounded-md border border-border bg-background px-3 text-sm" />
            <button type="submit" disabled={busy} className="inline-flex h-9 items-center gap-1 rounded-md bg-primary px-3 text-xs font-semibold text-primary-foreground">
              <Plus className="size-3.5" /> Chặn
            </button>
          </form>
          {!data?.tombstones.length ? (
            <p className="text-sm text-muted-foreground">Hiện chưa có mã nào bị chặn.</p>
          ) : (
            <ul className="divide-y divide-border text-sm">
              {data.tombstones.map(id => (
                <li key={id} className="flex items-center justify-between py-2">
                  <span className="font-mono text-xs">{id}</span>
                  <button type="button" disabled={busy} onClick={() => void removeTombstone(id)}
                    className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-xs hover:border-destructive hover:text-destructive">
                    <Trash2 className="size-3" /> Gỡ chặn
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
