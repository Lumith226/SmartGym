'use client';

import * as React from 'react';
import { AlertTriangle, CheckCircle2, Clock } from 'lucide-react';
import { cmsPanel } from '../cms-design';

interface UploadRow {
  id: string;
  expectedMime: string;
  expectedBytes: number;
  status: string;
  errorCode: string | null;
  attempts: number;
  createdAt: string;
  verifiedAt: string | null;
}

const STATUS_NAMES: Record<string, string> = {
  RESERVED: 'Chờ tải lên', VERIFYING: 'Đang kiểm tra', READY: 'Đã đạt', REJECTED: 'Bị từ chối', EXPIRED: 'Hết hạn',
};
const ERROR_NAMES: Record<string, string> = {
  MEDIA_VERIFIER_UNAVAILABLE: 'Máy kiểm tra tệp đang không hoạt động',
};

export function MediaUploadQueue() {
  const [items, setItems] = React.useState<UploadRow[]>([]);
  const [status, setStatus] = React.useState('FAILED');
  const [loading, setLoading] = React.useState(true);
  const [note, setNote] = React.useState('');

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const qs = status ? '?status=' + status : '';
      const res = await fetch('/api/v1/admin/media-uploads' + qs, { credentials: 'same-origin', cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setItems(data.items ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [status]);

  React.useEffect(() => { void load(); }, [load]);

  async function act(id: string, action: 'retry' | 'discard') {
    if (action === 'discard' && !window.confirm('Bỏ tệp này? Tệp sẽ bị xóa khỏi kho lưu trữ.')) return;
    const res = await fetch(`/api/v1/admin/media-uploads/${encodeURIComponent(id)}/${action}`, {
      method: 'POST', credentials: 'same-origin', headers: { 'x-smartgym-csrf': '1' },
    });
    setNote(res.ok ? (action === 'retry' ? 'Đã đưa tệp vào hàng kiểm tra lại.' : 'Đã bỏ tệp, sẽ được dọn trong ít phút.')
      : res.status === 409 ? 'Không thực hiện được: tệp đang được dùng hoặc đã quá cũ.' : 'Thao tác thất bại, thử lại sau.');
    await load();
  }

  return (
    <div className={cmsPanel + ' space-y-3 p-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Tệp tải lên</h2>
          <p className="text-xs text-muted-foreground">Tệp đang được kiểm tra, bị từ chối hoặc gặp lỗi khi kiểm tra.</p>
        </div>
        <select value={status} onChange={e => setStatus(e.target.value)} className="h-8 rounded-md border border-border bg-background px-2.5 text-xs">
          <option value="FAILED">Tệp lỗi hoặc bị từ chối</option>
          <option value="VERIFYING">Đang kiểm tra</option>
          <option value="READY">Đã đạt</option>
          <option value="">Tất cả trạng thái</option>
        </select>
      </div>
      {note && <p role="status" className="text-xs text-muted-foreground">{note}</p>}
      {loading ? (
        <p className="text-xs text-muted-foreground">Đang tải hàng đợi kiểm duyệt...</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-muted-foreground">Không có tệp nào ở trạng thái đã chọn.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Mã tệp</th>
                <th className="py-2 pr-3">Định dạng</th>
                <th className="py-2 pr-3">Trạng thái</th>
                <th className="py-2 pr-3">Lỗi</th>
                <th className="py-2 pr-3">Kiểm tra / hết hạn</th>
                <th className="py-2">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {items.map(item => (
                <tr key={item.id}>
                  <td className="py-2 pr-3 font-mono">{item.id}</td>
                  <td className="py-2 pr-3 font-mono">{item.expectedMime}</td>
                  <td className="py-2 pr-3">
                    <span className="inline-flex items-center gap-1 font-medium">
                      {item.status === 'REJECTED' || item.errorCode ? <AlertTriangle className="size-3.5 text-destructive" /> : item.status === 'READY' ? <CheckCircle2 className="size-3.5 text-emerald-600" /> : <Clock className="size-3.5 text-amber-600" />}
                      {STATUS_NAMES[item.status] ?? item.status}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-mono text-destructive">{item.errorCode ? ERROR_NAMES[item.errorCode] ?? item.errorCode : '—'}</td>
                  <td className="py-2 font-mono text-muted-foreground">{new Date(item.verifiedAt ?? item.createdAt).toLocaleString('vi-VN')}</td>
                  <td className="whitespace-nowrap py-2">
                    {(item.status === 'REJECTED' || item.status === 'EXPIRED') && <button type="button" onClick={() => void act(item.id, 'retry')} className="mr-2 rounded border border-border px-2 py-1 hover:bg-accent">Thử lại</button>}
                    {item.status !== 'VERIFYING' && <button type="button" onClick={() => void act(item.id, 'discard')} className="rounded border border-border px-2 py-1 text-destructive hover:bg-destructive/10">Bỏ tệp</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
