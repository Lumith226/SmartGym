'use client';

import * as React from 'react';
import { BookmarkCheck, Check, Loader2 } from 'lucide-react';
import { cn } from '../lib/utils';
import { NutritionDiary } from '../app/progress/nutrition-diary';
import Link from 'next/link';
import { OneRmHistory } from './one-rm-history';

type Gender = 'male' | 'female';
type ActivityLevel = '1.2' | '1.375' | '1.55' | '1.725';
type GoalType = 'cut' | 'maintain' | 'bulk';


const ACTIVITY_OPTIONS: { value: ActivityLevel; label: string }[] = [
  { value: '1.2', label: 'Mới bắt đầu / ít vận động' },
  { value: '1.375', label: 'Tập nhẹ (3 buổi / tuần)' },
  { value: '1.55', label: 'Tập đều đặn (4 buổi / tuần)' },
  { value: '1.725', label: 'Tập cường độ cao (5–6 buổi / tuần)' },
];

const GOAL_OPTIONS: { key: GoalType; label: string; delta: number }[] = [
  { key: 'cut', label: 'Giảm mỡ', delta: -400 },
  { key: 'maintain', label: 'Duy trì', delta: 0 },
  { key: 'bulk', label: 'Tăng cơ', delta: 300 },
];


/** One decimal with a Vietnamese comma (24,9). */
const vn = (value: number) => value.toFixed(1).replace('.', ',');

function getBmiStatus(bmi: number) {
  if (bmi < 18.5) {
    return {
      label: 'Thiếu cân',
      dot: 'bg-sky-500',
      badge: 'border-sky-500/20 bg-sky-500/10 text-sky-600 dark:text-sky-400',
      summary: 'Cơ thể đang thiếu hụt khối lượng. Ưu tiên tăng nhẹ 300 kcal/ngày và tập kháng lực.',
    };
  }
  if (bmi < 25) {
    return {
      label: 'Cân đối',
      dot: 'bg-emerald-500',
      badge: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
      summary: 'Chỉ số cơ thể ở ngưỡng khỏe mạnh. Duy trì vận động đều đặn và chế độ ăn cân bằng.',
    };
  }
  if (bmi < 30) {
    return {
      label: 'Thừa cân',
      dot: 'bg-amber-500',
      badge: 'border-amber-500/20 bg-amber-500/10 text-amber-600 dark:text-amber-400',
      summary: 'Khuyến nghị giảm nhẹ 400–500 kcal/ngày so với mức tiêu hao và tăng thời lượng vận động.',
    };
  }
  return {
    label: 'Béo phì',
    dot: 'bg-rose-500',
    badge: 'border-rose-500/20 bg-rose-500/10 text-rose-600 dark:text-rose-400',
    summary: 'Cần kiểm soát năng lượng nạp vào và ưu tiên các bài tập ít gây áp lực lên khớp gối.',
  };
}

