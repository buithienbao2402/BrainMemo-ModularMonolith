import {
  ListChecks,
  Clock,
  Award,
  Repeat,
  Lock,
  Calendar,
  SlidersHorizontal,
  HelpCircle,
} from 'lucide-react';
import { Button } from '@/shared/ui';
import type { QuizConfig } from '../api/contentApi';

interface QuizBlockEditorProps {
  courseId?: string;
  blockId?: string;
  title?: string | null;
  body?: string | null;
  quizConfig?: QuizConfig | null;
  onUpdate?: (updates: {
    title?: string | null;
    body?: string | null;
    quizConfig?: QuizConfig;
  }) => void;
  onOpenConfig?: () => void;
}

function stripHtmlPreview(raw?: string | null): string {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function QuizBlockEditor({
  title,
  body,
  quizConfig,
  onOpenConfig,
}: QuizBlockEditorProps) {
  const currentConfig: QuizConfig = quizConfig || {
    timeLimitMinutes: 45,
    passScore: 70,
    maxAttempts: 3,
    resultDisplay: 'AFTER_SUBMIT',
    shuffleQuestions: true,
    shuffleOptions: true,
    allowReview: true,
    questions: [],
    randomRules: [],
    prerequisites: [],
  };

  const totalManualQuestions = currentConfig.questions?.length ?? 0;
  const totalManualScore =
    currentConfig.questions?.reduce((sum, q) => sum + (q.points || 0), 0) ?? 0;
  const totalRandomQuestions =
    currentConfig.randomRules?.reduce((sum, r) => sum + (r.pickCount || 0), 0) ?? 0;
  const totalRandomScore =
    currentConfig.randomRules?.reduce(
      (sum, r) => sum + (r.pickCount || 0) * (r.pointsEach || 0),
      0
    ) ?? 0;

  const totalQuestions = totalManualQuestions + totalRandomQuestions;
  const totalScore = totalManualScore + totalRandomScore;
  const descriptionPreview = stripHtmlPreview(body);
  const hasSchedule = Boolean(currentConfig.openAt && currentConfig.closeAt);
  const hasPassword = Boolean(currentConfig.hasPassword || currentConfig.password);

  return (
    <div className="rounded-xl border border-border/80 bg-card/80 p-4 space-y-3">
      {/* Top row: Title + Configure button */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="h-10 w-10 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0 mt-0.5">
            <ListChecks className="h-5 w-5" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm sm:text-base font-bold text-foreground truncate">
                {title?.trim() || 'Bài kiểm tra mới (chưa đặt tên)'}
              </h4>
              {hasPassword && (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  <Lock className="h-3 w-3" />
                  Mật khẩu
                </span>
              )}
              {hasSchedule && (
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 text-[11px] font-medium text-blue-600 dark:text-blue-400">
                  <Calendar className="h-3 w-3" />
                  Hẹn giờ mở/đóng
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground line-clamp-1">
              {descriptionPreview || 'Chưa có mô tả và hướng dẫn làm bài.'}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={onOpenConfig}
          className="shrink-0 bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#3b1700] font-bold text-xs h-9 px-4 gap-1.5 shadow-xs"
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Cấu hình bài kiểm tra
        </Button>
      </div>

      {/* Compact basic info strip */}
      <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/60 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1 font-medium text-foreground">
          <HelpCircle className="h-3.5 w-3.5 text-primary" />
          {totalQuestions} câu hỏi
          <span className="text-muted-foreground">·</span>
          <span>{totalScore.toFixed(1).replace('.', ',')} điểm</span>
        </span>

        <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1">
          <Clock className="h-3.5 w-3.5 text-muted-foreground" />
          <span>
            {currentConfig.timeLimitMinutes && currentConfig.timeLimitMinutes > 0
              ? `${currentConfig.timeLimitMinutes} phút`
              : 'Không giới hạn thời gian'}
          </span>
        </span>

        <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1">
          <Repeat className="h-3.5 w-3.5 text-muted-foreground" />
          <span>
            {currentConfig.maxAttempts && currentConfig.maxAttempts > 0
              ? `${currentConfig.maxAttempts} lượt làm`
              : 'Không giới hạn lượt'}
          </span>
        </span>

        <span className="inline-flex items-center gap-1.5 rounded-lg bg-muted/50 px-2.5 py-1">
          <Award className="h-3.5 w-3.5 text-muted-foreground" />
          <span>Ngưỡng đạt {currentConfig.passScore ?? 70}%</span>
        </span>
      </div>
    </div>
  );
}
