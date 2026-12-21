'use client';

import * as React from 'react';
import Link from 'next/link';
import { confirmDialog } from '../../../components/ui/confirm-dialog';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Check,
  Droplets,
  Dumbbell,
  Flame,
  Loader2,
  MessageSquare,
  Scale,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { cn } from '../../../lib/utils';

type GoalType = 'cut' | 'maintain' | 'bulk';
type Gender = 'male' | 'female';

interface SavedGoalResult {
  sex: Gender;
  age: number;
  heightCm: number;
  weightKg: number;
  activityFactor: number;
  goal: GoalType;
  bmi: number;
  bmiCategory: string;
  bmr: number;
  tdee: number;
  targetCalories: number;
  waterMl: number;
  recommendedTemplateId: string;
  advisory?: 'MINOR' | 'UNDERWEIGHT' | null;
  macros: { proteinGrams: number; carbsGrams: number; fatGrams: number };
}

const GOALS: {
  id: GoalType;
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ElementType;
}[] = [
  {
    id: 'cut',
    title: 'Giảm mỡ & Săn chắc',
    subtitle: 'Thâm hụt nhẹ ~400 kcal/ngày, tăng tỷ lệ đạm (35%) để giữ tối đa khối cơ.',
    badge: '-400 kcal / ngày',
    icon: Flame,
  },
  {
    id: 'maintain',
    title: 'Duy trì & Khỏe mạnh',
    subtitle: 'Cân bằng năng lượng theo TDEE, cải thiện sức bền, tư thế và thể lực tổng thể.',
    badge: 'Cân bằng TDEE',
    icon: Activity,
  },
  {
    id: 'bulk',
    title: 'Tăng cơ & Sức mạnh',
    subtitle: 'Thặng dư sạch +300 kcal/ngày kết hợp tăng tiến mức tạ để phát triển cơ bắp.',
    badge: '+300 kcal / ngày',
    icon: TrendingUp,
  },
];

const ACTIVITIES: {
  factor: number;
  title: string;
  subtitle: string;
  recLabel: string;
}[] = [
  {
    factor: 1.2,
    title: 'Mới bắt đầu / ít vận động',
    subtitle: 'Chưa tập đều đặn. Bắt đầu với bài tại nhà không cần tạ, mỗi buổi ngắn; tập 2–4 buổi một tuần tùy sức.',
    recLabel: 'Đề xuất: Tập tại nhà không cần tạ',
  },
  {
    factor: 1.375,
    title: 'Tập nhẹ (3 buổi / tuần)',
    subtitle: 'Phù hợp người bận rộn, kích hoạt toàn thân hiệu quả mỗi buổi 45 phút.',
    recLabel: 'Đề xuất: Full Body 3 ngày / tuần',
  },
  {
    factor: 1.55,
    title: 'Tập đều đặn (4 buổi / tuần)',
    subtitle: 'Chia thân trên / thân dưới luân phiên để tối ưu sức mạnh và phục hồi.',
    recLabel: 'Đề xuất: Upper / Lower 4 ngày / tuần',
  },
  {
    factor: 1.725,
    title: 'Tập cường độ cao (5–6 buổi / tuần)',
    subtitle: 'Chuyên sâu từng nhóm cơ Đẩy – Kéo – Chân dành cho mục tiêu tăng cơ tối đa.',
    recLabel: 'Gợi ý: Push / Pull / Legs khi tăng cơ; Upper / Lower với mục tiêu khác',
  },
];

