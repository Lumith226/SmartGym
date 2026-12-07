import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { PlusCircle, Search, Filter, ArrowLeft } from 'lucide-react';
import { identifier } from '../../cms';
import { SupportEditor, SupportList } from '../../support';
import { MediaUploadQueue } from '../media-queue';
import { supportNames, supportPage, supportType } from '../../support-types';
import { CmsHeading, cmsAction, cmsInput, cmsToolbar } from '../../cms-design';

export default async function ContentPage({
  params,
  searchParams,
}: {
  params: Promise<{ type: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { type } = await params;
  if (type === 'exercise-variant') redirect('/admin/bai-tap');
  if (!supportType(type)) notFound();
  const query = await searchParams;
  const id = query.id;
  if (id !== undefined && (typeof id !== 'string' || !identifier.test(id))) notFound();

  if (id || query.tao === '1') {
    return (
      <section className="space-y-6">
        <div>
          <Link
            href={supportPage(type)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            Về danh sách {supportNames[type].toLowerCase()}
          </Link>
        </div>
        <SupportEditor key={id ?? 'new'} type={type} id={id} />
      </section>
    );
  }

  const search = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';
  const status =
    typeof query.status === 'string' && ['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(query.status)
      ? query.status
      : '';
  const cursor = typeof query.cursor === 'string' ? query.cursor : undefined;
  const kind = type === 'media' && (query.kind === 'IMAGE' || query.kind === 'VIDEO') ? query.kind : '';

  const meta = {
    'muscle-group': { title: 'Nhóm cơ', description: 'Quản lý các nhóm cơ dùng để phân loại bài tập và hiển thị trên bản đồ cơ.' },
    equipment: { title: 'Dụng cụ', description: 'Quản lý các dụng cụ dùng trong thư viện bài tập.' },
    media: { title: 'Thư viện media', description: 'Quản lý ảnh và video minh họa cho bài tập.' },
  }[type];

  return <section className="space-y-5 pb-8">
    <CmsHeading {...meta} />
    <SupportList key={JSON.stringify([type, search, status, cursor, kind])} {...{ type, search, status, cursor, kind }} filters={
      <form method="get" action={supportPage(type)} className={cmsToolbar}>
        <h2 className="mr-auto text-sm font-semibold">Danh sách {supportNames[type].toLowerCase()}</h2>
        <label className="w-60">
          <span className="sr-only">Tìm {supportNames[type].toLowerCase()}</span>
          <span className="relative block">
            <Search aria-hidden="true" className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <input type="search" name="q" maxLength={100} defaultValue={search} placeholder="Nhập tên hoặc mã…" className={cmsInput + ' pl-9'} />
          </span>
        </label>
        <label>
          <span className="sr-only">Trạng thái</span>
          <select name="status" defaultValue={status} className={cmsInput}>
            <option value="">Tất cả trạng thái</option>
            <option value="DRAFT">Bản nháp</option>
            <option value="PUBLISHED">Đã công bố</option>
            <option value="ARCHIVED">Đã lưu trữ</option>
          </select>
        </label>
        {type === 'media' && <label>
          <span className="sr-only">Loại tệp</span>
          <select name="kind" defaultValue={kind} className={cmsInput}>
            <option value="">Ảnh và video</option>
            <option value="IMAGE">Ảnh</option>
            <option value="VIDEO">Video</option>
          </select>
        </label>}
        <button type="submit" className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card px-3.5 text-xs font-semibold text-foreground hover:bg-muted transition-colors cursor-pointer">
          <Filter className="size-3.5 text-primary" /> Lọc
        </button>
        {(search || status || kind) && <Link href={supportPage(type)} className="py-2 text-xs font-mono text-primary hover:underline">Xóa bộ lọc</Link>}
        <Link href={supportPage(type) + '?tao=1'} className={cmsAction}>
          <PlusCircle aria-hidden="true" className="size-4" />
          <span>{type === 'media' ? 'Tải lên media' : type === 'equipment' ? 'Thêm dụng cụ' : 'Thêm nhóm cơ'}</span>
        </Link>
      </form>
    } />
    {type === 'media' && <MediaUploadQueue />}
  </section>;
}
