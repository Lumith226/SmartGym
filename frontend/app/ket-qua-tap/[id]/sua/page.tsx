import { redirect } from 'next/navigation';

// Recorded sessions are no longer editable; old links go to the result.
export default async function EditResult({ params }: { params: Promise<{ id: string }> }) {
  redirect('/ket-qua-tap/' + encodeURIComponent((await params).id));
}
