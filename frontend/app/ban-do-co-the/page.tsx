import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { catalog, libraryQuery, type CatalogParams } from '../catalog';
import { publicMetadata } from '../catalog-public';
import { MuscleMap, type MuscleGroup } from '../muscle-map';
import { Button } from '../../components/ui/button';
import { Card } from '../../components/ui/card';
import { AuthUnavailable, requireProfile } from '../auth/session';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<CatalogParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = libraryQuery(await searchParams);
  return publicMetadata(
    query.size ? undefined : '/ban-do-co-the',
    'SmartGym — Bản đồ cơ thể tương tác',
    'Chọn nhóm cơ trên bản đồ giải phẫu mặt trước và mặt sau để mở bài tập tương ứng.',
  );
}

export default async function BodyMapPage({ searchParams }: Props) {
  const profile = await requireProfile('/ban-do-co-the');
  if (!profile) return <AuthUnavailable retry="/ban-do-co-the" />;
  const query = libraryQuery(await searchParams);

  if (query.get('muscleGroupId') || query.get('q')) {
    redirect(`/bai-tap?${query.toString()}`);
  }

  const [groupsResponse, facets] = await Promise.all([
    catalog('/api/v1/muscle-groups').catch(() => null),
    catalog('/api/v1/exercises/facets').catch(() => undefined),
  ]);
  const groups: MuscleGroup[] | undefined = groupsResponse?.items;

  if (!groups || !groups.length) {
    return (
      <div className="mx-auto w-full max-w-[1240px] px-4 py-12 sm:px-6 lg:px-10">
        <Card className="mx-auto max-w-xl rounded-[10px] p-8 text-center">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            Đang kết nối bản đồ cơ thể
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Không thể tải danh sách nhóm cơ lúc này. Bạn có thể tải lại trang sau giây lát.
          </p>
          <div className="mt-5">
            <Button asChild className="rounded-[4px] bg-primary font-semibold text-primary-foreground hover:bg-primary/85">
              <a href="/ban-do-co-the">Tải lại</a>
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return <MuscleMap groups={groups} query={query.toString()} basePath="/bai-tap" facets={facets} />;
}

