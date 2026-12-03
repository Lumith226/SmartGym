import type { Metadata } from 'next';
import { catalog } from '../catalog';
import { publicMetadata } from '../catalog-public';
import { FitnessTools } from '../../components/fitness-tools';
import { AuthUnavailable, requireProfile } from '../auth/session';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  return publicMetadata(
    '/cong-cu',
    'Công cụ BMI & Calories Macro Tracker — SmartGym',
    'Công cụ tính chỉ số khối cơ thể BMI, lượng calo tiêu hao TDEE/BMR và nhật ký theo dõi Macro dinh dưỡng hàng ngày.',
  );
}

export default async function ToolsHubPage() {
  const profile = await requireProfile('/cong-cu');
  if (!profile) return <AuthUnavailable retry="/cong-cu" />;
  const templatesRes = await catalog('/api/v1/program-templates').catch(() => null);
  const programTemplates = Array.isArray(templatesRes?.items) ? templatesRes.items : [];
  return <FitnessTools programTemplates={programTemplates} />;
}
