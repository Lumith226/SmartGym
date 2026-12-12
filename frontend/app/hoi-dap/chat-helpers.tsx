import type { ReactNode } from 'react';
import { Activity, Calendar, Dumbbell, Flame } from 'lucide-react';
import type { Answer, Task, Turn } from './chat';

export type StoredConversation = {
  id: string;
  title: string;
  /** Undefined until the conversation is opened (the list carries titles only). */
  turns?: Turn[];
  createdAt: number;
  updatedAt: number;
};

export function formatDuration(ms?: number) {
  if (ms == null) return null;
  if (ms < 1000) return `${ms}ms`;
  const sec = ms / 1000;
  if (sec < 60) return `${sec.toFixed(1)}s`;
  const roundedSeconds = Math.round(sec);
  const m = Math.floor(roundedSeconds / 60);
  const s = roundedSeconds % 60;
  return `${m}m ${s}s`;
}

export function resolveAnswerModel(answer?: Answer) {
  if (!answer) return null;
  if (answer.generation_used === false) return 'Không dùng mô hình sinh câu trả lời';
  const model = answer.model_version?.trim();
  return model && model.toLowerCase() !== 'none' ? model : 'Chưa có tên mô hình';
}

export const taskLabels: Record<Task, string> = {
  knowledge: 'Kiến thức thể hình',
  score: 'Đánh giá kỹ thuật',
  summary: 'Nhận xét buổi tập',
  practice: 'Gợi ý cách sửa',
};

export function inferTask(question: string, hasResults: boolean): Task {
  if (!hasResults) return 'knowledge';
  const text = question.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
  if (/\b(cham diem|cho diem|bao nhieu diem|tru diem|may diem)\b/.test(text)) return 'score';
  if (/\b(bo tro|khac phuc|sua loi|chinh sua|cai thien|sua the nao|sua nhu the nao|cach sua|tap lai)\b/.test(text))
    return 'practice';
  return /\b(tom tat|tong ket|tong quan)\b/.test(text) ? 'summary' : 'knowledge';
}

export const exerciseNames: Record<string, string> = {
  bodyweight_squat: 'Squat',
  push_up: 'Chống đẩy',
  jumping_jacks: 'Nhảy dang tay chân',
  reverse_crunch: 'Gập bụng ngược',
  high_knees: 'Nâng cao đùi',
  butt_kickers: 'Gót chạm mông',
};

export const PROMPT_SUGGESTIONS = [
  {
    icon: Dumbbell,
    title: 'Kỹ thuật Squat chuẩn',
    desc: 'Cách mở gối, vị trí chân và gồng core tránh đau lưng.',
    prompt: 'Hướng dẫn chi tiết kỹ thuật Squat đúng chuẩn, cách mở gối và gồng bụng (bracing) để tránh chấn thương cột sống?',
  },
  {
    icon: Calendar,
    title: 'Lịch tập Push - Pull - Legs',
    desc: 'Thiết kế giáo án 4 buổi/tuần cân bằng các nhóm cơ.',
    prompt: 'Hãy thiết kế cho tôi một lịch tập Push - Pull - Legs 4 buổi/tuần cho người đã tập 6 tháng, mục tiêu tăng cơ giảm mỡ tối ưu.',
  },
  {
    icon: Flame,
    title: 'Tính Calo & Macro',
    desc: 'Xác định lượng Protein, Carb, Fat cần nạp mỗi ngày.',
    prompt: 'Tôi nặng 68kg, cao 1m72, tập 4 buổi/tuần. Hãy tính TDEE và phân bổ Macro (Protein/Carb/Fat) cho giai đoạn siết cơ nhẹ.',
  },
  {
    icon: Activity,
    title: 'Khắc phục đau khớp gối',
    desc: 'Bài tập bổ trợ củng cố cơ đùi trước và dây chằng.',
    prompt: 'Tôi thường bị mỏi và đau khớp gối sau khi tập chân. Có những bài tập bổ trợ và bài giãn cơ nào giúp khắc phục?',
  },
];

