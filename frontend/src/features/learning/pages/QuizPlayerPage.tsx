import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  Flag,
  CheckCircle2,
  AlertCircle,
  Loader2,
  WifiOff,
  RefreshCw,
  Hourglass,
  ArrowRight,
  Bold,
  Italic,
  Code,
  List,
  Play,
  FileText,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  Button,
  Input,
  Dialog,
  DialogContent,
} from '@/shared/ui';
import {
  useQuizAttemptQuery,
  useSaveQuizAnswerMutation,
  useSubmitQuizAttemptMutation,
  type QuizQuestionDto,
} from '../api/quizApi';

interface LocalAnswerEntry {
  selectedOptionIds?: string[];
  textAnswer?: string;
  matches?: Record<string, string>;
}

type SubmitModalState = 'none' | 'confirm' | 'timeup';

function normalizeQuestionType(raw?: string): string {
  return (raw || '').replace(/_/g, '').toUpperCase();
}

function getTypeBadgeLabel(q: QuizQuestionDto): string | null {
  const norm = normalizeQuestionType(q.questionType);
  if (norm === 'MULTIPLECHOICE' && q.allowMultiple) {
    return 'Chọn nhiều đáp án đúng';
  }
  if (norm === 'TRUEFALSE') return 'Đúng / Sai';
  if (norm === 'FILLBLANK') return 'Điền từ vào chỗ trống';
  if (norm === 'MATCHING') return 'Ghép cặp tương ứng';
  if (norm === 'SHORTESSAY') return 'Tự luận ngắn';
  if (norm === 'ESSAY') return 'Tự luận dài';
  return null;
}

