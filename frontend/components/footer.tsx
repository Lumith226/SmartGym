import Link from 'next/link';

const COLUMNS = [
  { title: 'Tập luyện', links: [['/ke-hoach-tap', 'Kế hoạch mẫu'], ['/ke-hoach-tap/cua-toi', 'Kế hoạch của tôi'], ['/app/lich', 'Lịch tập'], ['/app/tap-ai', 'Phòng tập AI']] },
  { title: 'Khám phá', links: [['/bai-tap', 'Thư viện bài tập'], ['/ban-do-co-the', 'Bản đồ cơ thể'], ['/cong-cu', 'Công cụ'], ['/hoi-dap', 'Hỏi đáp']] },
  { title: 'Theo dõi', links: [['/app', 'Tổng quan'], ['/ket-qua-tap', 'Kết quả tập'], ['/app/tien-do', 'Tiến độ']] },
  { title: 'Tài khoản', links: [['/app/ho-so', 'Hồ sơ'], ['/app/cai-dat/thong-bao', 'Cài đặt thông báo']] },
] as const;

export function Footer() {
  return (
    <footer className="mt-[10px]">
      <div className="mx-auto w-full max-w-(--content-max) bg-card p-2.5">
        <div className="grid grid-cols-2 gap-[10px] md:grid-cols-4">
          {COLUMNS.map(column => (
            <nav key={column.title} aria-label={column.title} className="bg-muted px-5 py-4">
              <h2 className="mb-1 text-2xl leading-tight font-bold text-foreground">{column.title}</h2>
              <ul className="divide-y divide-border">
                {column.links.map(([href, label]) => (
                  <li key={href}><Link href={href} className="block py-1.5 text-[17px] text-foreground no-underline hover:text-primary-ink">{label}</Link></li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap justify-center gap-x-3 bg-muted px-3 py-3 text-center text-sm text-muted-foreground">
        <p>SmartGym: thư viện bài tập, kế hoạch tập và phòng tập AI.</p>
        <p>© 2026 SmartGym Web</p>
      </div>
    </footer>
  );
}
