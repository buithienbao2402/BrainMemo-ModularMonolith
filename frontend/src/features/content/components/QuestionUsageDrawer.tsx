import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  BarChart2,
  Users,
  CheckCircle2,
  Layers,
  ChevronRight,
  TrendingUp,
} from 'lucide-react';
import { useQuestionUsageQuery } from '../api/contentApi';

interface QuestionUsageDrawerProps {
  courseId: string;
  questionId: string | null;
  isOpen: boolean;
  onClose: () => void;
  questionStem?: string;
  questionTypeLabel?: string;
  tags?: string[];
  difficulty?: string;
  points?: number;
}

export function QuestionUsageDrawer({
  courseId,
  questionId,
  isOpen,
  onClose,
  questionStem = '',
  questionTypeLabel = '',
  tags = [],
  difficulty = '',
  points = 1.0,
}: QuestionUsageDrawerProps) {
  const { data: usage, isLoading } = useQuestionUsageQuery(courseId, questionId);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const quizzes = ((usage as any)?.quizzes ?? []) as Array<{ blockId: string; title: string }>;
  const attemptCount = usage?.attemptCount ?? 0;
  const quizCount = usage?.quizCount ?? quizzes.length;
  const correctRate = usage?.correctRate ?? null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs transition-opacity animate-in fade-in-50 duration-200">
      <div
        className="h-full w-full max-w-md sm:max-w-lg bg-card border-l border-border shadow-2xl flex flex-col p-6 animate-in slide-in-from-right duration-200 overflow-hidden text-foreground"
        role="region"
        aria-labelledby="usage-drawer-title"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2.5">
            <BarChart2 className="h-5 w-5 text-amber-500 shrink-0" />
            <h3 id="usage-drawer-title" className="font-serif text-lg font-bold text-foreground">
              Thông tin sử dụng câu hỏi
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Đóng bảng"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto py-5 space-y-6 pr-1">
          {/* Question Details */}
          <div className="space-y-3">
            <p className="font-semibold text-foreground text-sm leading-relaxed">
              {questionStem}
            </p>

            <div className="flex items-center gap-2 flex-wrap text-xs">
              <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-foreground">
                {questionTypeLabel}
              </span>
              {tags.map((t) => (
                <span
                  key={t}
                  className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground border border-border"
                >
                  #{t}
                </span>
              ))}
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-500">
                <span className="h-1.5 w-1.5 rounded-full bg-amber-500 inline-block" />
                {difficulty}
              </span>
              <span className="text-[11px] font-semibold text-muted-foreground">
                {points.toFixed(1)} đ
              </span>
            </div>
          </div>

          {/* Quick Stats Grid (2 Cards) */}
          <div className="grid grid-cols-2 gap-3.5">
            {/* Card 1: Lượt làm */}
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-1">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Users className="h-4 w-4 text-muted-foreground" />
                <span>Lượt làm</span>
                <span className="sr-only">Lượt trả lời</span>
              </div>
              <div className="font-serif text-2xl sm:text-3xl font-bold text-foreground">
                {attemptCount}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {quizCount} đề thi
                <span className="sr-only">Bài thi dùng</span>
              </div>
            </div>

            {/* Card 2: Tỷ lệ đúng */}
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-1 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                  <span>Tỷ lệ đúng</span>
                  <span className="sr-only">Tỉ lệ đúng</span>
                </div>
                <div className="h-6 w-6 rounded-full border-2 border-emerald-500 border-t-transparent animate-spin-slow flex items-center justify-center text-[9px] text-emerald-500">
                  <TrendingUp className="h-3 w-3" />
                </div>
              </div>
              <div className="font-serif text-2xl sm:text-3xl font-bold text-emerald-500 dark:text-emerald-400">
                {correctRate !== null ? `${Math.round(correctRate)}%` : '—'}
              </div>
              <div className="text-[11px] text-muted-foreground font-medium">
                {attemptCount > 0 ? 'Dữ liệu thực tế từ lượt làm' : 'Chưa có lượt làm bài'}
              </div>
            </div>
          </div>

          {/* Associated Quizzes List */}
          <div className="space-y-3 pt-2">
            <div className="flex items-center justify-between text-xs font-bold text-muted-foreground uppercase tracking-wider">
              <div className="flex items-center gap-2">
                <Layers className="h-3.5 w-3.5" />
                <span>Nằm trong bài kiểm tra</span>
              </div>
              <span className="text-[11px] font-normal lowercase">{quizCount} đề thi</span>
            </div>

            {isLoading ? (
              <div className="text-xs text-muted-foreground py-4">Đang tải dữ liệu sử dụng...</div>
            ) : quizzes.length === 0 ? (
              <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground text-center">
                Câu hỏi này chưa được gắn vào bài kiểm tra nào.
              </div>
            ) : (
              <div className="space-y-2.5">
                {quizzes.map((q) => (
                  <div
                    key={q.blockId}
                    className="rounded-xl border border-border bg-muted/20 p-3.5 flex items-center justify-between gap-3 transition-all hover:border-brand-orange/40 hover:bg-muted/40"
                  >
                    <div>
                      <h5 className="font-semibold text-foreground text-xs sm:text-sm">
                        {q.title || 'Bài kiểm tra'}
                      </h5>
                    </div>
                    <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  </div>
                ))}
              </div>
            )}
          </div>

        </div>
      </div>
    </div>,
    document.body
  );
}
