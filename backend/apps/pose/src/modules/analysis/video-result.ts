import { validateRaw, type Model } from '../../contract.js';

export type VideoOutcome = { repCount: number | null; reps: { sequence: number; endedAtMs: number }[]; note: string; assessed: boolean };

/**
 * Checks a whole-video engine answer and reads its reps. The engine answers in one of three shapes:
 * "video_reps" (labels describe the last completed rep; every rep is in rep_results), "video" with
 * rep_count 0 (no completed rep, reported as no count; the label table is empty when the video was otherwise usable), or a
 * plain "video" answer that does not count reps. `raw.scope` is rewritten to what its labels describe.
 */
export function readVideoResult(model: Model, value: unknown): VideoOutcome {
  const raw = value as Record<string, any>;
  if (raw?.scope === 'video_reps') {
    const rows: unknown = raw.rep_results;
    if (!Array.isArray(rows) || !rows.length || rows.length > 500 || raw.rep_count !== rows.length) throw new Error('INVALID_ENGINE_RESULT');
    const reps = rows.map((row, i) => {
      validateRaw(model, row, 'rep');
      const end = row.rep_interval?.end;
      if (typeof end !== 'number' || !Number.isFinite(end) || end < 0 || end > 900) throw new Error('INVALID_ENGINE_RESULT');
      return { sequence: i + 1, endedAtMs: Math.round(end * 1000) };
    });
    raw.scope = 'rep';
    validateRaw(model, raw, 'rep');
    return { repCount: reps.length, reps, assessed: raw.quality.usable,
      note: `Đếm được ${reps.length} lượt. Nhãn quan sát mô tả lượt hoàn chỉnh cuối cùng, không phải cả video.` };
  }
  if (raw?.rep_count === 0 && Array.isArray(raw.label_results) && !raw.label_results.length) {
    if (raw.exercise !== model.poseId || raw.schema_version !== model.schemaVersion || raw.scope !== 'video' ||
      typeof raw.quality?.usable !== 'boolean') throw new Error('INVALID_ENGINE_RESULT');
    return { repCount: null, reps: [], assessed: false, note: 'Chưa phát hiện lượt hoàn chỉnh nào nên không có nhãn kỹ thuật.' };
  }
  validateRaw(model, raw);
  // A video with no completed rep reports no count: the contract never states zero for a video.
  const counted = raw.rep_count === 0 && raw.quality.usable;
  return { repCount: null, reps: [], assessed: raw.quality.usable,
    note: counted ? 'Chưa phát hiện lượt hoàn chỉnh nào trong video.' : 'Phân tích toàn video này không đếm lượt.' };
}
