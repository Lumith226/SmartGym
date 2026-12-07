import { EditorWithTaxonomy } from '../../taxonomy';
export default async function NewExercise({ searchParams }: { searchParams: Promise<{ from?: string }> }) {
  const { from } = await searchParams;
  return <EditorWithTaxonomy copyFrom={typeof from === 'string' && /^[a-z][a-z0-9_]{0,79}$/.test(from) ? from : undefined} />;
}
