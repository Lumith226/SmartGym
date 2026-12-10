import { ButtonLink, EmptyState, PAGE } from '../components/ui/page-kit';

export default function NotFound() {
  return (
    <div className={`${PAGE} py-16`}>
      <EmptyState
        title="Không tìm thấy trang"
        action={<>
          <ButtonLink href="/app" variant="primary">Về tổng quan</ButtonLink>
          <ButtonLink href="/ke-hoach-tap">Kế hoạch tập</ButtonLink>
          <ButtonLink href="/bai-tap">Thư viện bài tập</ButtonLink>
        </>}
      >
        Nội dung có thể đã được gỡ hoặc đường dẫn chưa đúng.
      </EmptyState>
    </div>
  );
}
