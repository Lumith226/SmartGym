'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  Activity,
  Check,
  Dumbbell,
  Flame,
  HeartPulse,
  Layers,
  Minus,
  Plus,
  ShieldCheck,
  Sparkles,
  StretchHorizontal,
  User,
  Weight,
  Zap,
} from 'lucide-react';
import { bodyRegions, hairOutline, headOutline, outline, type BodySide } from './muscle-map-regions';
import { cn } from '../lib/utils';
import type { CatalogFacets } from './catalog';
import dynamic from 'next/dynamic';

const BodyMap3D = dynamic(
  () => import('../components/body-map-3d').then(mod => mod.BodyMap3D),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center text-xs text-muted-foreground">
        Đang khởi tạo không gian 3D...
      </div>
    ),
  },
);

export type MuscleGroup = { id: string; labelVi: string; svgRegions: string[] };

type EquipmentFilterItem = {
  key: string;
  paramKey: 'equipmentId' | 'workoutType' | 'focusArea';
  paramValue: string;
  label: string;
  icon: typeof Dumbbell;
};

const EQUIPMENT_PANEL_ITEMS: EquipmentFilterItem[] = [
  { key: 'featured', paramKey: 'workoutType', paramValue: '', label: 'Nổi bật', icon: Sparkles },
  { key: 'barbell', paramKey: 'equipmentId', paramValue: 'barbell', label: 'Thanh tạ', icon: Dumbbell },
  { key: 'bench', paramKey: 'equipmentId', paramValue: 'bench', label: 'Ghế đẩy', icon: Layers },
  { key: 'bodyweight', paramKey: 'equipmentId', paramValue: 'bodyweight', label: 'Tự trọng', icon: User },
  { key: 'rack', paramKey: 'equipmentId', paramValue: 'rack', label: 'Giá đỡ tạ', icon: Weight },
  { key: 'stretching', paramKey: 'workoutType', paramValue: 'stretching', label: 'Giãn cơ', icon: StretchHorizontal },
  { key: 'pull_up_bar', paramKey: 'equipmentId', paramValue: 'pull_up_bar', label: 'Xà đơn', icon: ShieldCheck },
  { key: 'strength', paramKey: 'workoutType', paramValue: 'strength', label: 'Sức mạnh', icon: Zap },
  { key: 'core', paramKey: 'workoutType', paramValue: 'core', label: 'Yoga / Core', icon: Activity },
  { key: 'cardio', paramKey: 'workoutType', paramValue: 'cardio', label: 'Tim mạch', icon: HeartPulse },
  { key: 'hiit', paramKey: 'workoutType', paramValue: 'hiit', label: 'Đốt mỡ HIIT', icon: Flame },
  { key: 'full_body', paramKey: 'focusArea', paramValue: 'full_body', label: 'Toàn thân', icon: User },
];

function mappedRegions(groups: MuscleGroup[], side: BodySide) {
  const explicit = new Map(groups.flatMap(group => group.svgRegions.map(key => [key, group] as const)));
  const defaults = new Map(groups.filter(group => !group.svgRegions.length).map(group => [group.id, group]));
  const mapped = new Map<string, { group: MuscleGroup; regions: (typeof bodyRegions)[BodySide] }>();
  for (const region of bodyRegions[side]) {
    const group = explicit.get(region.key) ?? defaults.get(region.groupId);
    if (!group) continue;
    if (!mapped.has(group.id)) mapped.set(group.id, { group, regions: [] });
    mapped.get(group.id)!.regions.push(region);
  }
  return [...mapped.values()];
}

