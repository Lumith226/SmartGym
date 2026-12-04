import { redirect } from 'next/navigation';

/** Programs moved to /ke-hoach-tap/cua-toi (ADR 0033). */
export default async function PlansPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  redirect('/ke-hoach-tap/cua-toi' + ((await searchParams).status === 'ARCHIVED' ? '?status=ARCHIVED' : ''));
}
