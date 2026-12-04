import { redirect } from 'next/navigation';

/** The old one-plan editor was replaced by the weekly builder. */
export default function NewPlan() {
  redirect('/ke-hoach-tap/tu-tao');
}