export function FitnessTools({
  zone = 'Asia/Ho_Chi_Minh',
}: {
  zone?: string;
} = {}) {
  const [activeTool, setActiveTool] = React.useState<'bmi' | 'macro' | 'one_rm' | 'body_fat'>('bmi');

  const [gender, setGender] = React.useState<Gender>('male');
  // 0 = not entered yet: no sample person is shown as if it were the account's own.
  const [birthYear, setBirthYear] = React.useState<number>(0);
  const [heightCm, setHeightCm] = React.useState<number>(0);
  const [weightKg, setWeightKg] = React.useState<number>(0);
  const thisYear = new Date().getFullYear();
  const age = birthYear ? thisYear - birthYear : 0;
  const [saved, setSaved] = React.useState<{ key: string; goal: GoalType; targets: { calories: number; protein: number; carbs: number; fat: number }; bmr: number; tdee: number } | null>(null);
  // The body-fat calculator works on its own copy, so trying numbers never changes the profile.
  const [fat, setFat] = React.useState({ gender: 'male' as Gender, height: 0, weight: 0 });
  const [activity, setActivity] = React.useState<ActivityLevel>('1.55');
  const [goal, setGoal] = React.useState<GoalType>('maintain');

  // 1RM state
  const [rmWeight, setRmWeight] = React.useState<number>(60);
  const [rmReps, setRmReps] = React.useState<number>(8);
  const [rmFormula, setRmFormula] = React.useState<'epley' | 'brzycki'>('epley');

  // US Navy Body Fat state
  const [neckCm, setNeckCm] = React.useState<number>(0);
  const [waistCm, setWaistCm] = React.useState<number>(0);
  const [hipCm, setHipCm] = React.useState<number>(0);

  const [serverMetrics, setServerMetrics] = React.useState<{
    bmi: number; bmr: number; tdee: number; targetCalories: number;
    waterMl?: number; recommendedTemplateId?: string;
    macros: { proteinGrams: number; carbsGrams: number; fatGrams: number };
  } | null>(null);
  const [savedGoalAt, setSavedGoalAt] = React.useState<string | null>(null);
  const [savingGoal, setSavingGoal] = React.useState(false);
  const [saveGoalMsg, setSaveGoalMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  const keyOf = (v: (string | number)[]) => v.join('|');
  function remember(g: { sex: string; heightCm: number; weightKg: number; activityFactor: number; goal: GoalType; targetCalories: number; bmr: number; tdee: number; macros: { proteinGrams: number; carbsGrams: number; fatGrams: number } }, year: number) {
    const activityValue = ACTIVITY_OPTIONS.reduce((best, opt) => Math.abs(Number(opt.value) - g.activityFactor) < Math.abs(Number(best.value) - g.activityFactor) ? opt : best).value;
    setSaved({ key: keyOf([g.sex, year, g.heightCm, g.weightKg, activityValue, g.goal]), goal: g.goal, bmr: g.bmr, tdee: g.tdee,
      targets: { calories: g.targetCalories, protein: g.macros.proteinGrams, carbs: g.macros.carbsGrams, fat: g.macros.fatGrams } });
  }
  const complete = age >= 12 && age <= 100 && heightCm >= 100 && heightCm <= 250 && weightKg >= 25 && weightKg <= 250;
  const dirty = saved?.key !== keyOf([gender, birthYear, heightCm, weightKg, activity, goal]);

  // Load persisted body goal & weight check-in history from progress-service
  React.useEffect(() => {
    fetch('/api/v1/progress/metrics/goal', { credentials: 'same-origin', cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!data) return;
        const g = data.goal;
        if (g && typeof g.bmi === 'number') {
          if (g.sex === 'male' || g.sex === 'female') setGender(g.sex);
          const year = typeof g.birthYear === 'number' ? g.birthYear : thisYear - g.age;
          setBirthYear(year);
          if (typeof g.heightCm === 'number') setHeightCm(g.heightCm);
          if (typeof g.weightKg === 'number') setWeightKg(g.weightKg);
          setFat({ gender: g.sex, height: g.heightCm, weight: g.weightKg });
          if (typeof g.activityFactor === 'number') {
            const match = ACTIVITY_OPTIONS.reduce((best, opt) =>
              Math.abs(Number(opt.value) - g.activityFactor) < Math.abs(Number(best.value) - g.activityFactor) ? opt : best,
            );
            setActivity(match.value);
          }
          if (g.goal === 'cut' || g.goal === 'maintain' || g.goal === 'bulk') setGoal(g.goal);
          setServerMetrics(g);
          remember(g, year);
          setSavedGoalAt(g.updatedAt ?? null);
        }
      })
      .catch(() => {});
  }, []);

  async function handleSaveGoal() {
    setSavingGoal(true);
    setSaveGoalMsg(null);
    try {
      const res = await fetch('/api/v1/progress/metrics/goal', {
        method: 'PUT',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({
          sex: gender,
          birthYear,
          heightCm,
          weightKg,
          activityFactor: Number(activity),
          goal,
        }),
      });
      if (!res.ok) {
        setSaveGoalMsg({ ok: false, text: 'Không thể lưu mục tiêu lúc này. Hãy thử lại.' });
        return;
      }
      const data = await res.json();
      if (data?.goal) {
        setServerMetrics(data.goal);
        setGoal(data.goal.goal);
        remember(data.goal, birthYear);
        setSavedGoalAt(data.goal.updatedAt ?? new Date().toISOString());
      }
      setSaveGoalMsg({
        ok: true,
        text: 'Đã lưu hồ sơ.',
      });
    } catch {
      setSaveGoalMsg({ ok: false, text: 'Lỗi kết nối dịch vụ Tiến độ.' });
    } finally {
      setSavingGoal(false);
    }
  }

  React.useEffect(() => {
    if (!complete) { setServerMetrics(null); return; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch('/api/v1/progress/metrics/calculate', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json', 'x-smartgym-csrf': '1' },
        body: JSON.stringify({
          sex: gender,
          age: Math.max(12, Math.min(100, age)),
          heightCm: Math.max(100, Math.min(250, heightCm)),
          weightKg: Math.max(25, Math.min(250, weightKg)),
          activityFactor: Number(activity),
          goal,
        }),
        signal: controller.signal,
      })
        .then(res => (res.ok ? res.json() : null))
        .then(data => { if (data && typeof data.bmi === 'number') setServerMetrics(data); })
        .catch(() => {});
    }, 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [gender, age, heightCm, weightKg, activity, goal, complete]);

  const safeHeightM = Math.max(1.0, Math.min(2.5, heightCm / 100));
  const safeWeight = Math.max(25, Math.min(250, weightKg));
  const safeAge = Math.max(12, Math.min(100, age));
  const bmi = serverMetrics?.bmi ?? (safeWeight / (safeHeightM * safeHeightM));
  const minor = age > 0 && age < 18;
  const bmiStatus = minor
    ? { label: 'Không xếp loại', dot: 'bg-muted-foreground', badge: 'border-border bg-muted text-muted-foreground', summary: 'Dưới 18 tuổi, BMI phải xét theo tuổi và giới nên SmartGym không xếp loại và không tính calo mục tiêu. Hãy hỏi bác sĩ.' }
    : getBmiStatus(bmi);
  const noCut = bmi < 18.5;
  const minIdealWeight = +(18.5 * safeHeightM * safeHeightM).toFixed(1);
  const maxIdealWeight = +(24.9 * safeHeightM * safeHeightM).toFixed(1);
  const bmiPercent = Math.max(2, Math.min(98, ((bmi - 14) / (35 - 14)) * 100));

  const localBmr = Math.round(
    10 * safeWeight + 6.25 * (safeHeightM * 100) - 5 * safeAge + (gender === 'male' ? 5 : -161),
  );
  const bmr = serverMetrics?.bmr ?? localBmr;
  const tdee = serverMetrics?.tdee ?? Math.round(bmr * Number(activity));
  return (
    <div className="mx-auto w-full max-w-[1240px] space-y-6 pb-12">
      {/* Compact 1-row Header + Tool Switcher */}
      <header className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            Chỉ số cơ thể &amp; Dinh dưỡng
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tính toán BMI, lượng calo tiêu hao TDEE/BMR, 1RM và theo dõi Macro hàng ngày.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chọn công cụ"
          className="inline-flex w-fit flex-wrap gap-1 rounded-[6px] border border-border bg-muted/60 p-1 text-xs font-semibold"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTool === 'bmi'}
            onClick={() => setActiveTool('bmi')}
            className={cn(
              'cursor-pointer rounded-[4px] px-3.5 py-1.5 font-semibold transition-colors',
              activeTool === 'bmi'
                ? 'bg-[#fcc100] text-black'
                : 'text-muted-foreground hover:bg-card hover:text-foreground',
            )}
          >
            Hồ sơ của tôi
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTool === 'macro'}
            onClick={() => setActiveTool('macro')}
            className={cn(
              'cursor-pointer rounded-[4px] px-3.5 py-1.5 font-semibold transition-colors',
              activeTool === 'macro'
                ? 'bg-[#fcc100] text-black'
                : 'text-muted-foreground hover:bg-card hover:text-foreground',
            )}
          >
            Calories &amp; Macro
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTool === 'one_rm'}
            onClick={() => setActiveTool('one_rm')}
            className={cn(
              'cursor-pointer rounded-[4px] px-3.5 py-1.5 font-semibold transition-colors',
              activeTool === 'one_rm'
                ? 'bg-[#fcc100] text-black'
                : 'text-muted-foreground hover:bg-card hover:text-foreground',
            )}
          >
            Tính 1RM
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTool === 'body_fat'}
            onClick={() => setActiveTool('body_fat')}
            className={cn(
              'cursor-pointer rounded-[4px] px-3.5 py-1.5 font-semibold transition-colors',
              activeTool === 'body_fat'
                ? 'bg-[#fcc100] text-black'
                : 'text-muted-foreground hover:bg-card hover:text-foreground',
            )}
          >
            % Mỡ &amp; Cơ nạc
          </button>
        </div>
      </header>

      {/* CHẾ ĐỘ 1: BMI CALCULATOR */}
      {activeTool === 'bmi' && (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
          {/* Cột trái: Các thanh trượt thông số nhập liệu */}
          <div className="rounded-[10px] border border-border bg-card p-5 sm:p-6 md:col-span-5">
            <div className="divide-y divide-border/70">
              {/* Giới tính */}
              <div className="flex items-center justify-between pb-5">
                <span className="text-sm font-semibold text-foreground">Giới tính</span>
                <div className="inline-grid grid-cols-2 rounded-[6px] border border-border bg-muted/60 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setGender('male')}
                    className={cn(
                      'cursor-pointer rounded-[4px] px-4 py-1.5 transition-colors',
                      gender === 'male'
                        ? 'bg-[#fcc100] font-bold text-black'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Nam
                  </button>
                  <button
                    type="button"
                    onClick={() => setGender('female')}
                    className={cn(
                      'cursor-pointer rounded-[4px] px-4 py-1.5 transition-colors',
                      gender === 'female'
                        ? 'bg-[#fcc100] font-bold text-black'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Nữ
                  </button>
                </div>
              </div>

              {/* Chiều cao */}
              <div className="py-5">
                <div className="flex items-baseline justify-between">
                  <label htmlFor="smartgym-height" className="text-sm font-semibold text-foreground">
                    Chiều cao
                  </label>
                  <div className="flex items-baseline gap-1">
                    <input
                      id="smartgym-height"
                      type="number"
                      min={120}
                      max={220}
                      value={heightCm || ''}
                      placeholder="—"
                      onChange={e => setHeightCm(Number(e.target.value) || 0)}
                      className="w-16 bg-transparent text-right font-display text-2xl font-extrabold tracking-tight tabular-nums text-foreground focus:outline-none"
                    />
                    <span className="text-xs font-semibold text-muted-foreground">cm</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={135}
                  max={205}
                  value={heightCm}
                  onChange={e => setHeightCm(Number(e.target.value))}
                  className="mt-3.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[#fcc100]"
                />
              </div>

              {/* Cân nặng */}
              <div className="py-5">
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor="smartgym-weight" className="text-sm font-semibold text-foreground">Cân nặng</label>
                  {savedGoalAt ? (
                    <span className="font-display text-2xl font-extrabold tabular-nums text-foreground">{String(weightKg).replace('.', ',')} <span className="text-xs font-semibold text-muted-foreground">kg</span></span>
                  ) : (
                    <input id="smartgym-weight" type="number" inputMode="decimal" min={25} max={250} step="0.5" value={weightKg || ''} placeholder="kg"
                      onChange={e => setWeightKg(Number(e.target.value) || 0)} className="h-10 w-28 rounded-[6px] border border-border bg-background px-3 text-right tabular-nums" />
                  )}
                </div>
                {savedGoalAt && <Link href="/app/tien-do" className="mt-1 inline-block text-xs font-semibold text-[#8a6500] hover:underline dark:text-[#fcc100]">Ghi lần cân mới ở Tiến độ</Link>}
              </div>

              <div className="flex items-center justify-between gap-3 py-5">
                <label htmlFor="smartgym-age" className="text-sm font-semibold text-foreground">Năm sinh</label>
                <input id="smartgym-age" type="number" inputMode="numeric" min={thisYear - 100} max={thisYear - 12} value={birthYear || ''} placeholder="VD: 2000"
                  onChange={e => setBirthYear(Number(e.target.value) || 0)} className="h-10 w-28 rounded-[6px] border border-border bg-background px-3 text-right tabular-nums" />
              </div>

              <div className="py-5">
                <label htmlFor="smartgym-activity" className="text-sm font-semibold text-foreground">Mức độ vận động</label>
                <select id="smartgym-activity" value={activity} onChange={e => setActivity(e.target.value as ActivityLevel)} className="mt-2 h-10 w-full rounded-[6px] border border-border bg-background px-3 text-sm">
                  {ACTIVITY_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                </select>
              </div>

              {!minor && (
                <div className="py-5">
                  <span className="text-sm font-semibold text-foreground">Mục tiêu</span>
                  <div className="mt-2 grid grid-cols-3 rounded-[6px] border border-border bg-muted/50 p-1 text-xs font-semibold">
                    {GOAL_OPTIONS.map(g => (
                      <button key={g.key} type="button" aria-pressed={goal === g.key} onClick={() => setGoal(g.key)} disabled={noCut && g.key === 'cut'}
                        title={noCut && g.key === 'cut' ? 'BMI dưới 18,5: không đặt mục tiêu giảm mỡ' : undefined}
                        className={cn('cursor-pointer rounded-[4px] py-2 disabled:cursor-not-allowed disabled:opacity-40', goal === g.key ? 'bg-[#fcc100] text-black' : 'text-muted-foreground hover:text-foreground')}>
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="pt-5">
                <button type="button" disabled={savingGoal || !complete || !dirty} onClick={() => void handleSaveGoal()}
                  className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[6px] bg-[#fcc100] text-sm font-bold text-black hover:bg-[#ffd429] disabled:cursor-not-allowed disabled:opacity-50">
                  {savingGoal ? <Loader2 size={14} className="animate-spin" /> : <BookmarkCheck size={14} />}
                  Lưu hồ sơ
                </button>
                <p role="status" className={cn('mt-2 text-center text-xs', saveGoalMsg && !saveGoalMsg.ok ? 'text-destructive' : 'text-muted-foreground')}>
                  {saveGoalMsg && !saveGoalMsg.ok ? saveGoalMsg.text : !complete ? 'Nhập đủ chiều cao, cân nặng, năm sinh để lưu.' : dirty ? 'Có thay đổi chưa lưu.' : 'Đã lưu.'}
                </p>
              </div>
            </div>
          </div>

          {/* Cột phải: Hiển thị kết quả BMI & Thang đo */}
          {!complete ? (
            <p className="grid place-items-center rounded-[10px] border border-dashed border-border p-8 text-center text-sm text-muted-foreground md:col-span-7">Nhập hồ sơ của bạn để xem chỉ số.</p>
          ) : (
          <div className="flex flex-col justify-between rounded-[10px] border border-border bg-card p-6 sm:p-7 md:col-span-7">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Chỉ số khối cơ thể (BMI)
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-[4px] border px-2.5 py-0.5 text-xs font-bold',
                    bmiStatus.badge,
                  )}
                >
                  <span className={cn('h-1.5 w-1.5 rounded-full', bmiStatus.dot)} />
                  <span>{bmiStatus.label}</span>
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-3">
                <span className="font-display text-5xl font-black tracking-tight tabular-nums text-foreground sm:text-6xl">
                  {vn(bmi)}
                </span>
                <span className="text-sm font-semibold text-muted-foreground">kg/m²</span>
              </div>

              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
                {bmiStatus.summary}
              </p>
            </div>

            {/* Thang đo dải màu 4 ngưỡng chuẩn y khoa */}
            {!minor && <>
            <div className="my-7 sm:my-8">
              <div className="relative flex h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div className="h-full w-[21%] bg-sky-500/45" title="Thiếu cân (< 18,5)" />
                <div className="h-full w-[30%] bg-emerald-500/55" title="Cân đối (18,5 – 24,9)" />
                <div className="h-full w-[24%] bg-amber-500/55" title="Thừa cân (25,0 – 29,9)" />
                <div className="h-full w-[25%] bg-rose-500/55" title="Béo phì (≥ 30,0)" />
              </div>
              <div className="relative w-full">
                <div
                  style={{ left: `${bmiPercent}%` }}
                  className="absolute -top-3.5 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-card bg-[#fcc100] shadow-md ring-2 ring-[#fcc100]/40 transition-all duration-200"
                />
              </div>
              <div className="mt-3 flex justify-between font-mono text-[11px] font-semibold tabular-nums text-muted-foreground">
                <span>18,5</span>
                <span className="hidden font-sans text-emerald-600 sm:inline dark:text-emerald-400">
                  Chuẩn khỏe mạnh (18,5 – 24,9)
                </span>
                <span>25,0</span>
                <span>30,0</span>
              </div>
            </div>

            {/* Hai thông số phụ: Cân nặng lý tưởng & TDEE */}
            <div className="grid grid-cols-1 gap-3.5 border-t border-border pt-5 sm:grid-cols-2">
              <div className="rounded-[8px] border border-border bg-muted/35 p-4">
                <span className="block text-xs font-medium text-muted-foreground">
                  Cân nặng lý tưởng
                </span>
                <strong className="mt-1 block font-display text-xl font-extrabold tracking-tight tabular-nums text-foreground">
                  {vn(minIdealWeight)} – {vn(maxIdealWeight)} kg
                </strong>
              </div>
              <div className="rounded-[8px] border border-[#fcc100]/45 bg-[#fcc100]/10 p-4">
                <span className="block text-xs font-semibold text-[#8a6500] dark:text-[#fcc100]">
                  Năng lượng duy trì (TDEE)
                </span>
                <strong className="mt-1 block font-display text-xl font-extrabold tracking-tight tabular-nums text-foreground">
                  {tdee.toLocaleString('vi-VN')} kcal/ngày
                </strong>
              </div>
            </div>
            </>}
          </div>
          )}
        </div>
      )}

      {/* CHẾ ĐỘ 2: NHẬT KÝ ĂN UỐNG (T89: lưu theo ngày trong tài khoản) */}
      {activeTool === 'macro' && minor && (
        <p className="rounded-[10px] border border-border bg-card p-5 text-sm text-muted-foreground">Phần calo mục tiêu không áp dụng cho người dưới 18 tuổi. Hãy hỏi người lớn hoặc bác sĩ về chế độ ăn.</p>
      )}
      {activeTool === 'macro' && !minor && (
        <NutritionDiary
          zone={zone}
          targetsSaved={Boolean(saved)}
          targets={saved?.targets ?? { calories: 2000, protein: 150, carbs: 200, fat: 67 }}
          settings={
            <div className="space-y-3 rounded-[10px] border border-border bg-card p-5 text-sm sm:p-6">
              <h2 className="font-bold text-foreground">Mục tiêu đang dùng</h2>
              {saved ? (
                <p className="text-muted-foreground">{GOAL_OPTIONS.find(g => g.key === saved.goal)?.label} · TDEE {saved.tdee.toLocaleString('vi-VN')} kcal · BMR {saved.bmr.toLocaleString('vi-VN')} kcal (ước tính)</p>
              ) : (
                <p className="text-muted-foreground">Bạn chưa lưu hồ sơ nên đang dùng mức mẫu 2.000 kcal.</p>
              )}
              <button type="button" onClick={() => setActiveTool('bmi')} className="cursor-pointer font-semibold text-[#8a6500] hover:underline dark:text-[#fcc100]">Sửa ở Hồ sơ của tôi</button>
            </div>
          }
        />
      )}

      {/* CHẾ ĐỘ 3: TÍNH 1RM (ONE REP MAX) */}
      {activeTool === 'one_rm' && (() => {
        const safeW = Math.max(1, Number(rmWeight) || 1);
        const safeR = Math.max(1, Math.min(15, Number(rmReps) || 1));
        const oneRm =
          safeR === 1
            ? safeW
            : rmFormula === 'epley'
              ? safeW * (1 + safeR / 30)
              : safeW * (36 / (37 - safeR));
        const zones = [
          { pct: 100, reps: '1 rep', goal: 'Sức mạnh tối đa (Max Attempt)' },
          { pct: 95, reps: '2 rep', goal: 'Sức mạnh đỉnh cao' },
          { pct: 90, reps: '3–4 rep', goal: 'Phát triển lực tối đa' },
          { pct: 85, reps: '5–6 rep', goal: 'Sức mạnh & Săn chắc' },
          { pct: 75, reps: '8–10 rep', goal: 'Tăng cơ tối ưu (Hypertrophy)' },
          { pct: 65, reps: '12–15 rep', goal: 'Sức bền cơ bắp & Khởi động' },
        ];
        return (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="space-y-5 rounded-[10px] border border-border bg-card p-5 sm:p-6 md:col-span-5">
              <div>
                <h2 className="text-base font-bold text-foreground">Thông số buổi tập hiện tại</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Nhập mức tạ và số lần lặp tối đa bạn thực hiện được ở 1 hiệp.
                </p>
              </div>

              <div className="space-y-4">
                <OneRmHistory onPick={(weight, reps) => { setRmWeight(weight); setRmReps(reps); }} />
                <label className="block space-y-1.5 text-xs font-semibold">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Mức tạ đang tập (kg)</span>
                    <span className="font-mono text-sm font-bold text-foreground">{safeW} kg</span>
                  </div>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    step={0.5}
                    value={rmWeight}
                    onChange={e => setRmWeight(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-sm text-foreground focus:border-[#fcc100] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1.5 text-xs font-semibold">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Số lần lặp thực hiện (Reps)</span>
                    <span className="font-mono text-sm font-bold text-foreground">{safeR} lần</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={15}
                    value={safeR}
                    onChange={e => setRmReps(Number(e.target.value))}
                    className="w-full accent-[#fcc100]"
                  />
                </label>

                <div className="space-y-1.5 text-xs font-semibold">
                  <span className="block text-muted-foreground">Công thức ước lượng</span>
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      { id: 'epley', label: 'Epley (Phổ biến)' },
                      { id: 'brzycki', label: 'Brzycki (Chính xác <10 rep)' },
                    ].map(f => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setRmFormula(f.id as 'epley' | 'brzycki')}
                        className={cn(
                          'h-9 cursor-pointer rounded-lg border px-3 text-xs font-semibold transition-colors',
                          rmFormula === f.id
                            ? 'border-[#fcc100] bg-[#fcc100]/15 text-[#9c7200] dark:text-[#fcc100]'
                            : 'border-border bg-background text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-5 rounded-[10px] border border-border bg-card p-5 sm:p-6 md:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                    SỨC MẠNH TỐI ĐA ƯỚC TÍNH (1RM)
                  </span>
                  <p className="mt-1 font-display text-4xl font-black tracking-tight tabular-nums text-foreground">
                    {vn(oneRm)} <span className="text-lg font-semibold text-muted-foreground">kg</span>
                  </p>
                </div>
                <span className="rounded-[4px] border border-border bg-muted/40 px-3 py-1.5 font-mono text-xs tabular-nums text-muted-foreground">
                  Dựa trên {safeW}kg × {safeR} rep
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Bảng phân bổ mức tạ gợi ý theo mục tiêu
                </h3>
                <div className="divide-y divide-border/70 rounded-[8px] border border-border">
                  {zones.map(z => {
                    const load = Math.round((oneRm * z.pct) / 100 / 0.5) * 0.5;
                    return (
                      <div key={z.pct} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                        <div className="flex items-center gap-3">
                          <span className="w-11 rounded bg-muted px-1.5 py-0.5 text-center font-mono font-bold text-foreground">
                            {z.pct}%
                          </span>
                          <div>
                            <p className="font-semibold text-foreground">{z.goal}</p>
                            <p className="text-[11px] text-muted-foreground">{z.reps}</p>
                          </div>
                        </div>
                        <span className="font-mono text-sm font-bold text-[#9c7200] dark:text-[#fcc100]">
                          {vn(load)} kg
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* CHẾ ĐỘ 4: TÍNH % MỠ CƠ THỂ (US NAVY) */}
      {activeTool === 'body_fat' && minor && (
        <p className="rounded-[10px] border border-border bg-card p-5 text-sm text-muted-foreground">Công thức này dành cho người từ 18 tuổi trở lên.</p>
      )}
      {activeTool === 'body_fat' && !minor && (() => {
        const measured = fat.height >= 120 && fat.weight >= 30 && neckCm >= 20 && waistCm >= 40 && (fat.gender === 'male' || hipCm >= 50);
        const h = Math.max(120, Number(fat.height) || 170);
        const w = Math.max(30, Number(fat.weight) || 65);
        const neck = Math.max(20, Number(neckCm) || 37);
        const waist = Math.max(40, Number(waistCm) || 80);
        const hip = Math.max(50, Number(hipCm) || 94);

        const rawBf =
          fat.gender === 'male'
            ? 495 / (1.0324 - 0.19077 * Math.log10(Math.max(5, waist - neck)) + 0.15456 * Math.log10(h)) - 450
            : 495 / (1.29579 - 0.35004 * Math.log10(Math.max(5, waist + hip - neck)) + 0.22100 * Math.log10(h)) - 450;
        const bf = Math.max(3, Math.min(60, Number.isFinite(rawBf) ? rawBf : 18));
        const fatMass = (w * bf) / 100;
        const leanMass = w - fatMass;

        const bfCategory =
          fat.gender === 'male'
            ? bf < 6
              ? 'Mỡ thiết yếu'
              : bf < 14
                ? 'Vận động viên'
                : bf < 18
                  ? 'Cân đối / Săn chắc'
                  : bf < 25
                    ? 'Trung bình'
                    : 'Thừa mỡ'
            : bf < 14
              ? 'Mỡ thiết yếu'
              : bf < 21
                ? 'Vận động viên'
                : bf < 25
                  ? 'Cân đối / Săn chắc'
                  : bf < 32
                    ? 'Trung bình'
                    : 'Thừa mỡ';

        return (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            <div className="space-y-4 rounded-[10px] border border-border bg-card p-5 sm:p-6 md:col-span-5">
              <div>
                <h2 className="text-base font-bold text-foreground">Số đo cơ thể (US Navy)</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Đo bằng thước dây tại cổ, ngang rốn (eo) và vòng hông (với nữ).
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs font-semibold">
                <label className="space-y-1">
                  <span className="block text-muted-foreground">Giới tính</span>
                  <select
                    value={fat.gender}
                    onChange={e => setFat(f => ({ ...f, gender: e.target.value as Gender }))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  >
                    <option value="male">Nam</option>
                    <option value="female">Nữ</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-muted-foreground">Chiều cao (cm)</span>
                  <input
                    type="number"
                    min={120}
                    max={230}
                    value={fat.height || ''}
                    onChange={e => setFat(f => ({ ...f, height: Number(e.target.value) }))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-muted-foreground">Cân nặng (kg)</span>
                  <input
                    type="number"
                    min={30}
                    max={250}
                    value={fat.weight || ''}
                    onChange={e => setFat(f => ({ ...f, weight: Number(e.target.value) }))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-muted-foreground">Vòng cổ (cm)</span>
                  <input
                    type="number"
                    min={20}
                    max={70}
                    value={neckCm || ''}
                    onChange={e => setNeckCm(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-muted-foreground">Vòng eo (cm)</span>
                  <input
                    type="number"
                    min={40}
                    max={180}
                    value={waistCm || ''}
                    onChange={e => setWaistCm(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground"
                  />
                </label>
                {fat.gender === 'female' && (
                  <label className="space-y-1">
                    <span className="block text-muted-foreground">Vòng hông (cm)</span>
                    <input
                      type="number"
                      min={50}
                      max={180}
                      value={hipCm || ''}
                      onChange={e => setHipCm(Number(e.target.value))}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground"
                    />
                  </label>
                )}
              </div>
            </div>

            {!measured ? (
              <p className="grid place-items-center rounded-[10px] border border-dashed border-border p-8 text-center text-sm text-muted-foreground md:col-span-7">Nhập đủ số đo của bạn để xem kết quả.</p>
            ) : (
            <div className="space-y-5 rounded-[10px] border border-border bg-card p-5 sm:p-6 md:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                    TỶ LỆ MỠ CƠ THỂ ƯỚC TÍNH
                  </span>
                  <p className="mt-1 font-display text-4xl font-black tracking-tight tabular-nums text-foreground">
                    {vn(bf)}<span className="text-xl font-semibold text-muted-foreground">%</span>
                  </p>
                </div>
                <span className="rounded-[4px] border border-[#fcc100]/45 bg-[#fcc100]/15 px-3 py-1 text-xs font-bold text-[#8a6500] dark:text-[#fcc100]">
                  {bfCategory}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-[8px] border border-border bg-muted/30 p-4">
                  <span className="font-mono text-[11px] uppercase text-muted-foreground">Khối lượng cơ nạc (LBM)</span>
                  <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {vn(leanMass)} kg
                  </p>
                </div>
                <div className="rounded-[8px] border border-border bg-muted/30 p-4">
                  <span className="font-mono text-[11px] uppercase text-muted-foreground">Khối lượng mỡ</span>
                  <p className="mt-1 font-display text-2xl font-extrabold tabular-nums text-amber-600 dark:text-amber-400">
                    {vn(fatMass)} kg
                  </p>
                </div>
              </div>

              <div className="rounded-[8px] border border-border bg-muted/20 p-4 text-xs">
                <p className="font-bold text-foreground">Thang tham chiếu % Mỡ cơ thể (ACE)</p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] tabular-nums text-muted-foreground sm:grid-cols-4">
                  <div>Vận động viên: <strong className="text-foreground">{fat.gender === 'male' ? '6–13%' : '14–20%'}</strong></div>
                  <div>Săn chắc: <strong className="text-foreground">{fat.gender === 'male' ? '14–17%' : '21–24%'}</strong></div>
                  <div>Trung bình: <strong className="text-foreground">{fat.gender === 'male' ? '18–24%' : '25–31%'}</strong></div>
                  <div>Thừa mỡ: <strong className="text-foreground">{fat.gender === 'male' ? '25%+' : '32%+'}</strong></div>
                </div>
              </div>
            </div>
            )}
          </div>
        );
      })()}

      {!(minor && activeTool !== 'one_rm') && (
        <p className="rounded-[10px] border border-border bg-card p-4 text-xs leading-relaxed text-muted-foreground">
          {activeTool === 'one_rm' ? <>Không cần thử nâng tối đa 1 lần dễ chấn thương — chỉ cần nhập mức tạ bạn đẩy được 5–10 lần, hệ thống sẽ tính ra <strong>75–85% 1RM</strong> tối ưu cho mục tiêu tăng cơ &amp; sức mạnh.</> : activeTool === 'body_fat' ? <>Người tập gym nhiều cơ bắp thường có BMI cao dù thân hình săn chắc. Công thức <strong>US Navy</strong> dựa trên vòng cổ và vòng eo giúp phân biệt rõ khối lượng cơ nạc (LBM) và mỡ thừa.</> : <><strong>TDEE</strong> là tổng calo đốt mỗi ngày. Muốn <strong>giảm mỡ</strong> hãy ăn thấp hơn TDEE khoảng 350–500 kcal; muốn <strong>tăng cơ</strong> hãy ăn dư 250–350 kcal kết hợp tập kháng lực.</>}
        </p>
      )}
    </div>
  );
}

