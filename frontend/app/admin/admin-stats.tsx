'use client';

import * as React from 'react';
import { Activity, AlertTriangle, Archive, BookOpen, Camera, Check, Dumbbell, Layers, PencilLine, Users, Wrench } from 'lucide-react';
import { cn } from '../../lib/utils';
import { CmsStat } from './cms-design';
import { LoadError, useCmsPage } from './cms-request';

interface OverviewStats {
  identity: { totalUsers: number; activeUsers: number; disabledUsers: number; adminUsers: number; newUsersLast7Days: number } | null;
  catalog: { total: number; published: number; drafts: number; archived: number; pendingMediaRights?: number; failedMediaUploads?: number; programTemplates?: number } | null;
  progress: { totalLogs: number; poseLogs: number; activeUsers: number; logsLast7Days: number } | null;
  pose: { totalJobs: number; succeededJobs: number; failedJobs: number; totalLiveSessions: number; activeResults: number; resultsLast7Days: number } | null;
  rag: { ready: boolean; kbVersion: string | null; sourceCount: number; tombstoneCount: number } | null;
}

const EMPTY: OverviewStats = { identity: null, catalog: null, progress: null, pose: null, rag: null };

export function AdminStatsCards({ groups, equipment, overview = false }: { groups?: number; equipment?: number; overview?: boolean }) {
  const { data, error, retry } = useCmsPage<{ total: number; published: number; drafts: number; archived: number; unpublishedChanges: number; pendingMediaRights?: number; failedMediaUploads?: number }>('/stats');
  const [sys, setSys] = React.useState<OverviewStats | null>(null);

  // Each owner serves its own statistics (T83); one failing service leaves only its card empty.
  React.useEffect(() => {
    if (!overview) return;
    let active = true;
    const load = <K extends keyof OverviewStats>(key: K, url: string, map: (json: any) => OverviewStats[K] = json => json) =>
      fetch(url, { credentials: 'same-origin', cache: 'no-store' })
        .then(res => (res.ok ? res.json() : null))
        .then(json => { if (active && json) setSys(prev => ({ ...(prev ?? EMPTY), [key]: map(json) })); })
        .catch(() => {});
    void load('identity', '/api/v1/admin/identity/stats');
    void load('progress', '/api/v1/admin/progress/stats');
    void load('pose', '/api/v1/admin/pose/stats');
    void load('rag', '/api/v1/admin/rag/status', json => ({ ready: json.ready === true, kbVersion: json.kbVersion ?? null,
      sourceCount: Array.isArray(json.sources) ? json.sources.length : 0, tombstoneCount: Array.isArray(json.tombstones) ? json.tombstones.length : 0 }));
    return () => { active = false; };
  }, [overview]);

  const poseFailRate = sys?.pose && sys.pose.totalJobs > 0
    ? `${Math.round((sys.pose.failedJobs / sys.pose.totalJobs) * 100)}%`
    : '—';
  const mediaAlerts = (data?.pendingMediaRights ?? sys?.catalog?.pendingMediaRights ?? 0) + (data?.failedMediaUploads ?? sys?.catalog?.failedMediaUploads ?? 0);

  return (
    <div className="space-y-4">
      {overview && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          <CmsStat label="Tổng người dùng" value={sys?.identity?.totalUsers ?? '—'} icon={<Users />} href="/admin/nguoi-dung" />
          <CmsStat label="Tài khoản bị khóa" value={sys?.identity?.disabledUsers ?? '—'} icon={<AlertTriangle />} tone="amber" href="/admin/nguoi-dung" />
          <CmsStat label="Nhật ký tập luyện" value={sys?.progress?.totalLogs ?? '—'} icon={<Activity />} tone="purple" />
          <CmsStat label="VIDEO (tỷ lệ lỗi)" value={sys?.pose ? `${sys.pose.totalJobs} (${poseFailRate})` : '—'} icon={<Camera />} tone="amber" href="/admin/phong-tap" />
          <CmsStat label="Phiên LIVE" value={sys?.pose?.totalLiveSessions ?? '—'} icon={<Camera />} href="/admin/phong-tap" />
          <CmsStat label="Media chờ duyệt / lỗi" value={mediaAlerts} icon={<AlertTriangle />} tone={mediaAlerts > 0 ? 'amber' : 'green'} href="/admin/noi-dung/media" />
          <CmsStat label="Trợ lý AI RAG" value={sys?.rag ? (sys.rag.ready ? `Sẵn sàng (${sys.rag.sourceCount})` : 'Gián đoạn') : '—'} icon={<BookOpen />} tone={sys?.rag?.ready ? 'green' : 'amber'} href="/admin/tri-thuc" />
        </div>
      )}
      <div className="space-y-2">
        <div className={cn('grid grid-cols-2 gap-3', overview ? 'xl:grid-cols-6 md:grid-cols-3' : 'md:grid-cols-4')}>
          <CmsStat label="Tổng bài tập" value={data?.total ?? '—'} icon={<Dumbbell />} href={overview ? '/admin/bai-tap' : undefined} />
          {overview && <CmsStat label="Đang công khai" value={data?.published ?? '—'} icon={<Check />} tone="green" href="/admin/bai-tap?status=PUBLISHED" />}
          <CmsStat label="Bản nháp" value={data?.drafts ?? '—'} icon={<PencilLine />} tone="amber" href={overview ? '/admin/bai-tap?status=DRAFT' : undefined} />
          {overview && <CmsStat label="Đã gỡ" value={data?.archived ?? '—'} icon={<Archive />} tone="purple" href="/admin/bai-tap?status=ARCHIVED" />}
          {overview && <CmsStat label="Nhóm cơ công khai" value={groups ?? '—'} icon={<Layers />} tone="purple" href="/admin/noi-dung/muscle-group" />}
          {overview && <CmsStat label="Dụng cụ công khai" value={equipment ?? '—'} icon={<Wrench />} tone="green" href="/admin/noi-dung/equipment" />}
        </div>
        {error ? <LoadError error={error} retry={retry} /> : !data && <p role="status" className="sr-only">Đang tải thống kê kho bài tập…</p>}
      </div>
    </div>
  );
}
