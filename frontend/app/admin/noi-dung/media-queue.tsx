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

export function MediaUploadQueue() {
  const [items, setItems] = React.useState<UploadRow[]>([]);
  const [status, setStatus] = React.useState('FAILED');
  const [loading, setLoading] = React.useState(true);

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

  return (
    <div className={cmsPanel + ' space-y-3 p-4'}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Hàng đợi kiểm duyệt tệp tải lên (FFmpeg)</h2>
          <p className="text-xs text-muted-foreground">Theo dõi các tệp đang quét mã độc, bị từ chối định dạng hoặc lỗi kiểm tra.</p>
        </div>
        <select value={status} onChange={e => setStatus(e.target.value)} className="h-8 rounded-md border border-border bg-background px-2.5 text-xs">
          <option value="FAILED">Tệp lỗi / bị từ chối</option>
          <option value="VERIFYING">Đang quét kiểm duyệt</option>
          <option value="READY">Đã đạt kiểm duyệt</option>
          <option value="">Tất cả trạng thái</option>
        </select>
      </div>
      {loading ? (
        <p className="text-xs text-muted-foreground">Đang tải hàng đợi kiểm duyệt...</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-muted-foreground">Không có tệp nào ở trạng thái đã chọn.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Mã tải lên</th>
                <th className="py-2 pr-3">Định dạng</th>
                <th className="py-2 pr-3">Trạng thái</th>
                <th className="py-2 pr-3">Mã lỗi</th>
                <th className="py-2">Kiểm tra / hết hạn</th>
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
                      {item.status}
                    </span>
                  </td>
                  <td className="py-2 pr-3 font-mono text-destructive">{item.errorCode ?? '—'}</td>
                  <td className="py-2 font-mono text-muted-foreground">{new Date(item.verifiedAt ?? item.createdAt).toLocaleString('vi-VN')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
