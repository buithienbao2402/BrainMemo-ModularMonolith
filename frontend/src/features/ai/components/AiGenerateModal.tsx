import { useState, useEffect, useMemo, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Sparkles,
  BookOpen,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  X,
  Lock,
  Lightbulb,
  Zap,
  ArrowUp,
  ListChecks,
  Layers,
  PlusCircle,
} from 'lucide-react';
import { Button } from '@/shared/ui';
import { useChaptersQuery } from '@/features/content/api/contentApi';
import {
  useAiQuota,
  useCreateQuizJob,
  useCreateFlashcardJob,
  useAiJob,
} from '../api/aiApi';
import type {
  AiJobDto,
  AiGeneratedQuestionItem,
  AiGeneratedFlashcardItem,
} from '../types';

export interface AiChapterInputItem {
  id: string;
  title: string;
  status?: string;
  accessMode?: string;
  blockCount?: number;
}

interface AiGenerateModalProps {
  isOpen: boolean;
  onClose: () => void;
  courseId: string;
  defaultTab?: 'QUIZ' | 'FLASHCARD';
  chapters?: AiChapterInputItem[];
  currentChapterId?: string;
  onSuccess?: (job: AiJobDto) => void;
  onInsertFlashcards?: (cards: AiGeneratedFlashcardItem[]) => void;
  onInsertQuestions?: (questions: AiGeneratedQuestionItem[]) => void;
}

interface AiChatTurn {
  id: string;
  mode: 'QUIZ' | 'FLASHCARD';
  prompt: string;
  chapterTitles: string[];
  count: number;
  difficultyLabel?: string;
  questionTypeLabel?: string;
  jobId: string;
  status: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';
  modelName?: string | null;
  durationMs?: number | null;
  questions: AiGeneratedQuestionItem[];
  flashcards: AiGeneratedFlashcardItem[];
  errorMessage?: string | null;
  inserted?: boolean;
}

const QUESTION_TYPE_OPTIONS = [
  { value: 'MULTIPLE_CHOICE', label: 'Trắc nghiệm 1 đáp án' },
  { value: 'MULTIPLE_SELECT', label: 'Nhiều đáp án' },
  { value: 'TRUE_FALSE', label: 'Đúng / Sai' },
  { value: 'FILL_BLANK', label: 'Điền khuyết' },
  { value: 'MATCHING', label: 'Ghép cặp' },
  { value: 'SHORT_ESSAY', label: 'Tự luận ngắn' },
  { value: 'ESSAY', label: 'Tự luận' },
];

const DIFFICULTY_OPTIONS = [
  { value: 'EASY', label: 'Nhận biết' },
  { value: 'MEDIUM', label: 'Thông hiểu' },
  { value: 'HARD', label: 'Vận dụng' },
];

