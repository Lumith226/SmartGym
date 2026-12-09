import { ButtonLink, EmptyState, PAGE } from '../../components/ui/page-kit';

export default function NotFound() {
  return (
    <div className={`${PAGE} py-16`}>
      <EmptyState title="Không tìm thấy bài tập" action={<ButtonLink href="/bai-tap" variant="primary">Trở về thư viện</ButtonLink>}>
        Bài tập có thể đã được gỡ hoặc đường dẫn chưa đúng.
      </EmptyState>
    </div>
  );
}
