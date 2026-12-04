import { permanentRedirect } from 'next/navigation';

/** ADR 0034: AI results now live in the log; the old Pose result page moved to Kết quả tập. */
export default function PoseResultPage() {
  permanentRedirect('/ket-qua-tap');
}
