import type { V4LabelKind } from './pose-studio-contracts';

export type LabelResultRow = {
  key: string;
  probability: number | null;
  threshold?: number | null;
  detected?: boolean;
  supported?: boolean;
  kind?: V4LabelKind;
  status?: string;
};

export const poseStartupMessages: Record<string, string> = {
  checking_runtime: 'Windows đang kiểm tra môi trường chạy Pose.',
  checking_gpu: 'Đang chuẩn bị DirectML và kiểm tra GPU.',
  warming_gpu: 'Đang nạp mô hình và chạy thử bằng DirectML.',
  starting_cpu: 'DirectML gặp lỗi. Đang khởi động Pose bằng CPU.',
  failed: 'Pose Engine khởi động thất bại. Windows sẽ thử chạy lại.',
  stopped: 'Pose Engine đã dừng. Đang chờ Windows khởi động lại.',
};

export type InferencePayload = {
  status?: string;
  scope?: string;
  is_multihead?: boolean;
  class_code?: string;
  probabilities?: Record<string, number>;
  label_results?: LabelResultRow[];
  feedback_vi?: string;
  review_notes?: string[];
  quality?: { valid_frame_ratio: number };
};

export function formatSeconds(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export interface ExercisePickerItem {
  id: string;
  name: string;
  isPoseSupported: boolean;
  enabled: boolean;
  shortcutIndex?: number;
  slug?: string;
}

export const noDisabledExercises: string[] = [];
