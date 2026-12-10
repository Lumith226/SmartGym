import { CmsHeading } from '../cms-design';
import { TemplatesManager } from './templates-manager';

export const metadata = { title: 'Lộ trình tập mẫu — SmartGym Admin' };

export default function AdminProgramTemplatesPage() {
  return (
    <section className="space-y-6 pb-10">
      <CmsHeading
        title="Lộ trình tập mẫu"
        description="Thiết lập các giáo án mẫu theo tuần, gán mức gợi ý cho người mới và quản lý bài tập từng ngày."
      />
      <TemplatesManager />
    </section>
  );
}
