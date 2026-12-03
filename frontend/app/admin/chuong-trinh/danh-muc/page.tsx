import Link from 'next/link';
import { CmsHeading, cmsAction } from '../../cms-design';
import { CategoriesManager } from './categories-manager';

export const metadata = { title: 'Danh mục chương trình — SmartGym Admin' };

export default function AdminProgramCategoriesPage() {
  return (
    <section className="space-y-6 pb-10">
      <CmsHeading
        title="Danh mục chương trình"
        description="Tạo, sửa và sắp xếp các mục nhóm lộ trình hiển thị trên trang /ke-hoach-tap."
        action={
          <Link href="/admin/lo-trinh-mau" className={cmsAction}>
            Danh sách chương trình →
          </Link>
        }
      />
      <CategoriesManager />
    </section>
  );
}