export const STORAGE_KEY = 'smartgym_user_chat_history_v1';
export const CURRENT_CHAT_KEY = 'smartgym_user_active_chat_id';

export function FormattedContent({
  content,
  onCitationClick,
}: {
  content: string;
  onCitationClick?: (cid: string) => void;
}) {
  const paragraphs = content.split(/\n{2,}/);
  // Citation markers carry internal source ids ("[hhs_physical_activity_2018_ee9a…]"); show them as [1], [2]…
  // in order of first appearance, matching the numbered source list under the answer.
  const citationNumbers = new Map<string, number>();
  for (const found of content.matchAll(/\[([a-zA-Z0-9_#-]+)\]/g)) {
    if (!citationNumbers.has(found[1])) citationNumbers.set(found[1], citationNumbers.size + 1);
  }

  const renderInline = (text: string) => {
    const parts: (string | ReactNode)[] = [];
    const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[a-zA-Z0-9_#-]+\])/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        parts.push(text.slice(lastIndex, match.index));
      }
      const token = match[0];
      if (token.startsWith('**') && token.endsWith('**')) {
        parts.push(
          <strong key={match.index} className="font-semibold text-foreground">
            {token.slice(2, -2)}
          </strong>,
        );
      } else if (token.startsWith('`') && token.endsWith('`')) {
        parts.push(
          <code
            key={match.index}
            className="rounded bg-muted px-1.5 py-0.5 font-mono text-[12px] text-primary border border-border"
          >
            {token.slice(1, -1)}
          </code>,
        );
      } else if (token.startsWith('[') && token.endsWith(']')) {
        const rawTag = token.slice(1, -1);
        parts.push(
          <button
            key={match.index}
            type="button"
            onClick={() => onCitationClick?.(rawTag)}
            title="Xem nguồn tài liệu"
            aria-label={`Nguồn ${citationNumbers.get(rawTag) ?? ''}`}
            className="inline-flex items-center mx-0.5 px-1.5 py-0.5 rounded bg-muted hover:bg-accent text-primary font-mono text-[12px] font-medium border border-border transition cursor-pointer"
          >
            [{citationNumbers.get(rawTag) ?? '?'}]
          </button>,
        );
      }
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < text.length) {
      parts.push(text.slice(lastIndex));
    }
    return parts;
  };

  return (
    <div className="space-y-3.5 text-[15px] leading-relaxed text-foreground">
      {paragraphs.map((p, idx) => {
        const trimmed = p.trim();
        if (!trimmed) return null;

        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="font-semibold text-[16px] text-foreground pt-1">
              {renderInline(trimmed.replace(/^###\s+/, ''))}
            </h4>
          );
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="font-bold text-[17px] text-foreground pt-1.5">
              {renderInline(trimmed.replace(/^##\s+/, ''))}
            </h3>
          );
        }

        if (trimmed.split('\n').every((line) => line.trim().startsWith('- ') || line.trim().startsWith('* '))) {
          const lines = trimmed.split('\n').filter((l) => l.trim().length > 0);
          return (
            <ul key={idx} className="my-2 space-y-1.5 pl-4 list-disc marker:text-muted-foreground">
              {lines.map((line, lidx) => (
                <li key={lidx} className="pl-1">
                  {renderInline(line.replace(/^[-*]\s+/, ''))}
                </li>
              ))}
            </ul>
          );
        }

        if (trimmed.split('\n').every((line) => /^\d+\.\s/.test(line.trim()))) {
          const lines = trimmed.split('\n').filter((l) => l.trim().length > 0);
          return (
            <ol key={idx} className="my-2 space-y-1.5 pl-5 list-decimal marker:text-muted-foreground">
              {lines.map((line, lidx) => (
                <li key={lidx} className="pl-1">
                  {renderInline(line.replace(/^\d+\.\s+/, ''))}
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={idx} className="whitespace-pre-wrap">
            {renderInline(trimmed)}
          </p>
        );
      })}
    </div>
  );
}
