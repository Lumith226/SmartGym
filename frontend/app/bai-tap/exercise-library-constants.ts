import { type WorkoutType } from '../catalog';

export const WORKOUT_TYPES: { id: WorkoutType; label: string }[] = [
  { id: 'STRENGTH', label: 'Sức mạnh (Strength)' },
  { id: 'CARDIO', label: 'Tim mạch (Cardio)' },
  { id: 'HIIT', label: 'Đốt mỡ (HIIT)' },
  { id: 'CORE', label: 'Trọng tâm (Core)' },
  { id: 'STRETCHING', label: 'Giãn cơ (Stretching)' },
];

export const DIFFICULTY_LEVELS: { id: 1 | 2 | 3 | 4 | 5; label: string; text: string; bg: string }[] = [
  { id: 1, label: 'Cấp I — Nhập môn', text: 'CẤP I', bg: '#38bdf8' },
  { id: 2, label: 'Cấp II — Căn bản', text: 'CẤP II', bg: '#10b981' },
  { id: 3, label: 'Cấp III — Trung cấp', text: 'CẤP III', bg: '#f59e0b' },
  { id: 4, label: 'Cấp IV — Nâng cao', text: 'CẤP IV', bg: '#f97316' },
  { id: 5, label: 'Cấp V — Chuyên nghiệp', text: 'CẤP V', bg: '#ef4444' },
];
