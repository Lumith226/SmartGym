'use client';

import * as React from 'react';
import Link from 'next/link';
import { Activity, ArrowUpRight, BookmarkCheck, Calculator, Check, Droplets, Dumbbell, Flame, History, Loader2, MessageSquare, Plus, RotateCcw, Scale, Sparkles, X } from 'lucide-react';
import { cn } from '../lib/utils';

type Gender = 'male' | 'female';
type ActivityLevel = '1.2' | '1.375' | '1.55' | '1.725' | '1.9';
type GoalType = 'cut' | 'maintain' | 'bulk';

type FoodLogItem = {
  id: string;
  name: string;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
};

const ACTIVITY_OPTIONS: { value: ActivityLevel; label: string }[] = [
  { value: '1.2', label: 'Ít vận động' },
  { value: '1.375', label: 'Tập nhẹ (1–3 buổi/tuần)' },
  { value: '1.55', label: 'Tập vừa (3–5 buổi/tuần)' },
  { value: '1.725', label: 'Tập nặng (6–7 buổi/tuần)' },
  { value: '1.9', label: 'Vận động viên' },
];

const GOAL_OPTIONS: { key: GoalType; label: string; delta: number }[] = [
  { key: 'cut', label: 'Giảm mỡ', delta: -450 },
  { key: 'maintain', label: 'Duy trì', delta: 0 },
  { key: 'bulk', label: 'Tăng cơ', delta: 300 },
];

const QUICK_FOOD_PRESETS: Omit<FoodLogItem, 'id'>[] = [
  { name: 'Ức gà áp chảo · 150g', calories: 248, protein: 46, carbs: 0, fat: 5 },
  { name: 'Cơm trắng · 1 chén', calories: 170, protein: 3.5, carbs: 37, fat: 0.4 },
  { name: 'Khoai lang luộc · 150g', calories: 129, protein: 2.4, carbs: 30, fat: 0.2 },
  { name: 'Trứng luộc · 2 quả', calories: 155, protein: 13, carbs: 1.1, fat: 11 },
  { name: 'Whey Protein · 1 muỗng', calories: 120, protein: 24, carbs: 3, fat: 1.5 },
  { name: 'Thịt bò thăn · 100g', calories: 201, protein: 29, carbs: 0, fat: 9 },
  { name: 'Yến mạch · 50g', calories: 194, protein: 6.5, carbs: 34, fat: 3.2 },
  { name: 'Chuối chín · 1 quả', calories: 105, protein: 1.3, carbs: 27, fat: 0.4 },
];

