'use client';

import { SlidersHorizontal, X } from 'lucide-react';
import { type CatalogFacets, type TaxonomyItem } from '../catalog';
import { DIFFICULTY_LEVELS, WORKOUT_TYPES } from './exercise-library-constants';

interface ExerciseFilterDrawerProps {
  pending: boolean;
  facets?: CatalogFacets;
  equipmentList: TaxonomyItem[];
  selectedTypes: string[];
  selectedDifficulties: number[];
  selectedEquipment: string[];
  onToggleFilter: <T extends string | number>(
    paramKey: string,
    legacyKey: string,
    currentValues: T[],
    value: T,
  ) => void;
  onClear: () => void;
  onClose: () => void;
}

export function ExerciseFilterDrawer({
  pending,
  facets,
  equipmentList,
  selectedTypes,
  selectedDifficulties,
  selectedEquipment,
  onToggleFilter,
  onClear,
  onClose,
}: ExerciseFilterDrawerProps) {
  return (
    <>
      <div
        className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-xs animate-in fade-in-0 duration-200"
        onClick={onClose}
      />
      <aside
        aria-label="Bộ lọc chi tiết"
        className="fixed inset-y-0 right-0 z-[110] flex w-[360px] max-w-[85vw] flex-col border-l border-[#e2e8f0] bg-white shadow-2xl animate-in slide-in-from-right duration-200 dark:border-[#232736] dark:bg-[#141721]"
      >
        <div className="flex items-center justify-between border-b border-[#e2e8f0] px-5 py-4 dark:border-[#232736]">
          <div className="flex items-center gap-2 text-[14px] font-bold">
            <SlidersHorizontal size={16} className="text-[#b38600] dark:text-[#fcc100]" aria-hidden="true" />
            <span>BỘ LỌC CHI TIẾT</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng bộ lọc"
            className="rounded-md p-1.5 text-[#94a3b8] hover:bg-slate-100 hover:text-[#0f172a] dark:text-[#596277] dark:hover:bg-[#1b1f2c] dark:hover:text-[#f1f3f9]"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          <div>
            <div className="mb-2.5 tabular-nums text-[11px] font-semibold text-[#94a3b8] dark:text-[#596277]">
              Loại hình bài tập
            </div>
            <div className="space-y-2">
              {WORKOUT_TYPES.map(type => {
                const checked = selectedTypes.includes(type.id);
                const count = facets?.workoutTypes?.[type.id] ?? 0;
                return (
                  <label
                    key={type.id}
                    className="flex cursor-pointer items-center justify-between rounded-[6px] border border-[#edf2f7] bg-[#f8fafc] px-3 py-2 text-[12.5px] transition-colors hover:bg-slate-100 dark:border-[#1c202d] dark:bg-[#151822] dark:hover:bg-[#1b1f2c] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        disabled={pending || (count === 0 && !checked)}
                        checked={checked}
                        onChange={() => onToggleFilter('workoutTypes', 'workoutType', selectedTypes, type.id)}
                        className="h-4 w-4 rounded accent-[#fcc100]"
                      />
                      <span className="font-medium">{type.label}</span>
                    </div>
                    <span className="tabular-nums text-[11px] text-[#94a3b8] dark:text-[#596277]">
                      {count}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-2.5 tabular-nums text-[11px] font-semibold text-[#94a3b8] dark:text-[#596277]">
              Mức độ kỹ thuật
            </div>
            <div className="space-y-2">
              {DIFFICULTY_LEVELS.map(level => {
                const checked = selectedDifficulties.includes(level.id);
                const count = facets?.difficulties?.[String(level.id)] ?? 0;
                return (
                  <label
                    key={level.id}
                    className="flex cursor-pointer items-center justify-between rounded-[6px] border border-[#edf2f7] bg-[#f8fafc] px-3 py-2 text-[12.5px] transition-colors hover:bg-slate-100 dark:border-[#1c202d] dark:bg-[#151822] dark:hover:bg-[#1b1f2c] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        disabled={pending || (count === 0 && !checked)}
                        checked={checked}
                        onChange={() => onToggleFilter('difficulties', 'difficulty', selectedDifficulties, level.id)}
                        className="h-4 w-4 rounded accent-[#fcc100]"
                      />
                      <span className="font-medium">{level.label}</span>
                    </div>
                    <span className="tabular-nums text-[11px] text-[#94a3b8] dark:text-[#596277]">
                      {count}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {equipmentList.length > 0 && (
            <div>
              <div className="mb-2.5 tabular-nums text-[11px] font-semibold text-[#94a3b8] dark:text-[#596277]">
                Thiết bị & Dụng cụ
              </div>
              <div className="space-y-2">
                {equipmentList.map(item => {
                  const checked = selectedEquipment.includes(item.id);
                  const count = facets?.equipment?.[item.id] ?? 0;
                  return (
                    <label
                      key={item.id}
                      className="flex cursor-pointer items-center justify-between rounded-[6px] border border-[#edf2f7] bg-[#f8fafc] px-3 py-2 text-[12.5px] transition-colors hover:bg-slate-100 dark:border-[#1c202d] dark:bg-[#151822] dark:hover:bg-[#1b1f2c] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-40"
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          disabled={pending || (count === 0 && !checked)}
                          checked={checked}
                          onChange={() => onToggleFilter('equipmentIds', 'equipmentId', selectedEquipment, item.id)}
                          className="h-4 w-4 rounded accent-[#fcc100]"
                        />
                        <span className="font-medium">{item.labelVi}</span>
                      </div>
                      <span className="tabular-nums text-[11px] text-[#94a3b8] dark:text-[#596277]">
                        {count}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2.5 border-t border-[#e2e8f0] p-4 dark:border-[#232736]">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-[8px] bg-[#fcc100] py-2.5 text-[13px] font-bold text-black shadow-md hover:bg-[#e6b000]"
          >
            Áp dụng bộ lọc
          </button>
          <button
            type="button"
            onClick={onClear}
            className="rounded-[8px] border border-[#e2e8f0] px-4 py-2.5 text-[13px] font-medium text-[#475569] hover:bg-slate-100 dark:border-[#232736] dark:text-[#9098ac]"
          >
            Xóa
          </button>
        </div>
      </aside>
    </>
  );
}
