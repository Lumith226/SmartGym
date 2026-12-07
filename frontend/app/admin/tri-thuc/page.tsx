import { CmsHeading } from '../cms-design';
import { RagManager } from './rag-manager';

export const metadata = { title: 'Kho tri thức AI — SmartGym Admin' };

export default function AdminRagPage() {
  return (
    <section className="space-y-5 pb-8">
      <CmsHeading
        title="Kho tri thức Trợ lý AI (RAG)"
        description="Xem trạng thái kho tri thức của Trợ lý AI, các tài liệu nguồn và chặn trích dẫn khi cần."
      />
      <RagManager />
    </section>
  );
}