const STORAGE_KEY = 'smartgym_macro_tracker_v1';
const SAMPLE_FOOD_IDS = new Set(['seed-1', 'seed-2', 'seed-3']);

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
  programTemplates = [],
}: {
  programTemplates?: { id: string; title: string; subtitle?: string; daysPerWeek?: number; level?: string; recommendedTier?: string | null }[];
} = {}) {
  const [activeTool, setActiveTool] = React.useState<'bmi' | 'macro' | 'one_rm' | 'body_fat'>('bmi');

  const [gender, setGender] = React.useState<Gender>('male');
  const [age, setAge] = React.useState<number>(24);
  const [heightCm, setHeightCm] = React.useState<number>(172);
  const [weightKg, setWeightKg] = React.useState<number>(68);
  const [activity, setActivity] = React.useState<ActivityLevel>('1.55');
  const [goal, setGoal] = React.useState<GoalType>('maintain');

  // 1RM state
  const [rmWeight, setRmWeight] = React.useState<number>(60);
  const [rmReps, setRmReps] = React.useState<number>(8);
  const [rmFormula, setRmFormula] = React.useState<'epley' | 'brzycki'>('epley');

  // US Navy Body Fat state
  const [neckCm, setNeckCm] = React.useState<number>(37);
  const [waistCm, setWaistCm] = React.useState<number>(80);
  const [hipCm, setHipCm] = React.useState<number>(94);

  const [foodLogs, setFoodLogs] = React.useState<FoodLogItem[]>([]);
  const [foodLogsLoaded, setFoodLogsLoaded] = React.useState(false);
  const [customName, setCustomName] = React.useState('');
  const [customCal, setCustomCal] = React.useState('');
  const [customP, setCustomP] = React.useState('');
  const [customC, setCustomC] = React.useState('');
  const [customF, setCustomF] = React.useState('');

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) setFoodLogs(parsed.filter(item => !SAMPLE_FOOD_IDS.has(item?.id)));
      }
    } catch {}
    setFoodLogsLoaded(true);
  }, []);

  React.useEffect(() => {
    if (!foodLogsLoaded) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(foodLogs));
    } catch {}
  }, [foodLogs, foodLogsLoaded]);

  const [serverMetrics, setServerMetrics] = React.useState<{
    bmi: number; bmr: number; tdee: number; targetCalories: number;
    waterMl?: number; recommendedTemplateId?: string;
    macros: { proteinGrams: number; carbsGrams: number; fatGrams: number };
  } | null>(null);
  const [savedGoalAt, setSavedGoalAt] = React.useState<string | null>(null);
  const [weightHistory, setWeightHistory] = React.useState<
    { id: string; measuredAt: string; weightKg: number; bmi: number; notes: string | null }[]
  >([]);
  const [savingGoal, setSavingGoal] = React.useState(false);
  const [saveGoalMsg, setSaveGoalMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  // Load persisted body goal & weight check-in history from progress-service
  React.useEffect(() => {
    fetch('/api/v1/progress/metrics/goal', { credentials: 'same-origin', cache: 'no-store' })
      .then(res => (res.ok ? res.json() : null))
      .then(data => {
        if (!data) return;
        if (Array.isArray(data.history)) setWeightHistory(data.history);
        const g = data.goal;
        if (g && typeof g.bmi === 'number') {
          if (g.sex === 'male' || g.sex === 'female') setGender(g.sex);
          if (typeof g.age === 'number') setAge(g.age);
          if (typeof g.heightCm === 'number') setHeightCm(g.heightCm);
          if (typeof g.weightKg === 'number') setWeightKg(g.weightKg);
          if (typeof g.activityFactor === 'number') {
            const match = ACTIVITY_OPTIONS.reduce((best, opt) =>
              Math.abs(Number(opt.value) - g.activityFactor) < Math.abs(Number(best.value) - g.activityFactor) ? opt : best,
            );
            setActivity(match.value);
          }
          if (g.goal === 'cut' || g.goal === 'maintain' || g.goal === 'bulk') setGoal(g.goal);
          setServerMetrics(g);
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
          age: Math.max(12, Math.min(100, age)),
          heightCm: Math.max(100, Math.min(250, heightCm)),
          weightKg: Math.max(25, Math.min(250, weightKg)),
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
        setSavedGoalAt(data.goal.updatedAt ?? new Date().toISOString());
      }
      if (Array.isArray(data?.history)) setWeightHistory(data.history);
      setSaveGoalMsg({
        ok: true,
        text: 'Đã lưu mục tiêu vào tài khoản! Trợ lý AI và Tổng quan sẽ dùng chỉ số này để tư vấn cho bạn.',
      });
    } catch {
      setSaveGoalMsg({ ok: false, text: 'Lỗi kết nối dịch vụ Tiến độ.' });
    } finally {
      setSavingGoal(false);
    }
  }

  React.useEffect(() => {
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
  }, [gender, age, heightCm, weightKg, activity, goal]);

  const safeHeightM = Math.max(1.0, Math.min(2.5, heightCm / 100));
  const safeWeight = Math.max(25, Math.min(250, weightKg));
  const safeAge = Math.max(12, Math.min(100, age));
  const bmi = serverMetrics?.bmi ?? (safeWeight / (safeHeightM * safeHeightM));
  const bmiStatus = getBmiStatus(bmi);
  const minIdealWeight = +(18.5 * safeHeightM * safeHeightM).toFixed(1);
  const maxIdealWeight = +(24.9 * safeHeightM * safeHeightM).toFixed(1);
  const bmiPercent = Math.max(2, Math.min(98, ((bmi - 14) / (35 - 14)) * 100));

  const localBmr = Math.round(
    10 * safeWeight + 6.25 * (safeHeightM * 100) - 5 * safeAge + (gender === 'male' ? 5 : -161),
  );
  const bmr = serverMetrics?.bmr ?? localBmr;
  const tdee = serverMetrics?.tdee ?? Math.round(bmr * Number(activity));
  const goalDelta = GOAL_OPTIONS.find(g => g.key === goal)?.delta ?? 0;
  const targetCalories = serverMetrics?.targetCalories ?? Math.max(1200, tdee + goalDelta);
  const targetProtein = serverMetrics?.macros.proteinGrams ?? Math.round((targetCalories * 0.32) / 4);
  const targetCarbs = serverMetrics?.macros.carbsGrams ?? Math.round((targetCalories * 0.43) / 4);
  const targetFat = serverMetrics?.macros.fatGrams ?? Math.round((targetCalories * 0.25) / 9);
  const waterMl = serverMetrics?.waterMl ?? Math.round((safeWeight * 35) / 50) * 50;
  const recommendedTemplateId =
    serverMetrics?.recommendedTemplateId ??
    (Number(activity) <= 1.25
      ? 'home_no_equip'
      : Number(activity) <= 1.45
        ? 'full_body'
        : goal === 'bulk' && Number(activity) >= 1.7
          ? 'push_pull_legs'
          : 'upper_lower');

  const TEMPLATE_NAMES: Record<string, string> = {
    full_body: 'Full Body 3 ngày / tuần',
    upper_lower: 'Upper / Lower 4 ngày / tuần',
    push_pull_legs: 'Push / Pull / Legs 6 ngày',
    home_no_equip: 'Tập tại nhà không cần tạ',
  };
  const liveRecommended =
    programTemplates.find(t => t.recommendedTier === recommendedTemplateId) ??
    programTemplates.find(t => t.id === recommendedTemplateId);
  const recommendedTitle = liveRecommended?.title ?? TEMPLATE_NAMES[recommendedTemplateId] ?? 'Full Body 3 ngày / tuần';
  const goalLabelVi = goal === 'cut' ? 'Giảm mỡ' : goal === 'bulk' ? 'Tăng cơ' : 'Duy trì cân nặng';
  const activityLabelVi = ACTIVITY_OPTIONS.find(a => a.value === activity)?.label ?? 'Tập vừa';
  const profileSummaryText = `Hồ sơ cơ thể của tôi: ${gender === 'male' ? 'Nam' : 'Nữ'}, ${safeAge} tuổi, cao ${Math.round(safeHeightM * 100)}cm, nặng ${safeWeight}kg (BMI ${bmi.toFixed(1)} - ${bmiStatus.label}), mức vận động "${activityLabelVi}", TDEE ${tdee} kcal. Mục tiêu: ${goalLabelVi} với ${targetCalories} kcal/ngày (${targetProtein}g đạm, ${targetCarbs}g tinh bột, ${targetFat}g béo, ${waterMl}ml nước).`;

  const aiPrompts = [
    {
      label: 'Gợi ý thực đơn Việt Nam 1 ngày',
      prompt: `${profileSummaryText}\nHãy lập giúp tôi thực đơn 1 ngày (sáng, trưa, tối, bữa phụ) bằng các món ăn Việt Nam phổ biến sao cho khớp sát mục tiêu ${targetCalories} kcal và ${targetProtein}g đạm.`,
    },
    {
      label: 'Tư vấn chọn lịch tập phù hợp',
      prompt: `${profileSummaryText}\nVới chỉ số và mức vận động này, tôi nên tập theo lịch 3 buổi (Full Body), 4 buổi (Upper/Lower), 6 buổi (PPL) hay tập tại nhà? Giải thích ngắn gọn lý do.`,
    },
    {
      label: 'Dinh dưỡng trước & sau buổi tập',
      prompt: `${profileSummaryText}\nTôi nên ăn gì trước khi tập 60 phút và sau buổi tập để tối ưu mục tiêu ${goalLabelVi}?`,
    },
  ];

  const totals = foodLogs.reduce(
    (acc, item) => ({
      calories: acc.calories + item.calories,
      protein: +(acc.protein + item.protein).toFixed(1),
      carbs: +(acc.carbs + item.carbs).toFixed(1),
      fat: +(acc.fat + item.fat).toFixed(1),
    }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );

  function addPresetFood(preset: Omit<FoodLogItem, 'id'>) {
    setFoodLogs(prev => [
      ...prev,
      { ...preset, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` },
    ]);
  }

  function handleAddCustomFood(e: React.FormEvent) {
    e.preventDefault();
    const name = customName.trim();
    if (!name) return;
    const p = Math.max(0, Number(customP) || 0);
    const c = Math.max(0, Number(customC) || 0);
    const f = Math.max(0, Number(customF) || 0);
    const cal = Math.max(0, Number(customCal) || Math.round(p * 4 + c * 4 + f * 9));
    setFoodLogs(prev => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        calories: cal,
        protein: p,
        carbs: c,
        fat: f,
      },
    ]);
    setCustomName('');
    setCustomCal('');
    setCustomP('');
    setCustomC('');
    setCustomF('');
  }

  return (
    <div className="w-full space-y-6">
      {/* Compact 1-row Header + Tool Switcher (ui-ux-pro-max standard) */}
      <header className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            Chỉ số cơ thể &amp; Dinh dưỡng
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Tính toán BMI, lượng calo tiêu hao TDEE/BMR và theo dõi Macro dinh dưỡng hàng ngày.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Chọn công cụ"
          className="inline-flex flex-wrap w-fit gap-1 rounded-lg border border-border bg-muted/50 p-1 text-xs font-semibold"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTool === 'bmi'}
            onClick={() => setActiveTool('bmi')}
            className={cn(
              'cursor-pointer rounded-md px-3.5 py-1.5 transition-colors font-semibold',
              activeTool === 'bmi'
                ? 'bg-[#fcc100] text-black'
                : 'text-muted-foreground hover:bg-card hover:text-foreground',
            )}
          >
            BMI &amp; TDEE
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTool === 'macro'}
            onClick={() => setActiveTool('macro')}
            className={cn(
              'cursor-pointer rounded-md px-3.5 py-1.5 transition-colors font-semibold',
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
              'cursor-pointer rounded-md px-3.5 py-1.5 transition-colors font-semibold',
              activeTool === 'one_rm'
                ? 'bg-[#fcc100] text-black'
                : 'text-muted-foreground hover:bg-card hover:text-foreground',
            )}
          >
            Tính 1RM (Sức mạnh)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTool === 'body_fat'}
            onClick={() => setActiveTool('body_fat')}
            className={cn(
              'cursor-pointer rounded-md px-3.5 py-1.5 transition-colors font-semibold',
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
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs backdrop-blur-sm md:col-span-5">
            <div className="divide-y divide-border/60">
              {/* Giới tính */}
              <div className="flex items-center justify-between pb-5">
                <span className="text-sm font-semibold text-foreground">Giới tính</span>
                <div className="inline-grid grid-cols-2 rounded-xl border border-border/80 bg-muted/60 p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setGender('male')}
                    className={cn(
                      'cursor-pointer rounded-lg px-4 py-1.5 transition-all',
                      gender === 'male'
                        ? 'bg-[#fcc100] font-bold text-black shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Nam
                  </button>
                  <button
                    type="button"
                    onClick={() => setGender('female')}
                    className={cn(
                      'cursor-pointer rounded-lg px-4 py-1.5 transition-all',
                      gender === 'female'
                        ? 'bg-[#fcc100] font-bold text-black shadow-xs'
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
                      value={heightCm}
                      onChange={e => setHeightCm(Number(e.target.value) || 0)}
                      className="w-16 bg-transparent text-right text-2xl font-extrabold tracking-tight text-foreground focus:outline-none"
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
                <div className="flex items-baseline justify-between">
                  <label htmlFor="smartgym-weight" className="text-sm font-semibold text-foreground">
                    Cân nặng
                  </label>
                  <div className="flex items-baseline gap-1">
                    <input
                      id="smartgym-weight"
                      type="number"
                      min={30}
                      max={180}
                      step="0.5"
                      value={weightKg}
                      onChange={e => setWeightKg(Number(e.target.value) || 0)}
                      className="w-16 bg-transparent text-right text-2xl font-extrabold tracking-tight text-foreground focus:outline-none"
                    />
                    <span className="text-xs font-semibold text-muted-foreground">kg</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={35}
                  max={140}
                  step="0.5"
                  value={weightKg}
                  onChange={e => setWeightKg(Number(e.target.value))}
                  className="mt-3.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[#fcc100]"
                />
              </div>

              {/* Độ tuổi */}
              <div className="pt-5">
                <div className="flex items-baseline justify-between">
                  <label htmlFor="smartgym-age" className="text-sm font-semibold text-foreground">
                    Độ tuổi
                  </label>
                  <div className="flex items-baseline gap-1">
                    <input
                      id="smartgym-age"
                      type="number"
                      min={12}
                      max={100}
                      value={age}
                      onChange={e => setAge(Number(e.target.value) || 0)}
                      className="w-14 bg-transparent text-right text-2xl font-extrabold tracking-tight text-foreground focus:outline-none"
                    />
                    <span className="text-xs font-semibold text-muted-foreground">tuổi</span>
                  </div>
                </div>
                <input
                  type="range"
                  min={14}
                  max={85}
                  value={age}
                  onChange={e => setAge(Number(e.target.value))}
                  className="mt-3.5 h-1.5 w-full cursor-pointer appearance-none rounded-full bg-muted accent-[#fcc100]"
                />
              </div>
            </div>
          </div>

          {/* Cột phải: Hiển thị kết quả BMI & Thang đo */}
          <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-xs backdrop-blur-sm md:col-span-7">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Chỉ số khối cơ thể (BMI)
                </span>
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold',
                    bmiStatus.badge,
                  )}
                >
                  <span className={cn('h-2 w-2 rounded-full', bmiStatus.dot)} />
                  <span>{bmiStatus.label}</span>
                </span>
              </div>

              <div className="mt-3 flex items-baseline gap-3">
                <span className="text-5xl font-extrabold tracking-tight text-foreground sm:text-6xl">
                  {bmi.toFixed(1)}
                </span>
                <span className="text-sm font-semibold text-muted-foreground">kg/m²</span>
              </div>

              <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
                {bmiStatus.summary}
              </p>
            </div>

            {/* Thang đo dải màu 4 ngưỡng chuẩn y khoa */}
            <div className="my-7 sm:my-8">
              <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-muted flex">
                <div className="h-full bg-sky-500/40 w-[21%]" title="Thiếu cân (< 18.5)" />
                <div className="h-full bg-emerald-500/50 w-[30%]" title="Cân đối (18.5 - 24.9)" />
                <div className="h-full bg-amber-500/50 w-[24%]" title="Thừa cân (25.0 - 29.9)" />
                <div className="h-full bg-rose-500/50 w-[25%]" title="Béo phì (>= 30.0)" />
              </div>
              <div className="relative w-full">
                <div
                  style={{ left: `${bmiPercent}%` }}
                  className="absolute -top-3.5 h-4 w-4 -translate-x-1/2 rounded-full border-2 border-white bg-[#e0183a] shadow-md ring-2 ring-[#e0183a]/30 transition-all duration-200"
                />
              </div>
              <div className="mt-3 flex justify-between text-[11px] font-semibold text-muted-foreground">
                <span>18.5</span>
                <span className="hidden sm:inline text-emerald-600 dark:text-emerald-400">
                  Chuẩn khỏe mạnh (18.5 – 24.9)
                </span>
                <span>25.0</span>
                <span>30.0</span>
              </div>
            </div>

            {/* Hai thông số phụ: Cân nặng lý tưởng & TDEE */}
            <div className="grid grid-cols-1 gap-3.5 border-t border-border/80 pt-5 sm:grid-cols-2">
              <div className="rounded-xl border border-border/60 bg-muted/30 p-4">
                <span className="block text-xs font-semibold text-muted-foreground">
                  Cân nặng lý tưởng
                </span>
                <strong className="mt-1 block text-xl font-extrabold tracking-tight text-foreground">
                  {minIdealWeight} – {maxIdealWeight} kg
                </strong>
              </div>
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4">
                <span className="block text-xs font-semibold text-primary">
                  Năng lượng duy trì (TDEE)
                </span>
                <strong className="mt-1 block text-xl font-extrabold tracking-tight text-primary">
                  {tdee.toLocaleString('vi-VN')} kcal/ngày
                </strong>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CHẾ ĐỘ 2: CALORIES & MACRO TRACKER */}
      {activeTool === 'macro' && (
        <div className="space-y-6">
          {/* Khối trên: Cấu hình mục tiêu & Bảng đồng hồ Calo/Macro */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Cột trái: Cấu hình mục tiêu */}
            <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs backdrop-blur-sm md:col-span-5">
              <div className="space-y-5">
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Mục tiêu thể hình
                  </span>
                  <div className="mt-2.5 grid grid-cols-3 rounded-xl border border-border/80 bg-muted/50 p-1 text-xs font-semibold">
                    {GOAL_OPTIONS.map(g => (
                      <button
                        key={g.key}
                        type="button"
                        onClick={() => setGoal(g.key)}
                        className={cn(
                          'cursor-pointer rounded-lg py-2 transition-all font-semibold text-center',
                          goal === g.key
                            ? 'bg-[#fcc100] text-black shadow-xs'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="smartgym-activity" className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Mức độ vận động
                  </label>
                  <select
                    id="smartgym-activity"
                    value={activity}
                    onChange={e => setActivity(e.target.value as ActivityLevel)}
                    className="mt-2 h-10 w-full rounded-xl border border-border bg-muted/50 px-3.5 text-xs font-medium text-foreground transition-all focus:border-[#fcc100] focus:bg-card focus:outline-none focus:ring-2 focus:ring-[#e0183a]/20"
                  >
                    {ACTIVITY_OPTIONS.map(opt => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-3 border-t border-border/80 pt-4">
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Chuyển hóa nền (BMR)
                  </span>
                  <strong className="mt-0.5 block text-base font-extrabold text-foreground">
                    {bmr.toLocaleString('vi-VN')} kcal
                  </strong>
                </div>
                <div className="rounded-xl border border-border/60 bg-muted/30 p-3">
                  <span className="block text-[11px] font-medium text-muted-foreground">
                    Tiêu hao (TDEE)
                  </span>
                  <strong className="mt-0.5 block text-base font-extrabold text-foreground">
                    {tdee.toLocaleString('vi-VN')} kcal
                  </strong>
                </div>
              </div>
            </div>

            {/* Cột phải: Bảng đồng hồ Calo & 3 thanh Macro */}
            <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs backdrop-blur-sm md:col-span-7">
              <div className="flex flex-wrap items-baseline justify-between gap-4">
                <div>
                  <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    Đã nạp hôm nay
                  </span>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl">
                      {totals.calories.toLocaleString('vi-VN')}
                    </span>
                    <span className="text-sm font-semibold text-muted-foreground">
                      / {targetCalories.toLocaleString('vi-VN')} kcal
                    </span>
                  </div>
                </div>

                <div className="text-right">
                  <span className="block text-xs font-semibold uppercase tracking-wider text-primary">
                    Còn lại
                  </span>
                  <strong className="mt-1 block text-2xl font-extrabold tracking-tight text-primary sm:text-3xl">
                    {Math.max(0, targetCalories - totals.calories).toLocaleString('vi-VN')} kcal
                  </strong>
                </div>
              </div>

              {/* Thanh tiến độ năng lượng với dải màu Indigo */}
              <div className="my-6 h-2.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  style={{ width: `${Math.min(100, (totals.calories / targetCalories) * 100)}%` }}
                  className="h-full rounded-full bg-linear-to-r from-[#e0183a] to-[#c41230] transition-all duration-300"
                />
              </div>

              {/* 3 cột Macro */}
              <div className="grid grid-cols-1 gap-4 border-t border-border/80 pt-5 sm:grid-cols-3 sm:gap-6">
                <div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-foreground">Đạm (Protein)</span>
                    <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                      {totals.protein}/{targetProtein}g
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      style={{
                        width: `${Math.min(100, (totals.protein / Math.max(1, targetProtein)) * 100)}%`,
                      }}
                      className="h-full rounded-full bg-emerald-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-foreground">Tinh bột (Carbs)</span>
                    <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      {totals.carbs}/{targetCarbs}g
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      style={{
                        width: `${Math.min(100, (totals.carbs / Math.max(1, targetCarbs)) * 100)}%`,
                      }}
                      className="h-full rounded-full bg-amber-500 transition-all"
                    />
                  </div>
                </div>

                <div>
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs font-semibold text-foreground">Chất béo (Fat)</span>
                    <span className="text-xs font-semibold text-sky-600 dark:text-sky-400">
                      {totals.fat}/{targetFat}g
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      style={{
                        width: `${Math.min(100, (totals.fat / Math.max(1, targetFat)) * 100)}%`,
                      }}
                      className="h-full rounded-full bg-sky-500 transition-all"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Khối dưới: Danh sách bữa ăn & Thêm món */}
          <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
            {/* Chọn nhanh hoặc tự nhập món ăn */}
            <div className="space-y-6 rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs backdrop-blur-sm md:col-span-5">
              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Thêm nhanh món ăn
                </span>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {QUICK_FOOD_PRESETS.map(item => (
                    <button
                      key={item.name}
                      type="button"
                      onClick={() => addPresetFood(item)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-border/80 bg-muted/40 px-3 py-1.5 text-xs font-semibold text-foreground transition-all hover:border-primary/40 hover:bg-muted"
                    >
                      <Plus size={12} className="text-primary" />
                      <span>{item.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAddCustomFood} className="space-y-3.5 border-t border-border/80 pt-5">
                <span className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Tự nhập món ăn
                </span>
                <input
                  placeholder="Tên món ăn..."
                  value={customName}
                  onChange={e => setCustomName(e.target.value)}
                  required
                  className="h-10 w-full rounded-xl border border-border bg-muted/50 px-3.5 text-xs text-foreground placeholder:text-muted-foreground transition-all focus:border-[#fcc100] focus:bg-card focus:outline-none focus:ring-2 focus:ring-[#e0183a]/20"
                />
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <input
                    type="number"
                    min={0}
                    placeholder="Kcal"
                    value={customCal}
                    onChange={e => setCustomCal(e.target.value)}
                    className="h-9 rounded-xl border border-border bg-muted/50 px-2.5 text-xs text-foreground placeholder:text-muted-foreground transition-all focus:border-[#fcc100] focus:bg-card focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder="Đạm (g)"
                    value={customP}
                    onChange={e => setCustomP(e.target.value)}
                    className="h-9 rounded-xl border border-border bg-muted/50 px-2.5 text-xs text-foreground placeholder:text-muted-foreground transition-all focus:border-[#fcc100] focus:bg-card focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder="Carb (g)"
                    value={customC}
                    onChange={e => setCustomC(e.target.value)}
                    className="h-9 rounded-xl border border-border bg-muted/50 px-2.5 text-xs text-foreground placeholder:text-muted-foreground transition-all focus:border-[#fcc100] focus:bg-card focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.5"
                    placeholder="Fat (g)"
                    value={customF}
                    onChange={e => setCustomF(e.target.value)}
                    className="h-9 rounded-xl border border-border bg-muted/50 px-2.5 text-xs text-foreground placeholder:text-muted-foreground transition-all focus:border-[#fcc100] focus:bg-card focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="h-10 w-full cursor-pointer rounded-xl bg-[#e0183a] text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#c41230]"
                >
                  Thêm vào hôm nay
                </button>
              </form>
            </div>

            {/* Danh sách bữa ăn đã thêm */}
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs backdrop-blur-sm md:col-span-7">
              <div className="flex items-center justify-between border-b border-border/80 pb-3.5">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Bữa ăn hôm nay ({foodLogs.length})
                </span>
                {foodLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFoodLogs([])}
                    className="inline-flex items-center gap-1.5 cursor-pointer text-xs font-semibold text-primary hover:text-primary/80 transition-colors"
                  >
                    <RotateCcw size={13} />
                    <span>Đặt lại</span>
                  </button>
                )}
              </div>

              {foodLogs.length === 0 ? (
                <div className="py-16 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                    <Flame size={20} />
                  </div>
                  <p className="m-0 mt-3 text-sm font-semibold text-foreground">
                    Chưa có thực phẩm nào được ghi nhận hôm nay
                  </p>
                  <p className="m-0 mt-1 text-xs text-muted-foreground">
                    Chọn các món ăn nhanh hoặc tự nhập ở bảng bên trái.
                  </p>
                </div>
              ) : (
                <ul className="m-0 divide-y divide-border/60 list-none p-0">
                  {foodLogs.map(item => (
                    <li key={item.id} className="m-0 flex items-center justify-between py-3.5">
                      <div>
                        <span className="block text-sm font-semibold text-foreground">
                          {item.name}
                        </span>
                        <span className="mt-0.5 block text-xs text-muted-foreground">
                          {item.protein}g đạm · {item.carbs}g tinh bột · {item.fat}g chất béo
                        </span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="rounded-lg border border-primary/20 bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary">
                          {item.calories} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() => setFoodLogs(prev => prev.filter(x => x.id !== item.id))}
                          aria-label={`Xoá ${item.name}`}
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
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
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs md:col-span-5 space-y-5">
              <div>
                <h2 className="text-base font-bold text-foreground">Thông số buổi tập hiện tại</h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Nhập mức tạ và số lần lặp tối đa bạn thực hiện được ở 1 hiệp.
                </p>
              </div>

              <div className="space-y-4">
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

            <div className="rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs md:col-span-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                    SỨC MẠNH TỐI ĐA ƯỚC TÍNH (1RM)
                  </span>
                  <p className="mt-1 text-4xl font-extrabold tabular-nums text-foreground">
                    {oneRm.toFixed(1)} <span className="text-lg font-semibold text-muted-foreground">kg</span>
                  </p>
                </div>
                <span className="rounded-lg border border-border bg-muted/40 px-3 py-1.5 font-mono text-xs text-muted-foreground">
                  Dựa trên {safeW}kg × {safeR} rep
                </span>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Bảng phân bổ mức tạ gợi ý theo mục tiêu
                </h3>
                <div className="divide-y divide-border/70 rounded-xl border border-border">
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
                          {load.toFixed(1)} kg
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
      {activeTool === 'body_fat' && (() => {
        const h = Math.max(120, Number(heightCm) || 172);
        const w = Math.max(30, Number(weightKg) || 68);
        const neck = Math.max(20, Number(neckCm) || 37);
        const waist = Math.max(40, Number(waistCm) || 80);
        const hip = Math.max(50, Number(hipCm) || 94);

        const rawBf =
          gender === 'male'
            ? 495 / (1.0324 - 0.19077 * Math.log10(Math.max(5, waist - neck)) + 0.15456 * Math.log10(h)) - 450
            : 495 / (1.29579 - 0.35004 * Math.log10(Math.max(5, waist + hip - neck)) + 0.22100 * Math.log10(h)) - 450;
        const bf = Math.max(3, Math.min(60, Number.isFinite(rawBf) ? rawBf : 18));
        const fatMass = (w * bf) / 100;
        const leanMass = w - fatMass;

        const bfCategory =
          gender === 'male'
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
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs md:col-span-5 space-y-4">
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
                    value={gender}
                    onChange={e => setGender(e.target.value as Gender)}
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
                    value={heightCm}
                    onChange={e => setHeightCm(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-muted-foreground">Cân nặng (kg)</span>
                  <input
                    type="number"
                    min={30}
                    max={250}
                    value={weightKg}
                    onChange={e => setWeightKg(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-muted-foreground">Vòng cổ (cm)</span>
                  <input
                    type="number"
                    min={20}
                    max={70}
                    value={neckCm}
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
                    value={waistCm}
                    onChange={e => setWaistCm(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground"
                  />
                </label>
                {gender === 'female' && (
                  <label className="space-y-1">
                    <span className="block text-muted-foreground">Vòng hông (cm)</span>
                    <input
                      type="number"
                      min={50}
                      max={180}
                      value={hipCm}
                      onChange={e => setHipCm(Number(e.target.value))}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 font-mono text-xs text-foreground"
                    />
                  </label>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card p-5 sm:p-7 shadow-xs md:col-span-7 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                <div>
                  <span className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#9c7200] dark:text-[#fcc100]">
                    TỶ LỆ MỠ CƠ THỂ ƯỚC TÍNH
                  </span>
                  <p className="mt-1 text-4xl font-extrabold tabular-nums text-foreground">
                    {bf.toFixed(1)}<span className="text-xl font-semibold text-muted-foreground">%</span>
                  </p>
                </div>
                <span className="rounded-full border border-[#fcc100]/40 bg-[#fcc100]/15 px-3.5 py-1 text-xs font-bold text-[#9c7200] dark:text-[#fcc100]">
                  {bfCategory}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-muted/25 p-4">
                  <span className="font-mono text-[11px] uppercase text-muted-foreground">Khối lượng cơ nạc (LBM)</span>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                    {leanMass.toFixed(1)} kg
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-muted/25 p-4">
                  <span className="font-mono text-[11px] uppercase text-muted-foreground">Khối lượng mỡ</span>
                  <p className="mt-1 text-2xl font-bold tabular-nums text-amber-600 dark:text-amber-400">
                    {fatMass.toFixed(1)} kg
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs">
                <p className="font-bold text-foreground">Thang tham chiếu % Mỡ cơ thể (ACE)</p>
                <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] text-muted-foreground sm:grid-cols-4">
                  <div>Vận động viên: <strong className="text-foreground">{gender === 'male' ? '6–13%' : '14–20%'}</strong></div>
                  <div>Săn chắc: <strong className="text-foreground">{gender === 'male' ? '14–17%' : '21–24%'}</strong></div>
                  <div>Trung bình: <strong className="text-foreground">{gender === 'male' ? '18–24%' : '25–31%'}</strong></div>
                  <div>Thừa mỡ: <strong className="text-foreground">{gender === 'male' ? '25%+' : '32%+'}</strong></div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span>Đồng bộ chỉ số BMI, TDEE &amp; Macro vào tài khoản của bạn</span>
          {savedGoalAt && (
            <span className="inline-flex items-center gap-1 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
              <Check size={12} /> Đã lưu mục tiêu
            </span>
          )}
          {saveGoalMsg && (
            <span className={saveGoalMsg.ok ? 'font-medium text-emerald-600 dark:text-emerald-400' : 'font-medium text-destructive'}>
              · {saveGoalMsg.text}
            </span>
          )}
        </div>
        <button
          type="button"
          disabled={savingGoal}
          onClick={() => void handleSaveGoal()}
          className="inline-flex h-9 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#fcc100] px-4 text-xs font-bold text-black transition-colors hover:bg-[#ffd429] disabled:opacity-60"
        >
          {savingGoal ? <Loader2 size={14} className="animate-spin" /> : <BookmarkCheck size={14} />}
          <span>{savedGoalAt ? 'Cập nhật mục tiêu' : 'Lưu làm mục tiêu'}</span>
        </button>
      </div>
      <section aria-label="Hướng dẫn nhanh đọc chỉ số" className="grid grid-cols-1 gap-4 pt-2 md:grid-cols-3">
        <div className="rounded-xl border border-border bg-card/60 p-4 text-xs">
          <h3 className="font-bold text-foreground">1. BMI &amp; TDEE dùng khi nào?</h3>
          <p className="mt-1.5 leading-relaxed text-muted-foreground">
            <strong>TDEE</strong> là tổng calo đốt mỗi ngày. Muốn <strong>giảm mỡ</strong> hãy ăn thấp hơn TDEE khoảng 350–500 kcal; muốn <strong>tăng cơ</strong> hãy ăn dư 250–350 kcal kết hợp tập kháng lực.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card/60 p-4 text-xs">
          <h3 className="font-bold text-foreground">2. Tính 1RM để chọn mức tạ</h3>
          <p className="mt-1.5 leading-relaxed text-muted-foreground">
            Không cần thử nâng tối đa 1 lần dễ chấn thương — chỉ cần nhập mức tạ bạn đẩy được 5–10 lần, hệ thống sẽ tính ra <strong>75–85% 1RM</strong> tối ưu cho mục tiêu tăng cơ &amp; sức mạnh.
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card/60 p-4 text-xs">
          <h3 className="font-bold text-foreground">3. Vì sao nên đo % Mỡ (US Navy)?</h3>
          <p className="mt-1.5 leading-relaxed text-muted-foreground">
            Người tập gym nhiều cơ bắp thường có BMI cao dù thân hình săn chắc. Công thức <strong>US Navy</strong> dựa trên vòng cổ và vòng eo giúp phân biệt rõ khối lượng cơ nạc (LBM) và mỡ thừa.
          </p>
        </div>
      </section>
    </div>
  );
}

