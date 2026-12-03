import { CmsHeading } from '../cms-design';
import { RagManager } from './rag-manager';

export const metadata = { title: 'Kho tri thức AI — SmartGym Admin' };

export default function AdminRagPage() {
  return (
    <section className="space-y-5 pb-8">
      <CmsHeading
        title="Kho tri thức Trợ lý AI (RAG)"
        description="Giám sát trạng thái chỉ mục tìm kiếm lai (Vector + BM25), danh sách tài liệu nguồn và kiểm soát thu hồi trích dẫn (Tombstone) trên Redis."
      />
      <RagManager />
    </section>
  );
}
