import { CmsHeading } from '../cms-design';
import { UserManager } from './user-manager';

export const metadata = { title: 'Quản lý người dùng — SmartGym Admin' };

export default function AdminUsersPage() {
  return (
    <section className="space-y-5 pb-8">
      <CmsHeading
        title="Quản lý người dùng"
        description="Xem danh sách tài khoản, tìm kiếm, khóa hoặc mở khóa tài khoản và phân quyền USER / ADMIN."
      />
      <UserManager />
    </section>
  );
}