export function MuscleMap({
  groups,
  query,
  basePath = '/bai-tap',
  facets,
}: {
  groups: MuscleGroup[];
  query: string;
  basePath?: string;
  /** Library counts: a muscle group or filter without exercises is dimmed instead of opening an empty list. */
  facets?: CatalogFacets;
}) {
  const router = useRouter();
  const [hoveredGroup, setHoveredGroup] = useState<MuscleGroup | null>(null);
  const [active, setActive] = useState<string>();
  const [ready, setReady] = useState(false);
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');
  const [equipmentOpen, setEquipmentOpen] = useState(true);
  const [mobileSide, setMobileSide] = useState<BodySide>('front');

  const initialParams = new URLSearchParams(query);
  const [selectedEquipmentId, setSelectedEquipmentId] = useState<string>(
    initialParams.get('equipmentId') ?? '',
  );
  const [selectedWorkoutType, setSelectedWorkoutType] = useState<string>(
    initialParams.get('workoutType') ?? '',
  );
  const [selectedFocusArea, setSelectedFocusArea] = useState<string>(
    initialParams.get('focusArea') ?? '',
  );

  useEffect(() => setReady(true), []);
  const [notice, setNotice] = useState('');
  const muscleCount = (id: string) => (facets ? facets.muscleGroups[id] ?? 0 : undefined);
  const itemCount = (item: EquipmentFilterItem) => {
    if (!facets || item.key === 'featured') return undefined;
    if (item.paramKey === 'equipmentId') return facets.equipment[item.paramValue] ?? 0;
    if (item.paramKey === 'workoutType') return facets.workoutTypes[item.paramValue.toUpperCase()] ?? 0;
    return facets.focusAreas[item.paramValue.toUpperCase()] ?? 0;
  };

  const nodes = useRef(new Map<string, SVGGElement>());
  const selectedId = initialParams.get('muscleGroupId');
  const selected = groups.find(group => group.id === selectedId);

  const frontControls = mappedRegions(groups, 'front');
  const backControls = mappedRegions(groups, 'back');
  const allControls = [...frontControls, ...backControls];
  const activeId =
    [active, selectedId].find(id => allControls.some(({ group }) => group.id === id)) ??
    allControls[0]?.group.id;

  function buildTargetHref(muscleGroupId?: string) {
    const params = new URLSearchParams();
    if (muscleGroupId) params.set('muscleGroupId', muscleGroupId);
    if (selectedEquipmentId) params.set('equipmentId', selectedEquipmentId);
    if (selectedWorkoutType) params.set('workoutType', selectedWorkoutType);
    if (selectedFocusArea) params.set('focusArea', selectedFocusArea);
    const search = params.toString();
    return search ? `${basePath}?${search}` : basePath;
  }

  function choose(id: string) {
    setActive(id);
    if (muscleCount(id) === 0) {
      setNotice(`Thư viện chưa có bài tập cho nhóm ${groups.find(g => g.id === id)?.labelVi ?? 'cơ này'}.`);
      return;
    }
    router.push(buildTargetHref(id));
  }

  function toggleEquipmentItem(item: EquipmentFilterItem) {
    if (item.key === 'featured') {
      setSelectedEquipmentId('');
      setSelectedWorkoutType('');
      setSelectedFocusArea('');
      return;
    }
    if (item.paramKey === 'equipmentId') {
      setSelectedEquipmentId(prev => (prev === item.paramValue ? '' : item.paramValue));
    } else if (item.paramKey === 'workoutType') {
      setSelectedWorkoutType(prev => (prev === item.paramValue ? '' : item.paramValue));
    } else if (item.paramKey === 'focusArea') {
      setSelectedFocusArea(prev => (prev === item.paramValue ? '' : item.paramValue));
    }
  }

  function isItemChecked(item: EquipmentFilterItem) {
    if (item.key === 'featured') {
      return !selectedEquipmentId && !selectedWorkoutType && !selectedFocusArea;
    }
    if (item.paramKey === 'equipmentId') return selectedEquipmentId === item.paramValue;
    if (item.paramKey === 'workoutType') return selectedWorkoutType === item.paramValue;
    if (item.paramKey === 'focusArea') return selectedFocusArea === item.paramValue;
    return false;
  }

  function keyDown(event: KeyboardEvent<SVGGElement>, controls: typeof frontControls, index: number, side: BodySide) {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) choose(controls[index].group.id);
      return;
    }
    const count = controls.length;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (index + 1) % count;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (index - 1 + count) % count;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = count - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    nodes.current.get(side + ':' + controls[next].group.id)?.focus();
  }

  function renderBodyFigure(side: BodySide, controls: typeof frontControls) {
    return (
      <div
        key={side}
        className={cn(
          'relative flex-col items-center justify-center',
          mobileSide === side ? 'flex' : 'hidden sm:flex',
        )}
      >
        <svg
          className="muscle-map-svg block h-[58dvh] max-h-[540px] min-h-[360px] w-auto max-w-full select-none sm:h-[68dvh] sm:max-h-[680px] sm:min-h-[460px] lg:h-[calc(100dvh-7.5rem)] lg:max-h-[820px] lg:min-h-[560px]"
          viewBox="0 0 280 500"
          width="280"
          height="500"
          role="group"
          aria-label={side === 'front' ? 'Mặt trước cơ thể' : 'Mặt sau cơ thể'}
        >
          {/* Khung giải phẫu kiểu MuscleWiki: phần khung xương rỗng nền + viền sắc nét */}
          <g aria-hidden="true">
            {/* Khung thân nền */}
            <path
              d={outline}
              className="fill-transparent stroke-[#4a4843] dark:stroke-white/85 transition-colors"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            {/* Đầu & Cổ */}
            <path
              d={headOutline}
              className="fill-background stroke-[#4a4843] dark:fill-[#111111] dark:stroke-white/85 transition-colors"
              strokeWidth="1.75"
              strokeLinejoin="round"
            />
            {/* Tóc */}
            <path
              d={hairOutline}
              className="fill-[#4a4843]/15 stroke-[#4a4843] dark:fill-white/10 dark:stroke-white/85 transition-colors"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
            {/* Cơ cầu vai cổ (Neck traps) */}
            <path
              d="M126 83 L105 99 L126 95 Z M154 83 L175 99 L154 95 Z"
              className="fill-[#b8b3aa] stroke-[#4a4843] dark:fill-[#6e6a6a] dark:stroke-white/85 transition-colors"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            {/* Bàn tay trái & phải */}
            <path
              d="M25 241 L12 262 C9 270 12 277 17 279 C21 279 25 274 28 267 L33 277 C37 278 41 273 40 264 L39 249 Z M255 241 L268 262 C271 270 268 277 263 279 C259 279 255 274 252 267 L247 277 C243 278 239 273 240 264 L241 249 Z"
              className="fill-transparent stroke-[#4a4843] dark:stroke-white/85 transition-colors"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </g>

          {/* Các mảng nhóm cơ tương tác: nền xám trung tính sắc nét -> sáng vàng #fcc100 khi hover/chọn */}
          {controls.map(({ group, regions }, index) => {
            const isSelected = selected?.id === group.id;
            const isHovered = hoveredGroup?.id === group.id;
            const empty = muscleCount(group.id) === 0;
            return (
              <g
                key={`${side}-${group.id}`}
                role={ready ? 'button' : undefined}
                className={cn(
                  'muscle-map-region cursor-pointer transition-colors duration-150',
                  isSelected
                    ? 'fill-[#fcc100] stroke-[#111111] dark:fill-[#fcc100] dark:stroke-white'
                    : isHovered
                      ? 'fill-[#ffd429] stroke-[#111111] dark:fill-[#fcc100] dark:stroke-white'
                      : 'fill-[#c8c3b8] stroke-[#4a4843] hover:fill-[#fcc100] dark:fill-[#6e6a6a] dark:stroke-white/90 dark:hover:fill-[#fcc100]',
                )}
                style={{
                  strokeWidth: isSelected || isHovered ? 2 : 1.5,
                  opacity: empty && !isSelected ? 0.4 : undefined,
                }}
                aria-label={empty ? `${group.labelVi} (chưa có bài tập)` : group.labelVi}
                aria-disabled={ready && empty ? true : undefined}
                aria-pressed={ready ? isSelected : undefined}
                tabIndex={ready ? (activeId === group.id ? 0 : -1) : undefined}
                ref={node => {
                  const key = side + ':' + group.id;
                  if (node) nodes.current.set(key, node);
                  else nodes.current.delete(key);
                }}
                onMouseEnter={() => { setHoveredGroup(group); setNotice(''); }}
                onMouseLeave={() => setHoveredGroup(prev => (prev?.id === group.id ? null : prev))}
                onFocus={() => {
                  setActive(group.id);
                  setHoveredGroup(group);
                }}
                onClick={() => choose(group.id)}
                onKeyDown={event => keyDown(event, controls, index, side)}
              >
                <title>{empty ? `${group.labelVi} — chưa có bài tập` : group.labelVi}</title>
                {regions.map(region => (
                  <g key={region.key} aria-hidden="true">
                    <path d={region.path} strokeLinejoin="round" />
                    {region.paired && (
                      <path
                        d={region.path}
                        transform="translate(280 0) scale(-1 1)"
                        strokeLinejoin="round"
                      />
                    )}
                  </g>
                ))}

                {/* Rãnh múi cơ bụng 6-pack mặt trước */}
                {side === 'front' && group.id === 'core' && (
                  <path
                    aria-hidden="true"
                    d="M140 156 V254 M123 176 Q140 173 157 176 M121 196 Q140 193 159 196 M123 216 Q140 213 157 216"
                    fill="none"
                    className="stroke-white/80 dark:stroke-white/40"
                    strokeWidth="1.65"
                    strokeLinecap="round"
                  />
                )}
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  const liveGroup = hoveredGroup ?? selected;
  const liveCount = liveGroup ? muscleCount(liveGroup.id) : undefined;

  return (
    <section
      id="ban-do-co-the"
      aria-label="Bản đồ cơ thể tương tác"
      className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col justify-center px-4 py-6 sm:px-6 lg:px-10"
    >
      <h1 className="sr-only">Bản đồ cơ thể tương tác SmartGym</h1>

      {/* Bố cục chuẩn MuscleWiki: 2 hình giải phẫu chiếm ~68% chiều rộng bên trái, 1 panel điều khiển duy nhất bên phải */}
      <div className="grid w-full grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_366px] lg:gap-10">
        {/* Cột trái: Mô hình giải phẫu 2D (Mặt trước + Mặt sau sát nhau) hoặc 3D */}
        <div className="min-w-0">
          {viewMode === '2d' ? (
            <div className="space-y-4">
              {/* Thanh chuyển Mặt trước / Mặt sau trên điện thoại (<640px) */}
              <div className="flex justify-center sm:hidden">
                <div className="inline-grid w-full max-w-[260px] grid-cols-2 rounded-[6px] border border-border bg-muted p-1 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setMobileSide('front')}
                    className={cn(
                      'cursor-pointer rounded-[4px] py-1.5 transition-all',
                      mobileSide === 'front'
                        ? 'bg-card font-semibold text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Mặt trước
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileSide('back')}
                    className={cn(
                      'cursor-pointer rounded-[4px] py-1.5 transition-all',
                      mobileSide === 'back'
                        ? 'bg-card font-semibold text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Mặt sau
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-center gap-2 sm:gap-6 lg:gap-8">
                {renderBodyFigure('front', frontControls)}
                {renderBodyFigure('back', backControls)}
              </div>
            </div>
          ) : (
            <div className="relative flex h-[60dvh] w-full items-center justify-center overflow-hidden select-none sm:h-[68dvh] lg:h-[calc(100dvh-7.5rem)] lg:max-h-[820px]">
              <BodyMap3D
                groups={groups}
                activeId={selected?.id || active}
                onSelect={choose}
                onHover={setHoveredGroup}
              />
            </div>
          )}
        </div>

        {/* Cột phải: Panel điều khiển tối giản, ít chữ */}
        <aside className="overflow-hidden rounded-[10px] border border-border bg-card text-card-foreground lg:sticky lg:top-24">
          {/* 1 hàng tiêu đề gọn: Bộ lọc + chuyển 2D/3D */}
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <h2 className="text-sm font-bold tracking-tight text-foreground">
              Bộ lọc
            </h2>
            <div
              role="tablist"
              aria-label="Chế độ hiển thị bản đồ"
              className="inline-flex items-center rounded-[4px] border border-border bg-muted/70 p-0.5 text-xs font-semibold"
            >
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === '2d'}
                onClick={() => setViewMode('2d')}
                className={cn(
                  'cursor-pointer rounded-[3px] px-2.5 py-1 transition-colors',
                  viewMode === '2d'
                    ? 'bg-[#fcc100] text-black'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                2D
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === '3d'}
                onClick={() => setViewMode('3d')}
                className={cn(
                  'cursor-pointer rounded-[3px] px-2.5 py-1 transition-colors',
                  viewMode === '3d'
                    ? 'bg-[#fcc100] text-black'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                3D
              </button>
            </div>
          </div>

          {/* Lưới 2 cột tối giản: Icon + Nhãn + Số bài (bỏ checkbox kép thừa) */}
          <div className="grid grid-cols-2 gap-1.5 p-3">
            {EQUIPMENT_PANEL_ITEMS.map(item => {
              const Icon = item.icon;
              const checked = isItemChecked(item);
              const count = itemCount(item);
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => toggleEquipmentItem(item)}
                  disabled={count === 0 && !checked}
                  aria-pressed={checked}
                  title={count === 0 ? 'Chưa có bài tập' : undefined}
                  aria-label={count === undefined ? item.label : count ? `${item.label}, ${count} bài` : `${item.label}, chưa có bài tập`}
                  className={cn(
                    'disabled:cursor-not-allowed disabled:opacity-35',
                    'group flex cursor-pointer items-center gap-2 rounded-[6px] border px-2.5 py-2 text-left text-[13px] transition-colors',
                    checked
                      ? 'border-[#fcc100] bg-[#fcc100]/15 font-semibold text-[#8a6500] dark:text-[#fcc100]'
                      : 'border-transparent font-medium text-foreground/85 hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <Icon
                    size={14}
                    className={cn(
                      'shrink-0 transition-colors',
                      checked ? 'text-[#8a6500] dark:text-[#fcc100]' : 'text-muted-foreground group-hover:text-foreground',
                    )}
                  />
                  <span className="truncate">{item.label}</span>
                  {count !== undefined && (
                    <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Chỉ hiện 1 dòng gọn khi đang rê/chọn nhóm cơ hoặc có thông báo */}
          {(liveGroup || notice) && (
            <div
              role="status"
              className="flex items-center justify-between gap-2 border-t border-border bg-muted/30 px-4 py-2.5 text-xs"
            >
              {liveGroup ? (
                <>
                  <span className="flex min-w-0 items-center gap-2 font-semibold text-foreground">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#fcc100]" aria-hidden="true" />
                    <span className="truncate">{liveGroup.labelVi}</span>
                  </span>
                  {liveCount !== undefined && (
                    <span className="shrink-0 font-mono text-[11px] font-semibold tabular-nums text-[#8a6500] dark:text-[#fcc100]">
                      {liveCount} bài
                    </span>
                  )}
                </>
              ) : (
                <span className="text-muted-foreground">{notice}</span>
              )}
            </div>
          )}
        </aside>
      </div>
    </section>
  );
}


