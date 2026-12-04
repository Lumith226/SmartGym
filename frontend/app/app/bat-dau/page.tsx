import { catalog } from '../../catalog';
import { AuthUnavailable, requireProfile } from '../../auth/session';
import { OnboardingWizard } from './onboarding-wizard';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Thiết lập lộ trình cá nhân — SmartGym',
  robots: { index: false, follow: false },
};

export default async function OnboardingPage() {
  const profile = await requireProfile('/app/bat-dau');
  if (!profile) return <AuthUnavailable retry="/app/bat-dau" />;
  const templatesRes = await catalog('/api/v1/program-templates').catch(() => null);
  const programTemplates = Array.isArray(templatesRes?.items) ? templatesRes.items : [];
  return <OnboardingWizard userId={profile.id} displayName={profile.displayName} programTemplates={programTemplates} />;
}