export function QuizPlayerPage() {
  const { courseId, attemptId } = useParams<{ courseId?: string; attemptId: string }>();
  const navigate = useNavigate();

  const { data: attempt, isLoading, isError, error } = useQuizAttemptQuery(attemptId!);
  const { mutateAsync: saveAnswer } = useSaveQuizAnswerMutation(attemptId!);
  const { mutateAsync: submitAttempt, isPending: isSubmitting } = useSubmitQuizAttemptMutation(attemptId!);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [flaggedQuestionIds, setFlaggedQuestionIds] = useState<Set<string>>(new Set());
  const [isTimerHidden, setIsTimerHidden] = useState(false);
  const [submitModal, setSubmitModal] = useState<SubmitModalState>('none');
  const [timeupCompleted, setTimeupCompleted] = useState(false);
  const [submittedAttemptResultId, setSubmittedAttemptResultId] = useState<string | null>(null);

  // Offline / Network Disconnect Modal (Modal 3)
  const [networkDisconnected, setNetworkDisconnected] = useState(false);
  const [retryAttemptCount, setRetryAttemptCount] = useState(1);
  const [isRetryingSync, setIsRetryingSync] = useState(false);

  const [answers, setAnswers] = useState<Record<string, LocalAnswerEntry>>({});
  const pendingSaveTimersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const unsyncedQuestionIdsRef = useRef<Set<string>>(new Set());

  const [timeLeftSeconds, setTimeLeftSeconds] = useState<number | null>(null);
  const timerSubmittedRef = useRef(false);

  const storageKey = attemptId ? `bm_quiz_offline_${attemptId}` : '';

  const persistOfflineCache = useCallback(
    (nextAnswers: Record<string, LocalAnswerEntry>) => {
      if (!storageKey) return;
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(nextAnswers));
      } catch {
        // ignore storage quota errors
      }
    },
    [storageKey]
  );

  // Initialize answers from server + local cache recovery
  useEffect(() => {
    if (!attempt || !attempt.questions) return;

    if (attempt.status !== 'IN_PROGRESS' && submitModal !== 'timeup') {
      const target = courseId
        ? `/courses/${courseId}/quiz-attempts/${attempt.id}/result`
        : `/quiz-attempts/${attempt.id}/result`;
      navigate(target, { replace: true });
      return;
    }

    let cached: Record<string, LocalAnswerEntry> = {};
    if (storageKey) {
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) cached = JSON.parse(raw);
      } catch {
        cached = {};
      }
    }

    const initialAnswers: Record<string, LocalAnswerEntry> = {};
    for (const q of attempt.questions) {
      const serverAns = q.studentAnswer;
      const hasServerAns =
        (serverAns?.selectedOptionIds?.length ?? 0) > 0 ||
        Boolean(serverAns?.textAnswer?.trim()) ||
        Object.keys(serverAns?.matches ?? {}).length > 0;

      if (hasServerAns && serverAns) {
        initialAnswers[q.id] = {
          selectedOptionIds: serverAns.selectedOptionIds ?? [],
          textAnswer: serverAns.textAnswer ?? '',
          matches: serverAns.matches ?? {},
        };
      } else if (cached[q.id]) {
        initialAnswers[q.id] = cached[q.id]!;
      } else {
        initialAnswers[q.id] = {
          selectedOptionIds: [],
          textAnswer: '',
          matches: {},
        };
      }
    }
    setAnswers(initialAnswers);
  }, [attempt, courseId, navigate, storageKey, submitModal]);

  const handleAutoSubmit = useCallback(async () => {
    try {
      const result = await submitAttempt();
      if (storageKey) {
        try {
          window.localStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
      }
      setSubmittedAttemptResultId(result.attemptId);
      setTimeupCompleted(true);
    } catch {
      // Allow manual retry if network failed during timeup
      setNetworkDisconnected(true);
    }
  }, [submitAttempt, storageKey]);

  // Countdown timer
  useEffect(() => {
    if (!attempt?.deadlineAt) return;

    const calculateTimeLeft = () => {
      const deadline = new Date(attempt.deadlineAt).getTime();
      return Math.max(0, Math.floor((deadline - Date.now()) / 1000));
    };

    setTimeLeftSeconds(calculateTimeLeft());

    const interval = setInterval(() => {
      const remaining = calculateTimeLeft();
      setTimeLeftSeconds(remaining);

      if (remaining <= 0 && !timerSubmittedRef.current) {
        timerSubmittedRef.current = true;
        clearInterval(interval);
        setTimeupCompleted(false);
        setSubmitModal('timeup');
        void handleAutoSubmit();
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [attempt?.deadlineAt, handleAutoSubmit]);

  const triggerSave = useCallback(
    async (questionId: string, payload: LocalAnswerEntry) => {
      try {
        await saveAnswer({
          questionId,
          selectedOptionIds: payload.selectedOptionIds,
          textAnswer: payload.textAnswer,
          matches: payload.matches,
        });
        unsyncedQuestionIdsRef.current.delete(questionId);
        if (unsyncedQuestionIdsRef.current.size === 0 && navigator.onLine !== false) {
          setNetworkDisconnected(false);
        }
      } catch (err: any) {
        // 409 Attempt.NotActive is not a network disconnect
        if (err?.status === 409) return;
        unsyncedQuestionIdsRef.current.add(questionId);
        setNetworkDisconnected(true);
      }
    },
    [saveAnswer]
  );

  const flushPendingAnswers = useCallback(async () => {
    setIsRetryingSync(true);
    setRetryAttemptCount((prev) => (prev >= 5 ? 1 : prev + 1));
    const qIds = Array.from(unsyncedQuestionIdsRef.current);
    let allSucceeded = true;

    for (const qId of qIds) {
      const payload = answers[qId];
      if (!payload) continue;
      try {
        await saveAnswer({
          questionId: qId,
          selectedOptionIds: payload.selectedOptionIds,
          textAnswer: payload.textAnswer,
          matches: payload.matches,
        });
        unsyncedQuestionIdsRef.current.delete(qId);
      } catch {
        allSucceeded = false;
      }
    }

    if (allSucceeded && navigator.onLine !== false) {
      setNetworkDisconnected(false);
    }
    setIsRetryingSync(false);
  }, [answers, saveAnswer]);

  // Listen to browser online/offline events for Modal 3
  useEffect(() => {
    const handleOffline = () => {
      setNetworkDisconnected(true);
    };
    const handleOnline = () => {
      void flushPendingAnswers();
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [flushPendingAnswers]);

  const updateQuestionAnswer = (
    questionId: string,
    updater: (prev: LocalAnswerEntry) => LocalAnswerEntry,
    immediate = false
  ) => {
    setAnswers((prev) => {
      const current = prev[questionId] ?? {
        selectedOptionIds: [],
        textAnswer: '',
        matches: {},
      };
      const updated = updater(current);
      const nextAll = { ...prev, [questionId]: updated };
      persistOfflineCache(nextAll);
      unsyncedQuestionIdsRef.current.add(questionId);

      const existingTimer = pendingSaveTimersRef.current.get(questionId);
      if (existingTimer) clearTimeout(existingTimer);

      if (immediate) {
        void triggerSave(questionId, updated);
      } else {
        const timer = setTimeout(() => {
          void triggerSave(questionId, updated);
        }, 800);
        pendingSaveTimersRef.current.set(questionId, timer);
      }

      return nextAll;
    });
  };

  const toggleFlag = (questionId: string) => {
    setFlaggedQuestionIds((prev) => {
      const next = new Set(prev);
      if (next.has(questionId)) next.delete(questionId);
      else next.add(questionId);
      return next;
    });
  };

  const questions = attempt?.questions ?? [];

  const isQuestionAnswered = (q: QuizQuestionDto) => {
    const ans = answers[q.id];
    if (!ans) return false;
    if (ans.selectedOptionIds && ans.selectedOptionIds.length > 0) return true;
    if (ans.textAnswer && ans.textAnswer.trim().length > 0) return true;
    if (ans.matches && Object.values(ans.matches).some((v) => Boolean(v?.trim()))) return true;
    return false;
  };

  const answeredCount = questions.filter(isQuestionAnswered).length;
  const unansweredCount = questions.length - answeredCount;
  const completionPercent =
    questions.length > 0 ? Math.round((answeredCount / questions.length) * 100) : 0;

  const handleOpenSubmitModal = () => {
    // Flush any pending saves immediately
    for (const [qId, timer] of pendingSaveTimersRef.current.entries()) {
      clearTimeout(timer);
      const payload = answers[qId];
      if (payload) void triggerSave(qId, payload);
    }
    pendingSaveTimersRef.current.clear();
    setSubmitModal('confirm');
  };

  const handleConfirmSubmit = async () => {
    try {
      const result = await submitAttempt();
      if (storageKey) {
        try {
          window.localStorage.removeItem(storageKey);
        } catch {
          // ignore
        }
      }
      setSubmitModal('none');
      const target = courseId
        ? `/courses/${courseId}/quiz-attempts/${result.attemptId}/result`
        : `/quiz-attempts/${result.attemptId}/result`;
      navigate(target, { replace: true });
    } catch {
      setSubmitModal('none');
      setNetworkDisconnected(true);
    }
  };

  const handleNavigateToResult = () => {
    const targetAttemptId = submittedAttemptResultId || attempt?.id || attemptId;
    const target = courseId
      ? `/courses/${courseId}/quiz-attempts/${targetAttemptId}/result`
      : `/quiz-attempts/${targetAttemptId}/result`;
    navigate(target, { replace: true });
  };

  const jumpToQuestion = (idx: number) => {
    setCurrentIndex(idx);
    const el = document.getElementById(`quiz-question-${idx}`);
    el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  };

  const formattedTime = useMemo(() => {
    if (timeLeftSeconds == null) return '--:--:--';
    const hours = Math.floor(timeLeftSeconds / 3600);
    const minutes = Math.floor((timeLeftSeconds % 3600) / 60);
    const seconds = timeLeftSeconds % 60;
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }, [timeLeftSeconds]);

  const isUrgentTime = timeLeftSeconds != null && timeLeftSeconds <= 300;

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center bg-background">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin text-[#ff7a1a] mx-auto" />
          <p className="text-sm font-medium text-muted-foreground">
            Đang tải đề thi và thông tin lượt làm bài...
          </p>
        </div>
      </div>
    );
  }

  if (isError || !attempt) {
    return (
      <div className="flex h-screen items-center justify-center bg-background p-4">
        <div className="max-w-md w-full rounded-2xl border border-border bg-card p-6 text-center space-y-4">
          <div className="h-12 w-12 rounded-full bg-rose-500/10 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="h-6 w-6" />
          </div>
          <h2 className="text-lg font-bold text-foreground">Không tìm thấy bài thi</h2>
          <p className="text-xs text-muted-foreground">
            {error instanceof Error
              ? error.message
              : 'Lượt thi này không tồn tại hoặc bạn không có quyền truy cập.'}
          </p>
          <Button
            type="button"
            variant="outline"
            onClick={() => navigate(-1)}
            className="w-full text-xs font-semibold"
          >
            Quay lại
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* FLOATING CORNER TIMER (Always visible, toggleable) */}
      <div className="fixed top-4 right-4 z-40">
        {isTimerHidden ? (
          <button
            type="button"
            onClick={() => setIsTimerHidden(false)}
            aria-label="Hiện thời gian còn lại"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-card/95 backdrop-blur px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground shadow-md transition-colors"
          >
            <Eye className="h-3.5 w-3.5 text-[#ff7a1a]" />
            <span>Hiện thời gian</span>
          </button>
        ) : (
          <div
            className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2 shadow-md backdrop-blur ${
              isUrgentTime
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                : 'border-border bg-card/95 text-foreground'
            }`}
          >
            <Clock className="h-4 w-4 text-[#ff7a1a] shrink-0" />
            <div className="text-right">
              <span className="text-[10px] text-muted-foreground block leading-none">
                Thời gian còn lại
              </span>
              <span className="font-mono text-sm sm:text-base font-bold leading-tight">
                {formattedTime}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setIsTimerHidden(true)}
              aria-label="Ẩn thời gian còn lại"
              title="Ẩn đồng hồ"
              className="ml-1 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <EyeOff className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* MAIN 2-COLUMN BODY */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-[1fr_280px] gap-6 items-start">
        {/* LEFT COLUMN: TITLE + ALL QUESTIONS */}
        <main className="space-y-5">
          <div className="space-y-2 pb-1">
            <button
              type="button"
              onClick={() => {
                if (courseId) navigate(`/courses/${courseId}/learn`);
                else navigate(-1);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Thoát bài thi</span>
            </button>
            <h1 className="text-lg sm:text-2xl font-bold text-foreground">
              Bài kiểm tra đánh giá kiến thức (Lần {attempt.attemptNo})
            </h1>
          </div>
          {questions.map((q, idx) => {
            const normType = normalizeQuestionType(q.questionType);
            const typeBadge = getTypeBadgeLabel(q);
            const isAnswered = isQuestionAnswered(q);
            const isFlagged = flaggedQuestionIds.has(q.id);
            const isCurrent = idx === currentIndex;
            const currentAns = answers[q.id] ?? {
              selectedOptionIds: [],
              textAnswer: '',
              matches: {},
            };

            return (
              <section
                key={q.id}
                id={`quiz-question-${idx}`}
                onFocus={() => setCurrentIndex(idx)}
                onClick={() => setCurrentIndex(idx)}
                className={`rounded-2xl border bg-card p-5 sm:p-6 space-y-4 transition-colors ${
                  isCurrent
                    ? 'border-[#ff7a1a]/60 shadow-sm'
                    : 'border-border hover:border-border/80'
                }`}
              >
                {/* Question Header */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-md px-2.5 py-1 text-xs font-bold ${
                        isAnswered || isCurrent
                          ? 'bg-[#ff7a1a]/15 text-[#ff7a1a] border border-[#ff7a1a]/30'
                          : 'bg-muted text-muted-foreground border border-border'
                      }`}
                    >
                      Câu {idx + 1} / {questions.length}
                    </span>
                    <span className="inline-flex items-center rounded-md border border-border bg-muted/40 px-2 py-1 text-[11px] font-medium text-muted-foreground">
                      {q.maxPoints} điểm
                    </span>
                    {typeBadge && (
                      <span className="inline-flex items-center rounded-md border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold text-sky-600 dark:text-sky-400">
                        {typeBadge}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleFlag(q.id);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      isFlagged
                        ? 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30'
                        : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
                    }`}
                  >
                    <Flag className={`h-3.5 w-3.5 ${isFlagged ? 'fill-current' : ''}`} />
                    <span>{isFlagged ? 'Đã gắn cờ' : 'Gắn cờ'}</span>
                  </button>
                </div>

                {/* Question Stem & Inputs */}
                {normType === 'FILLBLANK' ? (
                  <div className="space-y-4">
                    {/\{\{([^}]+)\}\}/.test(q.stem) ? (
                      <div className="text-sm sm:text-base text-foreground leading-loose flex flex-wrap items-center gap-1.5">
                        {q.stem.split(/(\{\{[^}]+\}\})/g).map((part, pIdx) => {
                          if (/^\{\{[^}]+\}\}$/.test(part)) {
                            const blankIdx =
                              q.stem
                                .slice(0, q.stem.indexOf(part))
                                .match(/\{\{[^}]+\}\}/g)?.length ?? 0;
                            const parts = (currentAns.textAnswer || '').split(';');
                            const val = parts[blankIdx] ?? '';
                            return (
                              <input
                                key={pIdx}
                                type="text"
                                value={val}
                                aria-label={`Ô trống ${blankIdx + 1}`}
                                onChange={(e) => {
                                  const nextParts = [...parts];
                                  while (nextParts.length <= blankIdx) nextParts.push('');
                                  nextParts[blankIdx] = e.target.value.replace(/;/g, ' ');
                                  updateQuestionAnswer(q.id, (prev) => ({
                                    ...prev,
                                    textAnswer: nextParts.join(';'),
                                  }));
                                }}
                                placeholder={`ô trống ${blankIdx + 1}`}
                                className="inline-block w-36 h-8 rounded-lg border border-border bg-background px-2.5 text-xs sm:text-sm font-mono font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                              />
                            );
                          }
                          return <span key={pIdx}>{part}</span>;
                        })}
                      </div>
                    ) : (
                      <>
                        <p className="text-sm sm:text-base font-medium text-foreground leading-relaxed whitespace-pre-wrap">
                          {q.stem}
                        </p>
                        <div className="space-y-2">
                          {(q.options.length > 0 ? q.options : [{ id: 'b-0', blankNo: 1 }]).map(
                            (opt: any, bIdx: number) => {
                              const parts = (currentAns.textAnswer || '').split(';');
                              const val = parts[bIdx] ?? '';
                              return (
                                <div key={opt.id || bIdx} className="flex items-center gap-3">
                                  <span className="text-xs font-semibold text-muted-foreground w-20 shrink-0">
                                    Ô trống #{bIdx + 1}:
                                  </span>
                                  <Input
                                    type="text"
                                    value={val}
                                    onChange={(e) => {
                                      const nextParts = [...parts];
                                      while (nextParts.length <= bIdx) nextParts.push('');
                                      nextParts[bIdx] = e.target.value.replace(/;/g, ' ');
                                      updateQuestionAnswer(q.id, (prev) => ({
                                        ...prev,
                                        textAnswer: nextParts.join(';'),
                                      }));
                                    }}
                                    placeholder={`Nhập đáp án ô trống ${bIdx + 1}...`}
                                    className="h-9 text-xs sm:text-sm flex-1"
                                  />
                                </div>
                              );
                            }
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <p className="text-sm sm:text-base font-medium text-foreground leading-relaxed whitespace-pre-wrap">
                    {q.stem}
                  </p>
                )}

                {/* MULTIPLE_CHOICE (Single & Multi) */}
                {(normType === 'MULTIPLECHOICE' || !normType) && (
                  <div className="space-y-2.5">
                    {q.options.map((opt, oIdx) => {
                      const selectedIds = currentAns.selectedOptionIds ?? [];
                      const isSelected = selectedIds.includes(opt.id);
                      const letter = String.fromCharCode(65 + oIdx);

                      const handleSelect = () => {
                        updateQuestionAnswer(
                          q.id,
                          (prev) => {
                            if (q.allowMultiple) {
                              const cur = prev.selectedOptionIds ?? [];
                              const next = cur.includes(opt.id)
                                ? cur.filter((id) => id !== opt.id)
                                : [...cur, opt.id];
                              return { ...prev, selectedOptionIds: next };
                            }
                            return { ...prev, selectedOptionIds: [opt.id] };
                          },
                          true
                        );
                      };

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={handleSelect}
                          className={`w-full text-left flex items-center gap-3 p-3.5 rounded-xl border transition-all ${
                            isSelected
                              ? 'border-[#ff7a1a] bg-[#ff7a1a]/10 text-foreground'
                              : 'border-border bg-background/70 hover:bg-muted/40 text-foreground'
                          }`}
                        >
                          <span
                            className={`h-5 w-5 ${q.allowMultiple ? 'rounded-md' : 'rounded-full'} border flex items-center justify-center shrink-0 transition-colors ${
                              isSelected
                                ? 'border-[#ff7a1a] bg-[#ff7a1a] text-[#2b1100]'
                                : 'border-muted-foreground/50 bg-transparent'
                            }`}
                          >
                            {isSelected && (
                              <span className="text-[10px] font-bold">
                                {q.allowMultiple ? '✓' : '●'}
                              </span>
                            )}
                          </span>
                          <span className="text-xs sm:text-sm font-medium flex-1">
                            <strong className="mr-2 text-muted-foreground">{letter}.</strong>
                            {opt.content}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* TRUE_FALSE */}
                {normType === 'TRUEFALSE' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {['Đúng', 'Sai'].map((label, tIdx) => {
                      const opt =
                        q.options.find(
                          (o) => o.content.toLowerCase() === label.toLowerCase()
                        ) || q.options[tIdx];
                      const selectedIds = currentAns.selectedOptionIds ?? [];
                      const isSelected = Boolean(opt && selectedIds.includes(opt.id));

                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => {
                            if (!opt) return;
                            updateQuestionAnswer(
                              q.id,
                              (prev) => ({ ...prev, selectedOptionIds: [opt.id] }),
                              true
                            );
                          }}
                          className={`h-12 rounded-xl border font-bold text-sm flex items-center justify-center gap-2 transition-all ${
                            isSelected
                              ? 'border-[#ff7a1a] bg-[#ff7a1a]/85 text-[#2b1100] shadow-sm'
                              : 'border-border bg-background/70 hover:bg-muted/40 text-foreground'
                          }`}
                        >
                          <span>{label === 'Đúng' ? '✓ ĐÚNG' : '✕ SAI'}</span>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* MATCHING */}
                {normType === 'MATCHING' && (
                  <div className="space-y-2.5">
                    {(() => {
                      const rightChoices = Array.from(
                        new Set(
                          q.options
                            .map((o) => o.matchContent)
                            .filter((m): m is string => Boolean(m && m.trim()))
                        )
                      );
                      return q.options.map((opt, mIdx) => {
                        const selectedRight = currentAns.matches?.[opt.id] ?? '';
                        return (
                          <div
                            key={opt.id}
                            className="grid grid-cols-1 sm:grid-cols-[1fr_1fr] gap-2.5 items-center rounded-xl border border-border bg-background/60 p-2.5"
                          >
                            <div className="flex items-center gap-2.5 px-2">
                              <span className="h-6 w-6 rounded-md bg-muted text-xs font-bold flex items-center justify-center text-muted-foreground shrink-0">
                                {mIdx + 1}
                              </span>
                              <span className="text-xs sm:text-sm font-medium text-foreground">
                                {opt.content}
                              </span>
                            </div>
                            <select
                              aria-label={`Ghép cặp cho ${opt.content}`}
                              value={selectedRight}
                              onChange={(e) => {
                                const val = e.target.value;
                                updateQuestionAnswer(
                                  q.id,
                                  (prev) => ({
                                    ...prev,
                                    matches: {
                                      ...(prev.matches ?? {}),
                                      [opt.id]: val,
                                    },
                                  }),
                                  true
                                );
                              }}
                              className="h-9 rounded-lg border border-border bg-card px-3 text-xs sm:text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                            >
                              <option value="">-- Chọn đáp án tương ứng --</option>
                              {rightChoices.map((rc, rcIdx) => (
                                <option key={rcIdx} value={rc}>
                                  {rc}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      });
                    })()}
                  </div>
                )}

                {/* SHORT_ESSAY */}
                {normType === 'SHORTESSAY' && (
                  <div className="relative">
                    <Input
                      type="text"
                      value={currentAns.textAnswer ?? ''}
                      onChange={(e) =>
                        updateQuestionAnswer(q.id, (prev) => ({
                          ...prev,
                          textAnswer: e.target.value,
                        }))
                      }
                      placeholder="Nhập câu trả lời ngắn..."
                      className="h-11 pr-24 text-sm"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] text-muted-foreground">
                      {(currentAns.textAnswer ?? '').length} ký tự
                    </span>
                  </div>
                )}

                {/* ESSAY */}
                {normType === 'ESSAY' && (
                  <div className="rounded-xl border border-border bg-background/70 overflow-hidden focus-within:ring-1 focus-within:ring-[#ff7a1a]">
                    <div className="flex items-center justify-between border-b border-border bg-muted/30 px-3 py-1.5 text-xs text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <span className="p-1 rounded hover:bg-muted">
                          <Bold className="h-3.5 w-3.5" />
                        </span>
                        <span className="p-1 rounded hover:bg-muted">
                          <Italic className="h-3.5 w-3.5" />
                        </span>
                        <span className="p-1 rounded hover:bg-muted">
                          <Code className="h-3.5 w-3.5" />
                        </span>
                        <span className="p-1 rounded hover:bg-muted">
                          <List className="h-3.5 w-3.5" />
                        </span>
                        <span className="ml-2 text-[11px]">Hỗ trợ Markdown &amp; Code</span>
                      </div>
                    </div>
                    <textarea
                      rows={5}
                      value={currentAns.textAnswer ?? ''}
                      onChange={(e) =>
                        updateQuestionAnswer(q.id, (prev) => ({
                          ...prev,
                          textAnswer: e.target.value,
                        }))
                      }
                      placeholder="Nhập bài viết tự luận chi tiết của bạn..."
                      className="w-full bg-transparent p-3.5 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none resize-y"
                    />
                    <div className="flex items-center justify-between border-t border-border/60 px-3.5 py-2 text-[11px] text-muted-foreground">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        ✓ Tự động lưu nháp bài làm
                      </span>
                      <span>
                        {(currentAns.textAnswer ?? '').trim()
                          ? (currentAns.textAnswer ?? '').trim().split(/\s+/).length
                          : 0}{' '}
                        từ
                      </span>
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </main>

        {/* RIGHT STICKY SIDEBAR: QUESTION NAVIGATOR & SUBMIT */}
        <aside className="lg:sticky lg:top-20 rounded-2xl border border-border bg-card p-4 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-foreground">Điều hướng câu hỏi</h2>
            <span className="text-[11px] font-semibold text-muted-foreground">
              {answeredCount}/{questions.length} đã làm
            </span>
          </div>

          <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
            <div
              className="h-full bg-[#ff7a1a] transition-all duration-300"
              style={{ width: `${completionPercent}%` }}
            />
          </div>

          <div className="grid grid-cols-5 gap-2">
            {questions.map((q, idx) => {
              const isAnswered = isQuestionAnswered(q);
              const isCurrent = idx === currentIndex;
              const isFlagged = flaggedQuestionIds.has(q.id);

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => jumpToQuestion(idx)}
                  className={`relative h-9 rounded-lg text-xs font-bold border transition-all ${
                    isAnswered
                      ? 'bg-[#ff7a1a] border-[#ff7a1a] text-[#2b1100]'
                      : isCurrent
                        ? 'bg-background border-[#ff7a1a] text-foreground ring-1 ring-[#ff7a1a]/40'
                        : 'bg-background border-border text-muted-foreground hover:text-foreground hover:border-foreground/40'
                  }`}
                >
                  {idx + 1}
                  {isFlagged && (
                    <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="pt-2 border-t border-border space-y-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-muted-foreground">Tiến độ hoàn thành</span>
              <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                {completionPercent}%
              </span>
            </div>
            <Button
              type="button"
              onClick={handleOpenSubmitModal}
              disabled={isSubmitting}
              className="w-full h-10 rounded-xl bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#2b1100] font-bold text-xs sm:text-sm gap-2 shadow-sm"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              NỘP BÀI THI
            </Button>
          </div>
        </aside>
      </div>

      {/* MODAL 1: XÁC NHẬN NỘP BÀI */}
      <Dialog
        open={submitModal === 'confirm'}
        onOpenChange={(open) => !open && setSubmitModal('none')}
      >
        <DialogContent className="sm:max-w-md p-6 space-y-4">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#ff7a1a]/15 border border-[#ff7a1a]/30 text-[#ff7a1a] flex items-center justify-center shrink-0">
              <FileText className="h-5 w-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-foreground">Nộp bài kiểm tra?</h2>
              <p className="text-xs text-muted-foreground">
                Vui lòng rà soát lại tiến độ trước khi đóng bài thi.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                Đã làm {answeredCount} / {questions.length} câu
              </span>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                {completionPercent}% hoàn thành
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{ width: `${completionPercent}%` }}
              />
            </div>
            {unansweredCount > 0 && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                Còn {unansweredCount} câu chưa trả lời sẽ được tính 0 điểm.
              </p>
            )}
          </div>

          <p className="text-xs text-muted-foreground leading-relaxed">
            Sau khi nộp, hệ thống sẽ chốt điểm số và bạn không thể thay đổi đáp án. Bạn có chắc chắn muốn nộp bài thi ngay bây giờ?
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSubmitModal('none')}
              disabled={isSubmitting}
              className="text-xs font-semibold"
            >
              Quay lại làm tiếp
            </Button>
            <Button
              type="button"
              onClick={handleConfirmSubmit}
              disabled={isSubmitting}
              className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#2b1100] font-bold text-xs gap-1.5"
            >
              {isSubmitting ? 'Đang nộp...' : 'Nộp bài ngay'}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* MODAL 2: HẾT THỜI GIAN LÀM BÀI */}
      <Dialog open={submitModal === 'timeup'} onOpenChange={() => {}}>
        <DialogContent className="sm:max-w-md p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center shrink-0">
              <Hourglass className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-bold text-foreground">Hết giờ làm bài!</h2>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-medium text-foreground">
              <RefreshCw
                className={`h-3.5 w-3.5 text-[#ff7a1a] ${!timeupCompleted ? 'animate-spin' : ''}`}
              />
              <span>Tự động nộp bài và niêm phong</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
              <div
                className={`h-full bg-[#ff7a1a] transition-all duration-500 ${
                  timeupCompleted ? 'w-full' : 'w-2/3 animate-pulse'
                }`}
              />
            </div>
          </div>

          {timeupCompleted && (
            <>
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>Đã nộp bài thành công</span>
              </div>

              <div className="flex justify-center pt-1">
                <Button
                  type="button"
                  onClick={handleNavigateToResult}
                  className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#2b1100] font-bold text-xs px-5"
                >
                  Xem kết quả &amp; bài giải
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL 3: CẢNH BÁO MẤT KẾT NỐI */}
      <Dialog
        open={networkDisconnected}
        onOpenChange={(open) => !open && setNetworkDisconnected(false)}
      >
        <DialogContent className="sm:max-w-md p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 flex items-center justify-center shrink-0">
              <WifiOff className="h-5 w-5" />
            </div>
            <h2 className="text-lg font-bold text-foreground">Mất kết nối mạng</h2>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2 text-xs text-muted-foreground leading-relaxed">
            <p>
              Không thể gửi đáp án tới máy chủ. Hệ thống đang tự động kích hoạt tiến trình kết nối ngầm.
            </p>
            <p className="font-semibold text-amber-600 dark:text-amber-400">
              ⚠ KHÔNG tắt tab hoặc tải lại trình duyệt để bảo toàn câu hỏi đã làm.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-muted/30 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-rose-500 font-medium">
                ● Đang thử kết nối lại...
              </span>
              <span className="font-mono text-muted-foreground">
                Lần thử {retryAttemptCount} / 5
              </span>
            </div>
            <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-medium">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Dữ liệu cục bộ: An toàn trong LocalStorage ({answeredCount} câu)</span>
            </div>
          </div>

          <div className="flex justify-center pt-1">
            <Button
              type="button"
              onClick={() => void flushPendingAnswers()}
              disabled={isRetryingSync}
              className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#2b1100] font-bold text-xs px-5 gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isRetryingSync ? 'animate-spin' : ''}`} />
              {isRetryingSync ? 'Đang thử lại...' : 'Thử lại ngay'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
