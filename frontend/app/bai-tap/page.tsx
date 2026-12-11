import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import {
  catalog,
  libraryQuery,
  type CatalogFacets,
  type CatalogParams,
  type ExerciseCard,
  type TaxonomyItem,
} from '../catalog';
import { publicMetadata } from '../catalog-public';
import { type MuscleGroup } from '../muscle-map';
import { ExerciseLibraryClient } from './exercise-library-client';
import { readExercisePoseLinks } from '../exercise-pose';
import { } from '../auth/session';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<CatalogParams> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = libraryQuery(await searchParams);
  return publicMetadata(
    query.size ? undefined : '/bai-tap',
    'Thư viện bài tập — SmartGym',
    'Tra cứu bài tập SmartGym theo nhóm cơ, loại hình, độ khó và dụng cụ, kèm hướng dẫn từng bước.',
  );
}

export default async function ExercisesDirectoryPage({ searchParams }: Props) {
  const params = await searchParams;
  const query = libraryQuery(params);
  // Drop invalid or unknown parameters from the address bar, so filter chips never show a filter
  // (e.g. ?difficulties=9) that the list is not actually applying.
  const raw = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) if (value !== undefined) raw.set(key, Array.isArray(value) ? value.join(',') : value);
  const sorted = (search: URLSearchParams) => [...search].map(([k, v]) => k + '=' + v).sort().join('&');
  if (sorted(raw) !== sorted(query)) redirect('/bai-tap' + (query.size ? '?' + query : ''));
  const apiQuery = new URLSearchParams(query);
  // Facet counts follow the active filters; paging and sort do not change them.
  const facetQuery = new URLSearchParams(query);
  for (const key of ['page', 'cursor', 'sort']) facetQuery.delete(key);
  apiQuery.set('limit', '24');

  // "Chấm bằng AI" depends on what the engine can assess, so it is sent to the catalog as a list of exercises.
  const poseLinksPromise = readExercisePoseLinks();
  if (query.has('ai')) {
    const ids = Object.keys(await poseLinksPromise).slice(0, 100).join(',') || 'none';
    for (const target of [apiQuery, facetQuery]) { target.delete('ai'); target.set('exerciseIds', ids); }
  }

  // How many exercises each "Tập ở đâu" choice would give with the other filters unchanged.
  const places = ['HOME_BODYWEIGHT', 'HOME_EQUIPMENT', 'GYM'];
  const placeCountsPromise = Promise.all(places.map(async place => {
    const target = new URLSearchParams(facetQuery);
    target.set('place', place);
    target.set('limit', '1');
    const found = await catalog('/api/v1/exercises?' + target).catch(() => undefined) as { totalCount?: number } | undefined;
    return [place, found?.totalCount ?? 0] as const;
  }));

  const dataPromise = Promise.allSettled([
    catalog('/api/v1/muscle-groups'),
    catalog('/api/v1/equipment'),
    catalog('/api/v1/exercises/facets' + (facetQuery.size ? '?' + facetQuery : '')),
    catalog('/api/v1/exercises?' + apiQuery),
    poseLinksPromise,
  ]);

  const [groupsResponse, equipmentResponse, facetsResponse, exercisesResponse, poseResponse] =
    await dataPromise;

  const groups: MuscleGroup[] =
    groupsResponse.status === 'fulfilled' && groupsResponse.value?.items
      ? groupsResponse.value.items
      : [];
  const equipment: TaxonomyItem[] =
    equipmentResponse.status === 'fulfilled' && equipmentResponse.value?.items
      ? equipmentResponse.value.items
      : [];
  const facets: CatalogFacets | undefined =
    facetsResponse.status === 'fulfilled' ? facetsResponse.value : undefined;
  const exercisesData =
    exercisesResponse.status === 'fulfilled' ? exercisesResponse.value : undefined;

  const results = exercisesData as { items: ExerciseCard[]; totalCount: number; totalPages: number; page: number; pageSize: number } | undefined;
  if (results && results.page > results.totalPages) {
    query.delete('cursor');
    if (results.totalPages === 1) query.delete('page');
    else query.set('page', String(results.totalPages));
    redirect('/bai-tap' + (query.size ? '?' + query : ''));
  }
  const totalCount = facets?.total ?? results?.totalCount ?? 0;

  return (
    <ExerciseLibraryClient
      results={results}
      muscleGroups={groups.map(g => ({ id: g.id, labelVi: g.labelVi, slug: g.id }))}
      equipmentList={equipment}
      facets={facets}
      totalCount={totalCount}
      placeCounts={Object.fromEntries(await placeCountsPromise)}
      poseLinks={poseResponse.status === 'fulfilled' ? poseResponse.value : {}}
    />
  );
}