const COUNT_OPTIONS = [3, 5, 10, 15, 20];

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function parseQuestions(json?: string | null): AiGeneratedQuestionItem[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function parseFlashcards(json?: string | null): AiGeneratedFlashcardItem[] {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function AiGenerateModal({
  isOpen,
  onClose,
  courseId,
  defaultTab = 'QUIZ',
  chapters: propChapters,
  currentChapterId,
  onSuccess,
  onInsertFlashcards,
  onInsertQuestions,
}: AiGenerateModalProps) {
  const [activeTab, setActiveTab] = useState<'QUIZ' | 'FLASHCARD'>(defaultTab);
  const [chapterSearch, setChapterSearch] = useState('');
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [promptText, setPromptText] = useState('');
  const [count, setCount] = useState<number>(5);
  const [difficulty, setDifficulty] = useState<string>('HARD');
  const [questionType, setQuestionType] = useState<string>('MULTIPLE_CHOICE');
  const [turns, setTurns] = useState<AiChatTurn[]>([]);
  const [activeTurnId, setActiveTurnId] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const chatEndRef = useRef<HTMLDivElement>(null);

  // Fetch chapters if not passed as prop
  const { data: fetchedChaptersData } = useChaptersQuery(
    courseId && (!propChapters || propChapters.length === 0) ? courseId : ''
  );
  const chapterList = useMemo<AiChapterInputItem[]>(() => {
    if (propChapters && propChapters.length > 0) return propChapters;
    return (fetchedChaptersData ?? [])
      .filter((c): c is typeof c & { id: string } => Boolean(c.id))
      .map((c) => ({
        id: c.id,
        title: c.title || 'Chương chưa đặt tên',
        status: c.status,
        accessMode: c.accessMode,
      }));
  }, [propChapters, fetchedChaptersData]);

  const { data: quota, refetch: refetchQuota } = useAiQuota();
  const createQuizMutation = useCreateQuizJob(courseId);
  const createFlashcardMutation = useCreateFlashcardJob(courseId);
  const { data: polledJob } = useAiJob(activeJobId, !!activeJobId);

  // Reset/initialize when modal opens
  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(defaultTab);
    setSubmitError(null);
    if (currentChapterId) {
      setSelectedChapterIds((prev) =>
        prev.length === 0 ? [currentChapterId] : prev
      );
    }
    refetchQuota();
  }, [isOpen, defaultTab, currentChapterId, refetchQuota]);

  // Sync polled job updates into the active turn
  useEffect(() => {
    if (!polledJob || !activeTurnId) return;
    const status = polledJob.status;
    setTurns((prev) =>
      prev.map((t) => {
        if (t.id !== activeTurnId) return t;
        if (status === 'COMPLETED') {
          const questions =
            t.mode === 'QUIZ' ? parseQuestions(polledJob.resultJson) : [];
          const flashcards =
            t.mode === 'FLASHCARD' ? parseFlashcards(polledJob.resultJson) : [];
          return {
            ...t,
            status: 'COMPLETED',
            modelName: polledJob.modelName || 'Gemini 3.5 Flash-Lite',
            durationMs: polledJob.durationMs ?? 1200,
            questions,
            flashcards,
          };
        }
        if (status === 'FAILED') {
          return {
            ...t,
            status: 'FAILED',
            errorMessage:
              polledJob.errorMessage || 'Không thể tạo nội dung AI.',
          };
        }
        return { ...t, status };
      })
    );

    if (status === 'COMPLETED' || status === 'FAILED') {
      setActiveJobId(null);
      void refetchQuota();
      if (status === 'COMPLETED') {
        onSuccess?.(polledJob);
      }
    }
  }, [polledJob, activeTurnId, onSuccess, refetchQuota]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [turns]);

  const filteredChapters = useMemo(() => {
    const q = chapterSearch.trim().toLowerCase();
    if (!q) return chapterList;
    return chapterList.filter((c) => c.title.toLowerCase().includes(q));
  }, [chapterList, chapterSearch]);

  if (!isOpen) return null;

  const allSelected =
    chapterList.length > 0 && selectedChapterIds.length === chapterList.length;

  const handleToggleSelectAll = () => {
    if (allSelected) {
      setSelectedChapterIds([]);
    } else {
      setSelectedChapterIds(chapterList.map((c) => c.id));
    }
  };

  const handleToggleChapter = (id: string) => {
    setSelectedChapterIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const isSubmitting =
    createQuizMutation.isPending ||
    createFlashcardMutation.isPending ||
    !!activeJobId;

  const handleSubmit = async () => {
    setSubmitError(null);
    const trimmedPrompt = promptText.trim();
    if (selectedChapterIds.length === 0 && !trimmedPrompt) {
      setSubmitError(
        'Vui lòng chọn ít nhất một chương làm đầu vào hoặc nhập mô tả yêu cầu.'
      );
      return;
    }

    const selectedTitles = chapterList
      .filter((c) => selectedChapterIds.includes(c.id))
      .map((c) => c.title);

    const diffLabel =
      DIFFICULTY_OPTIONS.find((d) => d.value === difficulty)?.label ?? difficulty;
    const typeLabel =
      QUESTION_TYPE_OPTIONS.find((t) => t.value === questionType)?.label ??
      questionType;

    try {
      const sourceKind =
        selectedChapterIds.length > 0 ? 'CHAPTER' : 'PASTED_TEXT';
      const primaryChapterId =
        selectedChapterIds[0] || currentChapterId || undefined;

      const job =
        activeTab === 'QUIZ'
          ? await createQuizMutation.mutateAsync({
              sourceKind,
              sourceText: trimmedPrompt || undefined,
              sourceChapterId:
                selectedChapterIds.length > 0 ? primaryChapterId : undefined,
              sourceChapterIds:
                selectedChapterIds.length > 0 ? selectedChapterIds : undefined,
              count,
              difficulty,
              typeFilter: [questionType],
            })
          : await createFlashcardMutation.mutateAsync({
              sourceKind,
              sourceText: trimmedPrompt || undefined,
              sourceChapterId: primaryChapterId,
              sourceChapterIds:
                selectedChapterIds.length > 0 ? selectedChapterIds : undefined,
              count,
            });

      const resolvedJobId = (job as any)?.id || (job as any)?.jobId;
      const turnId = `turn-${Date.now()}`;
      const newTurn: AiChatTurn = {
        id: turnId,
        mode: activeTab,
        prompt:
          trimmedPrompt ||
          (activeTab === 'QUIZ'
            ? `Tạo ${count} câu hỏi ${typeLabel.toLowerCase()} (${diffLabel}) từ các chương đã chọn.`
            : `Tạo ${count} thẻ flashcard trọng tâm từ các chương đã chọn.`),
        chapterTitles: selectedTitles,
        count,
        difficultyLabel: activeTab === 'QUIZ' ? diffLabel : undefined,
        questionTypeLabel: activeTab === 'QUIZ' ? typeLabel : undefined,
        jobId: resolvedJobId,
        status: 'PENDING',
        questions: [],
        flashcards: [],
      };

      setTurns((prev) => [...prev, newTurn]);
      setActiveTurnId(turnId);
      setActiveJobId(resolvedJobId);
      setPromptText('');
    } catch (err: any) {
      const msg =
        err?.detail ||
        err?.message ||
        'Không thể gửi yêu cầu tạo nội dung AI.';
      setSubmitError(msg);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (!isSubmitting) {
        void handleSubmit();
      }
    }
  };

  const remaining = quota?.remaining ?? 18;
  const limit = quota?.limit ?? 20;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/70 backdrop-blur-sm animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Tạo nội dung bằng AI"
    >
      <div className="relative w-full max-w-6xl h-[88vh] bg-card text-foreground border border-border rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        {/* TOP HEADER */}
        <div className="px-5 py-3.5 border-b border-border bg-muted/40 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Left: Icon + Title */}
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#ff7a1a]/15 border border-[#ff7a1a]/30 text-[#ff7a1a] flex items-center justify-center">
              <Sparkles className="h-4 w-4" />
            </div>
            <h2 className="text-base font-bold text-foreground">
              Tạo nội dung bằng AI
            </h2>
          </div>

          {/* Center: Mode Switcher Tabs */}
          <div
            role="tablist"
            aria-label="Chế độ tạo nội dung AI"
            className="inline-flex items-center rounded-full bg-muted/70 border border-border p-1 gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'QUIZ'}
              onClick={() => setActiveTab('QUIZ')}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                activeTab === 'QUIZ'
                  ? 'bg-[#ff7a1a] text-[#2b1100] shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <ListChecks className="h-3.5 w-3.5" />
              Câu hỏi trắc nghiệm
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'FLASHCARD'}
              onClick={() => setActiveTab('FLASHCARD')}
              className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-xs font-semibold transition-all ${
                activeTab === 'FLASHCARD'
                  ? 'bg-[#ff7a1a] text-[#2b1100] shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Flashcard
            </button>
          </div>

          {/* Right: Daily Quota + Close */}
          <div className="flex items-center gap-2.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
              <span className="h-2 w-2 rounded-full bg-amber-500 dark:bg-amber-400" />
              <span>
                Còn {remaining}/{limit} lượt hôm nay
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng"
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* MAIN 2-COLUMN BODY */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-[310px_1fr]">
          {/* LEFT SIDEBAR: Chọn chương làm đầu vào */}
          <aside className="border-b md:border-b-0 md:border-r border-border bg-muted/20 flex flex-col min-h-0 max-h-[260px] md:max-h-none">
            <div className="p-4 space-y-3 border-b border-border shrink-0">
              <div className="flex items-center gap-2 text-xs font-bold text-foreground">
                <BookOpen className="h-3.5 w-3.5 text-[#ff7a1a]" />
                <span>Chọn chương làm đầu vào</span>
              </div>

              {/* Search input */}
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={chapterSearch}
                  onChange={(e) => setChapterSearch(e.target.value)}
                  placeholder="Tìm chương..."
                  aria-label="Tìm chương"
                  className="w-full h-8 rounded-lg border border-border bg-background pl-8 pr-3 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-[#ff7a1a]/60"
                />
              </div>

              {/* Select all row */}
              <div className="flex items-center justify-between pt-0.5">
                <label className="inline-flex items-center gap-2 cursor-pointer text-xs text-foreground select-none">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={handleToggleSelectAll}
                    className="h-3.5 w-3.5 rounded border-border accent-[#ff7a1a]"
                  />
                  <span>Chọn tất cả chương</span>
                </label>
                <span className="rounded-full bg-[#ff7a1a]/15 border border-[#ff7a1a]/30 px-2 py-0.5 text-[11px] font-semibold text-[#ff7a1a]">
                  {selectedChapterIds.length}/{chapterList.length} đã chọn
                </span>
              </div>
            </div>

            {/* Chapter cards list */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredChapters.length === 0 ? (
                <div className="text-center py-8 text-xs text-muted-foreground">
                  Không tìm thấy chương nào phù hợp.
                </div>
              ) : (
                filteredChapters.map((chap) => {
                  const isChecked = selectedChapterIds.includes(chap.id);
                  const isProtected = chap.accessMode === 'PROTECTED';
                  const isPublished = chap.status === 'PUBLISHED';

                  return (
                    <button
                      key={chap.id}
                      type="button"
                      onClick={() => handleToggleChapter(chap.id)}
                      className={`w-full text-left rounded-xl border p-3 transition-all flex items-start gap-2.5 ${
                        isChecked
                          ? 'border-[#ff7a1a]/50 bg-[#ff7a1a]/10'
                          : 'border-border bg-background/70 hover:bg-muted/40'
                      }`}
                    >
                      <span
                        className={`mt-0.5 h-4 w-4 rounded flex items-center justify-center shrink-0 border transition-colors ${
                          isChecked
                            ? 'bg-[#ff7a1a] border-[#ff7a1a] text-[#2b1100]'
                            : 'border-muted-foreground/40 bg-transparent'
                        }`}
                      >
                        {isChecked && (
                          <svg
                            viewBox="0 0 12 12"
                            className="h-3 w-3 stroke-current fill-none"
                            strokeWidth="2"
                          >
                            <polyline points="2.5 6.5 5 9 9.5 3.5" />
                          </svg>
                        )}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="text-xs font-semibold text-foreground leading-snug line-clamp-2">
                          {chap.title}
                        </div>
                        <div className="flex items-center gap-2 text-[10px]">
                          {typeof chap.blockCount === 'number' && (
                            <span className="text-muted-foreground">
                              {chap.blockCount} block
                            </span>
                          )}
                          {isProtected ? (
                            <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/25 font-medium">
                              <Lock className="h-2.5 w-2.5" />
                              Bảo vệ
                            </span>
                          ) : isPublished ? (
                            <span className="inline-flex items-center rounded px-1.5 py-0.5 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 font-medium">
                              Công khai
                            </span>
                          ) : (
                            <span className="inline-flex items-center rounded px-1.5 py-0.5 bg-muted text-muted-foreground border border-border font-medium">
                              Nháp
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* RIGHT WORKSPACE: Chat History + Composer */}
          <div className="flex flex-col min-h-0 bg-background/60">
            {/* Scrollable messages thread */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {turns.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-3 py-8">
                  <div className="h-12 w-12 rounded-2xl bg-[#ff7a1a]/15 border border-[#ff7a1a]/30 text-[#ff7a1a] flex items-center justify-center">
                    <Sparkles className="h-6 w-6" />
                  </div>
                  <h3 className="text-sm font-bold text-foreground">
                    {activeTab === 'QUIZ'
                      ? 'Trợ lý tạo câu hỏi từ nội dung chương'
                      : 'Trợ lý trích xuất Flashcard ghi nhớ'}
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Chọn một hoặc nhiều chương ở cột bên trái, cấu hình số lượng
                    &amp; loại câu hỏi bên dưới, rồi nhập yêu cầu để BrainMemo AI
                    tạo nội dung tức thì.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {[
                      'Tạo 5 câu hỏi trọng tâm kèm giải thích chi tiết',
                      'Trích xuất khái niệm cốt lõi và lỗi thường gặp',
                    ].map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => setPromptText(sample)}
                        className="rounded-full border border-border bg-card hover:border-[#ff7a1a]/40 px-3 py-1.5 text-[11px] text-foreground transition-colors"
                      >
                        {sample}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                turns.map((turn) => (
                  <div key={turn.id} className="space-y-4">
                    {/* User Prompt Bubble (Right-aligned) */}
                    <div className="flex justify-end">
                      <div className="max-w-2xl rounded-2xl border border-[#ff7a1a]/30 bg-[#ff7a1a]/10 px-4 py-3.5 space-y-2.5">
                        <p className="text-xs sm:text-sm text-foreground leading-relaxed whitespace-pre-wrap">
                          {turn.prompt}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {turn.chapterTitles.map((ct) => (
                            <span
                              key={ct}
                              className="inline-flex items-center gap-1 rounded-md border border-[#ff7a1a]/25 bg-card/80 px-2 py-0.5 text-[10px] text-foreground"
                            >
                              <BookOpen className="h-2.5 w-2.5 text-[#ff7a1a]" />
                              {ct}
                            </span>
                          ))}
                          <span className="inline-flex items-center rounded-md border border-[#ff7a1a]/25 bg-card/80 px-2 py-0.5 text-[10px] font-medium text-foreground">
                            {turn.count}{' '}
                            {turn.mode === 'QUIZ' ? 'câu' : 'thẻ'}
                          </span>
                          {turn.difficultyLabel && (
                            <span className="inline-flex items-center rounded-md border border-[#ff7a1a]/25 bg-card/80 px-2 py-0.5 text-[10px] font-medium text-foreground">
                              {turn.difficultyLabel}
                            </span>
                          )}
                          {turn.questionTypeLabel && (
                            <span className="inline-flex items-center rounded-md border border-[#ff7a1a]/25 bg-card/80 px-2 py-0.5 text-[10px] font-medium text-foreground">
                              {turn.questionTypeLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* BrainMemo AI Response Card */}
                    <div className="rounded-2xl border border-border bg-card overflow-hidden">
                      {/* Card Header */}
                      <div className="px-4 py-3 border-b border-border flex items-center justify-between gap-2 bg-muted/30">
                        <div className="flex items-center gap-2">
                          <span className="h-6 w-6 rounded-lg bg-[#ff7a1a]/20 text-[#ff7a1a] flex items-center justify-center">
                            <Sparkles className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-xs font-bold text-foreground">
                            BrainMemo AI
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            {turn.status === 'COMPLETED'
                              ? 'Vừa xong'
                              : turn.status === 'FAILED'
                                ? 'Thất bại'
                                : 'Đang xử lý...'}
                          </span>
                        </div>
                        {turn.status === 'COMPLETED' && (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-2.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                            <Zap className="h-3 w-3 text-amber-500 dark:text-amber-400" />
                            {((turn.durationMs ?? 1200) / 1000).toFixed(1)}s •{' '}
                            {turn.modelName || 'Gemini 3.5 Flash-Lite'}
                          </span>
                        )}
                      </div>

                      {/* Card Body */}
                      <div className="p-4 space-y-4">
                        {(turn.status === 'PENDING' ||
                          turn.status === 'RUNNING') && (
                          <div className="flex items-center gap-3 py-4 text-xs text-muted-foreground">
                            <Loader2 className="h-4 w-4 animate-spin text-[#ff7a1a]" />
                            <span>
                              BrainMemo AI đang đọc tài liệu và khởi tạo{' '}
                              {turn.mode === 'QUIZ' ? 'câu hỏi' : 'flashcard'}...
                            </span>
                          </div>
                        )}

                        {turn.status === 'FAILED' && (
                          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-600 dark:text-rose-300">
                            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                            <span>
                              {turn.errorMessage ||
                                'Không thể tạo nội dung. Vui lòng thử lại.'}
                            </span>
                          </div>
                        )}

                        {turn.status === 'COMPLETED' &&
                          turn.mode === 'QUIZ' && (
                            <div className="space-y-4">
                              {turn.questions.length === 0 ? (
                                <p className="text-xs text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                                  <CheckCircle2 className="h-4 w-4" />
                                  Đã sinh thành công {turn.count} câu hỏi vào Ngân hàng câu hỏi của khóa học.
                                </p>
                              ) : (
                                turn.questions.map((q, qIdx) => (
                                  <div
                                    key={q.itemNo || qIdx}
                                    className="rounded-xl border border-border bg-muted/20 p-4 space-y-3"
                                  >
                                    <p className="text-xs sm:text-sm font-semibold text-foreground leading-relaxed">
                                      {q.itemNo || qIdx + 1}. {q.stem}
                                    </p>

                                    {q.options && q.options.length > 0 && (
                                      <div className="space-y-2">
                                        {q.options.map((opt, optIdx) => {
                                          const letter =
                                            OPTION_LETTERS[optIdx] ||
                                            String(optIdx + 1);
                                          return (
                                            <div
                                              key={optIdx}
                                              className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
                                                opt.isCorrect
                                                  ? 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                                                  : 'border-border bg-background/70 text-foreground'
                                              }`}
                                            >
                                              <span>
                                                <strong className="mr-1.5">
                                                  {letter}.
                                                </strong>
                                                {opt.content}
                                                {opt.matchContent
                                                  ? ` → ${opt.matchContent}`
                                                  : ''}
                                              </span>
                                              {opt.isCorrect && (
                                                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                              )}
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}

                                    {q.referenceAnswer && (
                                      <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                                        <strong>Đáp án mẫu:</strong>{' '}
                                        {q.referenceAnswer}
                                      </div>
                                    )}

                                    {q.explanation && (
                                      <div className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3 text-xs text-foreground flex items-start gap-2">
                                        <Lightbulb className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
                                        <div>
                                          <strong className="text-amber-700 dark:text-amber-300">
                                            Giải thích:
                                          </strong>{' '}
                                          {q.explanation}
                                        </div>
                                      </div>
                                    )}

                                    {onInsertQuestions && (
                                      <div className="flex justify-end pt-1">
                                        <Button
                                          type="button"
                                          variant="outline"
                                          size="sm"
                                          onClick={() => onInsertQuestions([q])}
                                          className="h-7 border-[#ff7a1a]/40 bg-[#ff7a1a]/10 text-[#ff7a1a] hover:bg-[#ff7a1a]/20 text-[11px] font-semibold gap-1"
                                        >
                                          <PlusCircle className="h-3 w-3" />
                                          Chèn câu này vào chương
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                ))
                              )}

                              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-emerald-600 dark:text-emerald-400 pt-1">
                                <span className="inline-flex items-center gap-1.5">
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Đã lưu nháp vào Ngân hàng câu hỏi
                                </span>
                                {onInsertQuestions && turn.questions.length > 0 && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    disabled={turn.inserted}
                                    onClick={() => {
                                      onInsertQuestions(turn.questions);
                                      setTurns((prev) =>
                                        prev.map((x) =>
                                          x.id === turn.id
                                            ? { ...x, inserted: true }
                                            : x
                                        )
                                      );
                                    }}
                                    className="h-8 bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#2b1100] font-bold text-xs gap-1.5"
                                  >
                                    <PlusCircle className="h-3.5 w-3.5" />
                                    {turn.inserted
                                      ? 'Đã chèn vào chương'
                                      : 'Chèn tất cả vào chương'}
                                  </Button>
                                )}
                              </div>
                            </div>
                          )}

                        {turn.status === 'COMPLETED' &&
                          turn.mode === 'FLASHCARD' && (
                            <div className="space-y-3">
                              {turn.flashcards.map((card, cIdx) => (
                                <div
                                  key={cIdx}
                                  className="rounded-xl border border-border bg-muted/20 p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs"
                                >
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-1">
                                      Mặt trước #{cIdx + 1}
                                    </span>
                                    <p className="font-semibold text-foreground">
                                      {card.front}
                                    </p>
                                  </div>
                                  <div>
                                    <span className="text-[10px] uppercase font-bold text-muted-foreground block mb-1">
                                      Mặt sau
                                    </span>
                                    <p className="text-muted-foreground">{card.back}</p>
                                  </div>
                                </div>
                              ))}

                              {onInsertFlashcards &&
                                turn.flashcards.length > 0 && (
                                  <div className="flex justify-end pt-1">
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={turn.inserted}
                                      onClick={() => {
                                        onInsertFlashcards(turn.flashcards);
                                        setTurns((prev) =>
                                          prev.map((x) =>
                                            x.id === turn.id
                                              ? { ...x, inserted: true }
                                              : x
                                          )
                                        );
                                      }}
                                      className="h-8 bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#2b1100] font-bold text-xs gap-1.5"
                                    >
                                      <PlusCircle className="h-3.5 w-3.5" />
                                      {turn.inserted
                                        ? 'Đã chèn vào chương'
                                        : 'Chèn vào chương'}
                                    </Button>
                                  </div>
                                )}
                            </div>
                          )}
                      </div>
                    </div>
                  </div>
                ))
              )}
              <div ref={chatEndRef} />
            </div>

            {/* BOTTOM COMPOSER */}
            <div className="border-t border-border bg-muted/20 p-4 space-y-2.5 shrink-0">
              {submitError && (
                <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-600 dark:text-rose-300 flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Parameter selector pills */}
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-foreground">
                  <span className="text-muted-foreground">Số lượng:</span>
                  <select
                    aria-label="Số lượng"
                    value={count}
                    onChange={(e) => setCount(Number(e.target.value))}
                    className="bg-transparent font-semibold text-foreground focus:outline-none cursor-pointer"
                  >
                    {COUNT_OPTIONS.map((n) => (
                      <option key={n} value={n} className="bg-popover text-popover-foreground">
                        {n} {activeTab === 'QUIZ' ? 'câu' : 'thẻ'}
                      </option>
                    ))}
                  </select>
                </label>

                {activeTab === 'QUIZ' && (
                  <>
                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-foreground">
                      <span className="text-muted-foreground">Độ khó:</span>
                      <select
                        aria-label="Độ khó"
                        value={difficulty}
                        onChange={(e) => setDifficulty(e.target.value)}
                        className="bg-transparent font-semibold text-foreground focus:outline-none cursor-pointer"
                      >
                        {DIFFICULTY_OPTIONS.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            className="bg-popover text-popover-foreground"
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-foreground">
                      <span className="text-muted-foreground">Loại:</span>
                      <select
                        aria-label="Loại câu hỏi"
                        value={questionType}
                        onChange={(e) => setQuestionType(e.target.value)}
                        className="bg-transparent font-semibold text-foreground focus:outline-none cursor-pointer"
                      >
                        {QUESTION_TYPE_OPTIONS.map((opt) => (
                          <option
                            key={opt.value}
                            value={opt.value}
                            className="bg-popover text-popover-foreground"
                          >
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  </>
                )}
              </div>

              {/* Textarea + Send button */}
              <div className="relative rounded-xl border border-border bg-background p-3 focus-within:border-[#ff7a1a]/60">
                <textarea
                  rows={2}
                  value={promptText}
                  onChange={(e) => setPromptText(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder={
                    activeTab === 'QUIZ'
                      ? 'Mô tả yêu cầu tạo câu hỏi (trọng tâm kiến thức — số lượng, độ khó và loại câu hỏi áp dụng theo cấu hình phía trên)...'
                      : 'Mô tả yêu cầu tạo bộ Flashcard (chủ đề trọng tâm — số lượng thẻ áp dụng theo cấu hình phía trên)...'
                  }
                  className="w-full resize-none bg-transparent text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none pr-28"
                />
                <div className="flex justify-end pt-1">
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => void handleSubmit()}
                    className="h-8 rounded-lg bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#2b1100] font-bold text-xs px-3.5 gap-1.5"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Đang gửi...
                      </>
                    ) : (
                      <>
                        Gửi yêu cầu
                        <ArrowUp className="h-3.5 w-3.5" />
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Footer keyboard hint */}
              <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                <span>
                  Nhấn{' '}
                  <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-foreground">
                    Enter
                  </kbd>{' '}
                  để gửi,{' '}
                  <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 text-[10px] text-foreground">
                    Shift + Enter
                  </kbd>{' '}
                  để xuống dòng.
                </span>
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