const TEMPLATE_INFO: Record<string, { name: string; desc: string }> = {
  full_body: {
    name: 'Full Body 3 ngày / tuần',
    desc: 'Cân bằng sức mạnh toàn thân, xen kẽ ngày nghỉ phục hồi 48 giờ.',
  },
  upper_lower: {
    name: 'Upper / Lower 4 ngày / tuần',
    desc: 'Chia thân trên và thân dưới luân phiên giúp tối ưu phục hồi & phì đại cơ.',
  },
  push_pull_legs: {
    name: 'Push / Pull / Legs 6 ngày',
    desc: 'Phân tách nhóm cơ Đẩy, Kéo và Chân chuyên sâu cho cường độ cao.',
  },
  home_no_equip: {
    name: 'Tập tại nhà không cần tạ',
    desc: 'Bài tập trọng lượng cơ thể linh hoạt đốt mỡ và tăng sức bền không cần dụng cụ.',
  },
};

type Place = 'home_none' | 'home_weights' | 'gym';
const PLACES: [Place, string][] = [['home_none', 'Ở nhà, không dụng cụ'], ['home_weights', 'Ở nhà, có tạ'], ['gym', 'Phòng gym']];
const THIS_YEAR = new Date().getFullYear();

export function OnboardingWizard({
  displayName,
  userId,
  programTemplates = [],
}: {
  displayName: string;
  userId: string;
  programTemplates?: { id: string; title: string; subtitle?: string; recommendedTier?: string | null }[];
}) {
  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [goal, setGoal] = React.useState<GoalType>('maintain');
  const [sex, setSex] = React.useState<Gender>('male');
  const [birthYear, setBirthYear] = React.useState<number>(0);
  const [place, setPlace] = React.useState<Place>('gym');
  const age = birthYear ? THIS_YEAR - birthYear : 0;
  const [heightCm, setHeightCm] = React.useState<number>(0);
  const [weightKg, setWeightKg] = React.useState<number>(0);
  const [activityFactor, setActivityFactor] = React.useState<number>(1.55);

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<SavedGoalResult | null>(null);

  const saveActive = React.useRef(false);
  const [loaded, setLoaded] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Partial<Record<'age' | 'height' | 'weight', string>>>({});
  React.useEffect(() => {
    let active = true;
    fetch('/api/v1/progress/metrics/goal', {cache: 'no-store'}).then(r => r.ok ? r.json() : null).then(data => {
      if (!active) return;
      let value = data?.goal;
      try { value = JSON.parse(sessionStorage.getItem('smartgym:setup:' + userId) || 'null') || value; } catch {}
      if (value) { setGoal(value.goal); setSex(value.sex); setBirthYear(value.birthYear || (value.age ? THIS_YEAR - value.age : 0)); if (value.trainingPlace) setPlace(value.trainingPlace); setHeightCm(value.heightCm); setWeightKg(value.weightKg); setActivityFactor(value.activityFactor); }
      setLoaded(true);
    }).catch(() => { if(active) setLoaded(true); });
    return () => { active = false; };
  }, [userId]);
  React.useEffect(() => {
    if (!loaded || step === 4) return;
    try { sessionStorage.setItem('smartgym:setup:' + userId, JSON.stringify({goal,sex,birthYear,trainingPlace: place,heightCm,weightKg,activityFactor})); } catch {}
  }, [loaded,goal,sex,birthYear,place,heightCm,weightKg,activityFactor,step,userId]);
  React.useEffect(() => {
    window.scrollTo(0,0);
    document.querySelector('h1')?.focus();
  }, [step, loaded]);
  function validateMetrics() {
    const next: Partial<Record<'age' | 'height' | 'weight', string>> = {};
    if (!Number.isInteger(age) || age < 12 || age > 100) next.age = `Nhập năm sinh từ ${THIS_YEAR - 100} đến ${THIS_YEAR - 12}.`;
    if (!Number.isFinite(heightCm) || heightCm < 100 || heightCm > 250) next.height = 'Nhập chiều cao từ 100 đến 250 cm.';
    if (!Number.isFinite(weightKg) || weightKg < 25 || weightKg > 250) next.weight = 'Nhập cân nặng từ 25 đến 250 kg.';
    setFieldErrors(next);
    const first = (['age', 'height', 'weight'] as const).find(k => next[k]);
    if (first) document.getElementById('metric-' + first)?.focus();
    return !first;
  }
  const safeH = Math.max(100, Math.min(250, heightCm || 170)) / 100;
  const safeW = Math.max(25, Math.min(250, weightKg || 65));
  const liveBmi = +(safeW / (safeH * safeH)).toFixed(1);
  const liveBmiLabel = age && age < 18 ? 'Dưới 18 tuổi, không xếp loại' :
    liveBmi < 18.5 ? 'Thiếu cân' : liveBmi < 25 ? 'Cân đối' : liveBmi < 30 ? 'Thừa cân' : 'Béo phì';

  async function skipOnboarding() {
    if (step < 4) {
      const ok = await confirmDialog({
        title: 'Rời khỏi phần thiết lập?',
        description: 'Dữ liệu nháp vẫn được giữ lại trong phiên trình duyệt này.',
        confirmLabel: 'Rời thiết lập',
        cancelLabel: 'Tiếp tục',
      });
      if (!ok) return;
    }
    try {
      if (step < 4) window.localStorage.setItem('smartgym_onboarding_skipped', '1');
    } catch {}
    window.location.replace('/app');
  }

  async function finishAndSave() {
    if (!validateMetrics() || saveActive.current) return;
    saveActive.current = true;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/progress/metrics/goal', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({
          sex,
          birthYear,
          trainingPlace: place,
          heightCm,
          weightKg,
          activityFactor,
          goal,
          notes: 'Thiết lập mục tiêu ban đầu',
        }),
      });
      if (!res.ok) {
        setError('Không thể lưu chỉ số lúc này. Vui lòng kiểm tra thông số và thử lại.');
        return;
      }
      const data = await res.json();
      if (data?.goal) {
        setResult(data.goal);
        try {
          window.localStorage.removeItem('smartgym_onboarding_skipped');
        } catch {}
        try { sessionStorage.removeItem('smartgym:setup:' + userId); } catch {}
        setStep(4);
      } else {
        setError('Phản hồi không hợp lệ từ hệ thống.');
      }
    } catch {
      setError('Mất kết nối tới dịch vụ Tiến độ. Hãy thử lại.');
    } finally {
      saveActive.current = false;
      setSaving(false);
    }
  }

  // The Q&A answers from its knowledge base, which has no meal plans or personal calorie models
  // (it refuses those); offer a question it can answer for someone just starting.
  const aiMenuHref = '/hoi-dap?' + new URLSearchParams({ prompt: 'Người mới tập nên tập mấy buổi một tuần?' }).toString();

  const liveTemplate = result
    ? programTemplates.find(t => t.recommendedTier === result.recommendedTemplateId) ??
      programTemplates.find(t => t.id === result.recommendedTemplateId)
    : undefined;
  const fallbackInfo = result ? TEMPLATE_INFO[result.recommendedTemplateId] ?? TEMPLATE_INFO.full_body : TEMPLATE_INFO.full_body;
  const recInfo = {
    name: liveTemplate?.title ?? fallbackInfo.name,
    desc: liveTemplate?.subtitle || fallbackInfo.desc,
  };

  if (!loaded) return <p role="status" className="p-8">Đang tải mục tiêu đã lưu…</p>;
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* TOP BAR */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-primary tabular-nums text-sm font-black text-primary-foreground">
              SG
            </span>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight">SmartGym</span>
              <span className="block text-xs text-muted-foreground">
                Bước {step} / 4
              </span>
            </div>
          </div>

          {/* 4-segment progress indicator */}
          <div className="hidden flex-1 max-w-xs items-center gap-1.5 sm:flex" role="progressbar" aria-label="Tiến trình thiết lập" aria-valuemin={1} aria-valuemax={4} aria-valuenow={step} aria-valuetext={`Bước ${step} trên 4`}>
            {[1, 2, 3, 4].map(n => (
              <div
                key={n}
                className={cn(
                  'h-1.5 flex-1 transition-colors',
                  n <= step ? 'bg-primary' : 'bg-muted',
                )}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={skipOnboarding}
            className="-mr-3 inline-flex min-h-11 cursor-pointer items-center px-3 text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            {step === 4 ? 'Về tổng quan' : 'Bỏ qua'}
          </button>
        </div>
      </header>

      {/* CENTERED WIZARD STAGE */}
      <div className="flex flex-1 items-center justify-center px-5 py-10">
        <div className="w-full max-w-2xl space-y-8">
          {/* ─── STEP 1: GOAL ─── */}
          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-2 text-center">
                <span className="inline-flex items-center gap-1.5 bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-ink dark:text-primary-ink">
                  <Target size={12} /> Xin chào, {displayName}
                </span>
                <h1 tabIndex={-1} className="outline-none focus:outline-none font-display text-3xl font-black tracking-[-0.02em] text-balance sm:text-4xl">
                  Mục tiêu luyện tập chính của bạn là gì?
                </h1>
                <p className="text-sm text-muted-foreground">
                  SmartGym sẽ tính lượng Calo, Macro và đề xuất kế hoạch tập phù hợp nhất cho riêng bạn.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {GOALS.map(item => {
                  const Icon = item.icon;
                  const active = goal === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={goal === item.id}
                      aria-label={`${item.title}: ${item.subtitle}`}
                      onClick={() => setGoal(item.id)}
                      className={cn(
                        'flex w-full cursor-pointer items-start gap-4 rounded-none border p-5 text-left transition-all',
                        active
                          ? 'border-primary bg-primary/10 ring-1 ring-primary'
                          : 'border-border bg-card hover:border-foreground/30',
                      )}
                    >
                      <div
                        className={cn(
                          'flex h-11 w-11 shrink-0 items-center justify-center rounded-none',
                          active ? 'bg-primary text-primary-foreground' : 'bg-muted text-foreground',
                        )}
                      >
                        <Icon size={20} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-base font-bold text-foreground">{item.title}</span>
                          <span className="rounded bg-background/80 px-2 py-0.5 tabular-nums text-[12px] font-semibold text-muted-foreground">
                            {item.badge}
                          </span>
                        </div>
                        <p className="text-xs leading-relaxed text-muted-foreground">{item.subtitle}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setStep(2)}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-none bg-primary px-7 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/85"
                >
                  <span>Tiếp tục</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* ─── STEP 2: BODY METRICS ─── */}
          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-2 text-center">
                <span className="inline-flex items-center gap-1.5 bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-ink dark:text-primary-ink">
                  <Scale size={12} /> Chỉ số cơ thể
                </span>
                <h1 tabIndex={-1} className="outline-none focus:outline-none font-display text-3xl font-black tracking-[-0.02em] text-balance sm:text-4xl">
                  Cho SmartGym biết thông số của bạn
                </h1>
                <p className="text-sm text-muted-foreground">
                  Dùng công thức Mifflin-St Jeor để ước tính BMR và TDEE.
                </p>
              </div>

              <div className="space-y-5 rounded-none border border-border bg-card p-6">
                {/* Gender */}
                <div className="space-y-2">
                  <span className="block text-sm font-semibold text-foreground">
                    Giới tính sinh học
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    {([
                      ['male', 'Nam'],
                      ['female', 'Nữ'],
                    ] as const).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        aria-pressed={sex === val}
                        onClick={() => setSex(val)}
                        className={cn(
                          'h-12 cursor-pointer rounded-none border text-sm font-bold transition-all',
                          sex === val
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background text-foreground hover:border-foreground/30',
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Numeric inputs */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <label className="space-y-1.5">
                    <span className="block text-sm font-semibold text-foreground">
                      Năm sinh
                    </span>
                    <input
                      type="number"
                      min={THIS_YEAR - 100}
                      max={THIS_YEAR - 12}
                      id="metric-age"
                      inputMode="numeric"
                      value={birthYear || ''}
                      onChange={e => { setBirthYear(Number(e.target.value)); if (fieldErrors.age) setFieldErrors(f => ({ ...f, age: undefined })); }}
                      aria-invalid={fieldErrors.age ? true : undefined}
                      aria-describedby={fieldErrors.age ? 'metric-age-error' : undefined}
                      className={cn('h-12 w-full rounded-none border bg-background px-4 tabular-nums text-lg font-bold text-foreground focus:border-primary focus:outline-none', fieldErrors.age ? 'border-destructive' : 'border-border')}
                    />
                    {fieldErrors.age && <span id="metric-age-error" className="block text-xs text-destructive">{fieldErrors.age}</span>}
                  </label>

                  <label className="space-y-1.5">
                    <span className="block text-sm font-semibold text-foreground">
                      Chiều cao (cm)
                    </span>
                    <input
                      type="number"
                      min={100}
                      max={250}
                      id="metric-height"
                      inputMode="decimal"
                      value={heightCm || ''}
                      onChange={e => { setHeightCm(Number(e.target.value)); if (fieldErrors.height) setFieldErrors(f => ({ ...f, height: undefined })); }}
                      aria-invalid={fieldErrors.height ? true : undefined}
                      aria-describedby={fieldErrors.height ? 'metric-height-error' : undefined}
                      className={cn('h-12 w-full rounded-none border bg-background px-4 tabular-nums text-lg font-bold text-foreground focus:border-primary focus:outline-none', fieldErrors.height ? 'border-destructive' : 'border-border')}
                    />
                    {fieldErrors.height && <span id="metric-height-error" className="block text-xs text-destructive">{fieldErrors.height}</span>}
                  </label>

                  <label className="space-y-1.5">
                    <span className="block text-sm font-semibold text-foreground">
                      Cân nặng (kg)
                    </span>
                    <input
                      type="number"
                      min={25}
                      max={250}
                      step="0.5"
                      id="metric-weight"
                      inputMode="decimal"
                      value={weightKg || ''}
                      onChange={e => { setWeightKg(Number(e.target.value)); if (fieldErrors.weight) setFieldErrors(f => ({ ...f, weight: undefined })); }}
                      aria-invalid={fieldErrors.weight ? true : undefined}
                      aria-describedby={fieldErrors.weight ? 'metric-weight-error' : undefined}
                      className={cn('h-12 w-full rounded-none border bg-background px-4 tabular-nums text-lg font-bold text-foreground focus:border-primary focus:outline-none', fieldErrors.weight ? 'border-destructive' : 'border-border')}
                    />
                    {fieldErrors.weight && <span id="metric-weight-error" className="block text-xs text-destructive">{fieldErrors.weight}</span>}
                  </label>
                </div>

                {/* Live BMI indicator */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-none border border-border/80 bg-muted/40 px-4 py-3 text-xs">
                  <span className="text-muted-foreground">Chỉ số BMI ước tính:</span>
                  <span className="tabular-nums text-sm font-bold text-foreground">
                    {heightCm >= 100 && weightKg >= 25 ? liveBmi : '—'} · <span className="text-primary-ink dark:text-primary-ink">{heightCm >= 100 && weightKg >= 25 ? liveBmiLabel : 'Nhập thông số hợp lệ'}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-none border border-border px-5 text-sm font-semibold text-foreground hover:bg-muted"
                >
                  <ArrowLeft size={16} />
                  <span>Quay lại</span>
                </button>
                <button
                  type="button"
                  onClick={() => { if (validateMetrics()) setStep(3); }}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-none bg-primary px-7 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/85"
                >
                  <span>Tiếp tục</span>
                  <ArrowRight size={16} />
                </button>
              </div>
            </div>
          )}

          {/* ─── STEP 3: ACTIVITY & FREQUENCY ─── */}
          {step === 3 && (
            <div className="space-y-6">
              <div className="space-y-2 text-center">
                <span className="inline-flex items-center gap-1.5 bg-primary/15 px-3 py-1 text-xs font-semibold text-primary-ink dark:text-primary-ink">
                  <Dumbbell size={12} /> Tần suất luyện tập
                </span>
                <h1 tabIndex={-1} className="outline-none focus:outline-none font-display text-3xl font-black tracking-[-0.02em] text-balance sm:text-4xl">
                  Bạn dự định tập bao nhiêu buổi / tuần?
                </h1>
                <p className="text-sm text-muted-foreground">
                  Giúp hệ thống tính đúng TDEE và chọn kế hoạch tập mẫu khớp nhất với lịch sinh hoạt của bạn.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {ACTIVITIES.map(item => {
                  const active = activityFactor === item.factor;
                  return (
                    <button
                      key={item.factor}
                      type="button"
                      aria-pressed={activityFactor === item.factor}
                      aria-label={item.title}
                      disabled={saving}
                      onClick={() => setActivityFactor(item.factor)}
                      className={cn(
                        'flex w-full cursor-pointer items-start justify-between gap-4 rounded-none border p-4 text-left transition-all',
                        active
                          ? 'border-primary bg-primary/10 ring-1 ring-primary'
                          : 'border-border bg-card hover:border-foreground/30',
                      )}
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                        <p className="tabular-nums text-[12px] font-semibold text-primary-ink dark:text-primary-ink">
                          {item.recLabel}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                          active
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-background',
                        )}
                      >
                        {active && <Check size={14} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>

              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold text-foreground">Bạn tập ở đâu?</legend>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {PLACES.map(([value, label]) => (
                    <button key={value} type="button" aria-pressed={place === value} onClick={() => setPlace(value)}
                      className={cn('min-h-12 cursor-pointer rounded-none border px-3 text-sm font-bold', place === value ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card text-foreground hover:border-foreground/30')}>
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>

              {error && (
                <p role="alert" className="rounded-none border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => setStep(2)}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-none border border-border px-5 text-sm font-semibold text-foreground hover:bg-muted"
                >
                  <ArrowLeft size={16} />
                  <span>Quay lại</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void finishAndSave()}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-none bg-primary px-7 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary/85 disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Đang lưu mục tiêu...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      <span>Lưu mục tiêu & xem gợi ý</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* ─── STEP 4: PERSONALIZED BLUEPRINT ─── */}
          {step === 4 && result && (
            <div className="space-y-6">
              <div className="space-y-2 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-600 dark:text-emerald-400">
                  <Check size={24} strokeWidth={3} />
                </div>
                <h1 tabIndex={-1} className="outline-none focus:outline-none font-display text-3xl font-black tracking-[-0.02em] text-balance sm:text-4xl">
                  Đã lưu mục tiêu của bạn!
                </h1>
                <p className="text-sm text-muted-foreground">
                  Thông số đã được lưu vào tài khoản. Bạn có thể xem giáo án đề xuất và đặt lịch tập ở bước tiếp theo.
                </p>
              </div>

              {result.advisory && (
                <p role="status" className="rounded-none border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-foreground">
                  {result.advisory === 'MINOR'
                    ? 'Bạn dưới 18 tuổi nên SmartGym không tính calo mục tiêu hay xếp loại BMI. Hãy hỏi người lớn hoặc bác sĩ về chế độ ăn.'
                    : 'BMI của bạn đang dưới 18,5 nên SmartGym không đặt mục tiêu giảm mỡ.'}
                </p>
              )}

              {/* BLUEPRINT CARD */}
              <div className="space-y-5 rounded-none border border-primary/50 bg-card p-6">
                {result.advisory !== 'MINOR' && <><div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-none border border-border bg-background p-3.5 text-center">
                    <span className="block text-xs text-muted-foreground">Calo mục tiêu</span>
                    <span className="mt-1 block font-display tabular-nums text-2xl font-black text-primary-ink dark:text-primary-ink">
                      {result.targetCalories}
                    </span>
                    <span className="text-[12px] text-muted-foreground">kcal / ngày</span>
                  </div>
                  <div className="rounded-none border border-border bg-background p-3.5 text-center">
                    <span className="block text-xs text-muted-foreground">TDEE</span>
                    <span className="mt-1 block font-display tabular-nums text-2xl font-black text-foreground">{result.tdee}</span>
                    <span className="text-[12px] text-muted-foreground">BMR {result.bmr}</span>
                  </div>
                  <div className="rounded-none border border-border bg-background p-3.5 text-center">
                    <span className="block text-xs text-muted-foreground">BMI</span>
                    <span className="mt-1 block font-display tabular-nums text-2xl font-black text-foreground">{String(result.bmi).replace(".", ",")}</span>
                    <span className="text-[12px] text-muted-foreground">{String(result.weightKg).replace(".", ",")} kg</span>
                  </div>
                  <div className="rounded-none border border-border bg-background p-3.5 text-center">
                    <span className="block text-xs text-muted-foreground">Nước uống</span>
                    <span className="mt-1 flex items-center justify-center gap-1 font-display tabular-nums text-2xl font-black text-foreground">
                      <Droplets size={15} /> {result.waterMl}
                    </span>
                    <span className="text-[12px] text-muted-foreground">ml / ngày</span>
                  </div>
                </div>

                {/* Macro breakdown */}
                <div className="grid grid-cols-3 gap-2 rounded-none bg-muted/40 p-3.5 text-center tabular-nums text-xs">
                  <div>
                    <span className="block text-muted-foreground">Đạm (Protein)</span>
                    <strong className="text-base text-foreground">{result.macros.proteinGrams}g</strong>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Tinh bột (Carbs)</span>
                    <strong className="text-base text-foreground">{result.macros.carbsGrams}g</strong>
                  </div>
                  <div>
                    <span className="block text-muted-foreground">Chất béo (Fat)</span>
                    <strong className="text-base text-foreground">{result.macros.fatGrams}g</strong>
                  </div>
                </div>

                </>}

                {/* Recommended template */}
                <div className="rounded-none border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    KẾ HOẠCH TẬP ĐỀ XUẤT DÀNH CHO BẠN
                  </span>
                  <h2 className="mt-1 text-base font-bold text-foreground">{recInfo.name}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{recInfo.desc}</p>
                </div>
              </div>

              {/* 3 CLEAR NEXT ACTIONS */}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Link
                  href={liveTemplate ? `/ke-hoach-tap/${encodeURIComponent(liveTemplate.id)}` : '/ke-hoach-tap'}
                  className="inline-flex min-h-12 shrink-0 sm:flex-1 items-center justify-center gap-2 rounded-none bg-primary px-5 text-sm font-bold text-primary-foreground no-underline transition-colors hover:bg-primary/85"
                >
                  <Dumbbell size={16} />
                  <span>Bắt đầu kế hoạch đề xuất</span>
                  <ArrowRight size={15} />
                </Link>
                <Link
                  href={aiMenuHref}
                  className="inline-flex min-h-12 shrink-0 sm:flex-1 items-center justify-center gap-2 rounded-none border border-border bg-card px-5 text-sm font-semibold text-foreground no-underline transition-colors hover:bg-muted"
                >
                  <MessageSquare size={15} />
                  <span>Hỏi AI cách bắt đầu tập</span>
                </Link>
              </div>
              <div className="text-center">
                <Link
                  href="/app"
                  className="text-xs font-semibold text-muted-foreground underline hover:text-foreground"
                >
                  Vào trang Tổng quan
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
