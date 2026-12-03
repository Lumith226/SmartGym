'use client';

import * as React from 'react';
import Link from 'next/link';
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
    title: 'Mới bắt đầu / Tập tại nhà không tạ',
    subtitle: 'Ít vận động hoặc muốn khởi động nhẹ nhàng 3–4 buổi/tuần ngay tại nhà.',
    recLabel: 'Đề xuất: Tập tại nhà không cần tạ',
  },
  {
    factor: 1.375,
    title: 'Tập nhẹ (1–3 buổi / tuần)',
    subtitle: 'Phù hợp người bận rộn, kích hoạt toàn thân hiệu quả mỗi buổi 45 phút.',
    recLabel: 'Đề xuất: Full Body 3 ngày / tuần',
  },
  {
    factor: 1.55,
    title: 'Tập đều đặn (3–5 buổi / tuần)',
    subtitle: 'Chia thân trên / thân dưới luân phiên để tối ưu sức mạnh và phục hồi.',
    recLabel: 'Đề xuất: Upper / Lower 4 ngày / tuần',
  },
  {
    factor: 1.725,
    title: 'Tập cường độ cao (5–6 buổi / tuần)',
    subtitle: 'Chuyên sâu từng nhóm cơ Đẩy – Kéo – Chân dành cho mục tiêu tăng cơ tối đa.',
    recLabel: 'Đề xuất: Push / Pull / Legs 6 ngày',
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

export function OnboardingWizard({
  displayName,
  programTemplates = [],
}: {
  displayName: string;
  programTemplates?: { id: string; title: string; subtitle?: string; recommendedTier?: string | null }[];
}) {
  const [step, setStep] = React.useState<1 | 2 | 3 | 4>(1);
  const [goal, setGoal] = React.useState<GoalType>('maintain');
  const [sex, setSex] = React.useState<Gender>('male');
  const [age, setAge] = React.useState<number>(24);
  const [heightCm, setHeightCm] = React.useState<number>(172);
  const [weightKg, setWeightKg] = React.useState<number>(68);
  const [activityFactor, setActivityFactor] = React.useState<number>(1.55);

  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<SavedGoalResult | null>(null);

  const safeH = Math.max(100, Math.min(250, heightCm || 170)) / 100;
  const safeW = Math.max(25, Math.min(250, weightKg || 65));
  const liveBmi = +(safeW / (safeH * safeH)).toFixed(1);
  const liveBmiLabel =
    liveBmi < 18.5 ? 'Thiếu cân' : liveBmi < 25 ? 'Cân đối' : liveBmi < 30 ? 'Thừa cân' : 'Béo phì';

  function skipOnboarding() {
    try {
      window.localStorage.setItem('smartgym_onboarding_skipped', '1');
    } catch {}
    window.location.replace('/app');
  }

  async function finishAndSave() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/v1/progress/metrics/goal', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({
          sex,
          age: Math.max(12, Math.min(100, age)),
          heightCm: Math.max(100, Math.min(250, heightCm)),
          weightKg: Math.max(25, Math.min(250, weightKg)),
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
        setStep(4);
      } else {
        setError('Phản hồi không hợp lệ từ hệ thống.');
      }
    } catch {
      setError('Mất kết nối tới dịch vụ Tiến độ. Hãy thử lại.');
    } finally {
      setSaving(false);
    }
  }

  const goalLabelVi =
    goal === 'cut' ? 'Giảm mỡ' : goal === 'bulk' ? 'Tăng cơ' : 'Duy trì cân nặng';

  const aiMenuHref = result
    ? '/hoi-dap?' +
      new URLSearchParams({
        prompt: `Hồ sơ cơ thể của tôi: ${result.sex === 'male' ? 'Nam' : 'Nữ'}, ${result.age} tuổi, cao ${result.heightCm}cm, nặng ${result.weightKg}kg (BMI ${result.bmi}, TDEE ${result.tdee} kcal). Mục tiêu: ${goalLabelVi} với ${result.targetCalories} kcal/ngày (${result.macros.proteinGrams}g đạm, ${result.macros.carbsGrams}g tinh bột, ${result.macros.fatGrams}g chất béo, ${result.waterMl}ml nước).\nHãy lập giúp tôi thực đơn 1 ngày bằng các món ăn Việt Nam phổ biến khớp sát mục tiêu này và lời khuyên cho tuần tập đầu tiên.`,
      }).toString()
    : '/hoi-dap';

  const liveTemplate = result
    ? programTemplates.find(t => t.recommendedTier === result.recommendedTemplateId) ??
      programTemplates.find(t => t.id === result.recommendedTemplateId)
    : undefined;
  const fallbackInfo = result ? TEMPLATE_INFO[result.recommendedTemplateId] ?? TEMPLATE_INFO.full_body : TEMPLATE_INFO.full_body;
  const recInfo = {
    name: liveTemplate?.title ?? fallbackInfo.name,
    desc: liveTemplate?.subtitle || fallbackInfo.desc,
  };

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* TOP BAR */}
      <header className="border-b border-border bg-card/80 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-[4px] bg-[#fcc100] font-mono text-sm font-black text-black">
              SG
            </span>
            <div className="leading-tight">
              <span className="block text-sm font-bold tracking-tight">SmartGym</span>
              <span className="block font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                Bước {step} / 4
              </span>
            </div>
          </div>

          {/* 4-segment progress indicator */}
          <div className="hidden flex-1 max-w-xs items-center gap-1.5 sm:flex" aria-hidden="true">
            {[1, 2, 3, 4].map(n => (
              <div
                key={n}
                className={cn(
                  'h-1.5 flex-1 rounded-full transition-colors',
                  n <= step ? 'bg-[#fcc100]' : 'bg-muted',
                )}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={skipOnboarding}
            className="cursor-pointer text-xs font-semibold text-muted-foreground hover:text-foreground"
          >
            Bỏ qua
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
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fcc100]/15 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                  <Target size={12} /> Xin chào, {displayName}
                </span>
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                  Mục tiêu luyện tập chính của bạn là gì?
                </h1>
                <p className="text-sm text-muted-foreground">
                  SmartGym sẽ tính lượng Calo, Macro và đề xuất lộ trình tập phù hợp nhất cho riêng bạn.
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
                      onClick={() => setGoal(item.id)}
                      className={cn(
                        'flex w-full cursor-pointer items-start gap-4 rounded-xl border p-5 text-left transition-all',
                        active
                          ? 'border-[#fcc100] bg-[#fcc100]/10 ring-1 ring-[#fcc100]'
                          : 'border-border bg-card hover:border-foreground/30',
                      )}
                    >
                      <div
                        className={cn(
                          'flex h-11 w-11 shrink-0 items-center justify-center rounded-lg',
                          active ? 'bg-[#fcc100] text-black' : 'bg-muted text-foreground',
                        )}
                      >
                        <Icon size={20} />
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-base font-bold text-foreground">{item.title}</span>
                          <span className="rounded bg-background/80 px-2 py-0.5 font-mono text-[11px] font-semibold text-muted-foreground">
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
                  onClick={() => setStep(2)}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#fcc100] px-7 text-sm font-bold text-black transition-colors hover:bg-[#ffd429]"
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
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fcc100]/15 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                  <Scale size={12} /> Chỉ số cơ thể
                </span>
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                  Cho SmartGym biết thông số của bạn
                </h1>
                <p className="text-sm text-muted-foreground">
                  Dùng công thức Mifflin-St Jeor chuẩn y khoa để tính chính xác BMR và TDEE.
                </p>
              </div>

              <div className="space-y-5 rounded-2xl border border-border bg-card p-6">
                {/* Gender */}
                <div className="space-y-2">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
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
                        onClick={() => setSex(val)}
                        className={cn(
                          'h-12 cursor-pointer rounded-xl border text-sm font-bold transition-all',
                          sex === val
                            ? 'border-[#fcc100] bg-[#fcc100] text-black'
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
                    <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Tuổi
                    </span>
                    <input
                      type="number"
                      min={12}
                      max={100}
                      value={age}
                      onChange={e => setAge(Number(e.target.value))}
                      className="h-12 w-full rounded-xl border border-border bg-background px-4 font-mono text-lg font-bold text-foreground focus:border-[#fcc100] focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Chiều cao (cm)
                    </span>
                    <input
                      type="number"
                      min={100}
                      max={250}
                      value={heightCm}
                      onChange={e => setHeightCm(Number(e.target.value))}
                      className="h-12 w-full rounded-xl border border-border bg-background px-4 font-mono text-lg font-bold text-foreground focus:border-[#fcc100] focus:outline-none"
                    />
                  </label>

                  <label className="space-y-1.5">
                    <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Cân nặng (kg)
                    </span>
                    <input
                      type="number"
                      min={25}
                      max={250}
                      step="0.5"
                      value={weightKg}
                      onChange={e => setWeightKg(Number(e.target.value))}
                      className="h-12 w-full rounded-xl border border-border bg-background px-4 font-mono text-lg font-bold text-foreground focus:border-[#fcc100] focus:outline-none"
                    />
                  </label>
                </div>

                {/* Live BMI indicator */}
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-muted/40 px-4 py-3 text-xs">
                  <span className="text-muted-foreground">Chỉ số BMI ước tính:</span>
                  <span className="font-mono text-sm font-bold text-foreground">
                    {liveBmi} · <span className="text-[#9c7200] dark:text-[#fcc100]">{liveBmiLabel}</span>
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold text-foreground hover:bg-muted"
                >
                  <ArrowLeft size={16} />
                  <span>Quay lại</span>
                </button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#fcc100] px-7 text-sm font-bold text-black transition-colors hover:bg-[#ffd429]"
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
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fcc100]/15 px-3 py-1 font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                  <Dumbbell size={12} /> Tần suất luyện tập
                </span>
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                  Bạn dự định tập bao nhiêu buổi / tuần?
                </h1>
                <p className="text-sm text-muted-foreground">
                  Giúp hệ thống tính đúng TDEE và chọn lộ trình tập mẫu khớp nhất với lịch sinh hoạt của bạn.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {ACTIVITIES.map(item => {
                  const active = activityFactor === item.factor;
                  return (
                    <button
                      key={item.factor}
                      type="button"
                      onClick={() => setActivityFactor(item.factor)}
                      className={cn(
                        'flex w-full cursor-pointer items-start justify-between gap-4 rounded-xl border p-4 text-left transition-all',
                        active
                          ? 'border-[#fcc100] bg-[#fcc100]/10 ring-1 ring-[#fcc100]'
                          : 'border-border bg-card hover:border-foreground/30',
                      )}
                    >
                      <div className="space-y-1">
                        <p className="text-sm font-bold text-foreground">{item.title}</p>
                        <p className="text-xs text-muted-foreground">{item.subtitle}</p>
                        <p className="font-mono text-[11px] font-semibold text-[#9c7200] dark:text-[#fcc100]">
                          {item.recLabel}
                        </p>
                      </div>
                      <span
                        className={cn(
                          'mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border',
                          active
                            ? 'border-[#fcc100] bg-[#fcc100] text-black'
                            : 'border-border bg-background',
                        )}
                      >
                        {active && <Check size={14} strokeWidth={3} />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {error && (
                <p className="rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs text-destructive">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl border border-border px-5 text-sm font-semibold text-foreground hover:bg-muted"
                >
                  <ArrowLeft size={16} />
                  <span>Quay lại</span>
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void finishAndSave()}
                  className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl bg-[#fcc100] px-7 text-sm font-bold text-black transition-colors hover:bg-[#ffd429] disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 size={16} className="animate-spin" />
                      <span>Đang tính &amp; lưu kế hoạch...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} />
                      <span>Tạo kế hoạch của tôi</span>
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
                <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
                  Kế hoạch cá nhân của bạn đã sẵn sàng!
                </h1>
                <p className="text-sm text-muted-foreground">
                  Toàn bộ chỉ số đã được lưu vào tài khoản SmartGym và đồng bộ sang Trợ lý AI, Kế hoạch &amp; Tổng quan.
                </p>
              </div>

              {/* BLUEPRINT CARD */}
              <div className="space-y-5 rounded-2xl border border-[#fcc100]/50 bg-card p-6">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl border border-border bg-background p-3.5 text-center">
                    <span className="block font-mono text-[10px] uppercase text-muted-foreground">Calo mục tiêu</span>
                    <span className="mt-1 block font-mono text-xl font-black text-[#9c7200] dark:text-[#fcc100]">
                      {result.targetCalories}
                    </span>
                    <span className="text-[11px] text-muted-foreground">kcal / ngày</span>
                  </div>
                  <div className="rounded-xl border border-border bg-background p-3.5 text-center">
                    <span className="block font-mono text-[10px] uppercase text-muted-foreground">TDEE</span>
                    <span className="mt-1 block font-mono text-xl font-bold text-foreground">{result.tdee}</span>
                    <span className="text-[11px] text-muted-foreground">BMR {result.bmr}</span>
                  </div>
                  <div className="rounded-xl border border-border bg-background p-3.5 text-center">
                    <span className="block font-mono text-[10px] uppercase text-muted-foreground">BMI</span>
                    <span className="mt-1 block font-mono text-xl font-bold text-foreground">{result.bmi}</span>
                    <span className="text-[11px] text-muted-foreground">{result.weightKg} kg</span>
                  </div>
                  <div className="rounded-xl border border-border bg-background p-3.5 text-center">
                    <span className="block font-mono text-[10px] uppercase text-muted-foreground">Nước uống</span>
                    <span className="mt-1 flex items-center justify-center gap-1 font-mono text-xl font-bold text-sky-600 dark:text-sky-400">
                      <Droplets size={15} /> {result.waterMl}
                    </span>
                    <span className="text-[11px] text-muted-foreground">ml / ngày</span>
                  </div>
                </div>

                {/* Macro breakdown */}
                <div className="grid grid-cols-3 gap-2 rounded-xl bg-muted/40 p-3.5 text-center font-mono text-xs">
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

                {/* Recommended template */}
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    LỘ TRÌNH TẬP ĐỀ XUẤT DÀNH CHO BẠN
                  </span>
                  <h2 className="mt-1 text-base font-bold text-foreground">{recInfo.name}</h2>
                  <p className="mt-0.5 text-xs text-muted-foreground">{recInfo.desc}</p>
                </div>
              </div>

              {/* 3 CLEAR NEXT ACTIONS */}
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <Link
                  href={`/ke-hoach-tap?template=${encodeURIComponent(liveTemplate?.id ?? result.recommendedTemplateId)}`}
                  className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#fcc100] px-5 text-sm font-bold text-black no-underline transition-colors hover:bg-[#ffd429]"
                >
                  <Dumbbell size={16} />
                  <span>Bắt đầu lộ trình đề xuất</span>
                  <ArrowRight size={15} />
                </Link>
                <Link
                  href={aiMenuHref}
                  className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-border bg-card px-5 text-sm font-semibold text-foreground no-underline transition-colors hover:bg-muted"
                >
                  <MessageSquare size={15} />
                  <span>Nhờ AI lập thực đơn</span>
                </Link>
              </div>
              <div className="text-center">
                <Link
                  href="/app"
                  className="text-xs font-semibold text-muted-foreground underline hover:text-foreground"
                >
                  Vào trang Tổng quan (/app)
                </Link>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
