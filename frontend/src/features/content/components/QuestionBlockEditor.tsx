import { useState, useEffect, useRef, useCallback } from 'react';
import {
  GripVertical,
  Building2,
  BookmarkCheck,
  Trash2,
  Plus,
  CheckCircle2,
  Lightbulb,
  KeyRound,
  Lock,
  Info,
  AlertCircle,
  Bold,
  Italic,
  Code,
  Sigma,
  Link2,
  Loader2,
  X,
  Sparkles,
} from 'lucide-react';
import {
  Button,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  useToast,
} from '@/shared/ui';
import {
  useQuestionDetailQuery,
  useQuestionsQuery,
  useCreateQuestionMutation,
  useUpdateQuestionMutation,
  useSetQuestionStatusByIdMutation,
  type QuestionType,
  type QuestionOptionItem,
  type QuestionSettingsDto,
  type QuestionItemDto,
} from '../api/contentApi';

interface QuestionBlockEditorProps {
  courseId?: string;
  blockId?: string;
  title?: string | null;
  questionId?: string | null;
  onUpdate: (updates: { title?: string | null; questionId?: string | null }) => void;
  onAddQuestionBelow?: () => void;
  onOpenAiQuestion?: () => void;
  onRegisterQuestionSaver?: (
    blockId: string,
    saver: (() => Promise<string | null>) | null
  ) => void;
}

const QUESTION_TYPES: Array<{ value: QuestionType; label: string }> = [
  { value: 'MULTIPLE_CHOICE', label: 'Trắc nghiệm một đáp án' },
  { value: 'MULTIPLE_SELECT', label: 'Trắc nghiệm nhiều đáp án' },
  { value: 'TRUE_FALSE', label: 'Đúng / Sai' },
  { value: 'FILL_BLANK', label: 'Điền khuyết (Fill in the blanks)' },
  { value: 'MATCHING', label: 'Ghép cặp (Matching)' },
  { value: 'SHORT_ESSAY', label: 'Tự luận ngắn (Short Answer)' },
  { value: 'ESSAY', label: 'Tự luận (Long Essay)' },
];

function defaultOptionsForType(type: QuestionType): QuestionOptionItem[] {
  switch (type) {
    case 'TRUE_FALSE':
      return [
        { position: 1, content: 'Đúng', isCorrect: true },
        { position: 2, content: 'Sai', isCorrect: false },
      ];
    case 'MULTIPLE_SELECT':
      return [
        { position: 1, content: '', isCorrect: true },
        { position: 2, content: '', isCorrect: true },
        { position: 3, content: '', isCorrect: false },
        { position: 4, content: '', isCorrect: false },
      ];
    case 'MATCHING':
      return [
        { position: 1, content: '', matchContent: '' },
        { position: 2, content: '', matchContent: '' },
      ];
    case 'FILL_BLANK':
      return [{ position: 1, content: '', blankNo: 1, isCorrect: true }];
    case 'SHORT_ESSAY':
    case 'ESSAY':
      return [];
    default:
      return [
        { position: 1, content: '', isCorrect: true },
        { position: 2, content: '', isCorrect: false },
        { position: 3, content: '', isCorrect: false },
        { position: 4, content: '', isCorrect: false },
      ];
  }
}

function extractBlanksFromStem(stemText: string): string[] {
  const regex = /\{\{([^}]+)\}\}/g;
  const matches: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = regex.exec(stemText)) !== null) {
    matches.push((match[1] || '').trim());
  }
  return matches;
}

export function QuestionBlockEditor({
  courseId = '',
  blockId = '',
  questionId,
  onUpdate,
  onAddQuestionBelow,
  onOpenAiQuestion,
  onRegisterQuestionSaver,
}: QuestionBlockEditorProps) {
  const { pushToast } = useToast();

  const { data: loadedQuestion } = useQuestionDetailQuery(courseId, questionId);
  const { data: bankData } = useQuestionsQuery(courseId, { pageSize: 50 });
  const bankQuestions = bankData?.items ?? [];

  const createQuestionMutation = useCreateQuestionMutation(courseId);
  const updateQuestionMutation = useUpdateQuestionMutation(courseId, questionId || '');
  const setStatusMutation = useSetQuestionStatusByIdMutation(courseId);

  // Local editor state
  const [questionType, setQuestionType] = useState<QuestionType>('MULTIPLE_CHOICE');
  const [stem, setStem] = useState('');
  const [defaultPoints, setDefaultPoints] = useState<number>(1.0);
  const [explanation, setExplanation] = useState('');
  const [referenceAnswer, setReferenceAnswer] = useState('');
  const [options, setOptions] = useState<QuestionOptionItem[]>(() =>
    defaultOptionsForType('MULTIPLE_CHOICE')
  );
  const [settings, setSettings] = useState<QuestionSettingsDto>({
    caseSensitiveBlanks: [],
    distractors: [],
    partialCredit: true,
    shuffleRight: true,
    maxLength: 200,
  });

  const [isLocalDirty, setIsLocalDirty] = useState(false);
  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [bankSearch, setBankSearch] = useState('');
  const [newDistractorInput, setNewDistractorInput] = useState('');
  const [showAddDistractor, setShowAddDistractor] = useState(false);
  const [touchedMatchingRows, setTouchedMatchingRows] = useState<Record<number, boolean>>({});
  const draggedOptionIdxRef = useRef<number | null>(null);
  const stemRef = useRef<HTMLTextAreaElement>(null);

  // Hydrate local state when loadedQuestion arrives
  const lastHydratedKeyRef = useRef<string>('');
  useEffect(() => {
    if (!loadedQuestion) return;
    const hydrateKey = `${loadedQuestion.id}:${loadedQuestion.updatedAt || ''}`;
    if (lastHydratedKeyRef.current === hydrateKey) return;
    lastHydratedKeyRef.current = hydrateKey;

    const effectiveType: QuestionType =
      loadedQuestion.questionType === 'MULTIPLE_CHOICE' && loadedQuestion.allowMultiple
        ? 'MULTIPLE_SELECT'
        : loadedQuestion.questionType;

    setQuestionType(effectiveType);
    setStem(loadedQuestion.stem || '');
    setDefaultPoints(loadedQuestion.defaultPoints ?? 1.0);
    setExplanation(loadedQuestion.explanation || '');
    setReferenceAnswer(loadedQuestion.referenceAnswer || '');
    setOptions(
      loadedQuestion.options && loadedQuestion.options.length > 0
        ? loadedQuestion.options.map((o, idx) => ({
            ...o,
            position: o.position || idx + 1,
          }))
        : defaultOptionsForType(effectiveType)
    );
    setSettings({
      caseSensitiveBlanks: loadedQuestion.settings?.caseSensitiveBlanks ?? [],
      distractors: loadedQuestion.settings?.distractors ?? [],
      partialCredit: loadedQuestion.settings?.partialCredit ?? true,
      shuffleRight: loadedQuestion.settings?.shuffleRight ?? true,
      maxLength:
        loadedQuestion.settings?.maxLength ??
        (effectiveType === 'ESSAY' ? 1000 : 200),
    });
    setIsLocalDirty(false);
  }, [loadedQuestion]);

  const markDirty = () => setIsLocalDirty(true);

  const handleTypeChange = (nextType: QuestionType) => {
    setQuestionType(nextType);
    setOptions(defaultOptionsForType(nextType));
    setTouchedMatchingRows({});
    setSettings((prev) => ({
      ...prev,
      maxLength: nextType === 'ESSAY' ? 1000 : nextType === 'SHORT_ESSAY' ? 200 : prev.maxLength,
    }));
    markDirty();
  };

  // Auto-parse {{blank}} tokens for FILL_BLANK when typing stem
  const handleFillBlankStemChange = (nextStem: string) => {
    setStem(nextStem);
    markDirty();
    const extracted = extractBlanksFromStem(nextStem);
    if (extracted.length > 0) {
      setOptions(
        extracted.map((val, idx) => ({
          position: idx + 1,
          blankNo: idx + 1,
          content: val,
          isCorrect: true,
        }))
      );
    }
  };

  // Helper: wrap selected text in stem with markdown/token syntax
  const applyStemSnippet = (prefix: string, suffix: string, fallback = '') => {
    const el = stemRef.current;
    if (!el) return;
    const start = el.selectionStart ?? stem.length;
    const end = el.selectionEnd ?? stem.length;
    const selected = stem.slice(start, end) || fallback;
    const next = stem.slice(0, start) + prefix + selected + suffix + stem.slice(end);
    if (questionType === 'FILL_BLANK') {
      handleFillBlankStemChange(next);
    } else {
      setStem(next);
      markDirty();
    }
  };

  // Option handlers
  const handleAddOption = () => {
    const nextPos = options.length + 1;
    if (questionType === 'MATCHING') {
      setOptions([...options, { position: nextPos, content: '', matchContent: '' }]);
    } else if (questionType === 'FILL_BLANK') {
      setOptions([
        ...options,
        { position: nextPos, content: '', blankNo: nextPos, isCorrect: true },
      ]);
    } else {
      setOptions([...options, { position: nextPos, content: '', isCorrect: false }]);
    }
    markDirty();
  };

  const handleRemoveOption = (index: number) => {
    const updated = options
      .filter((_, i) => i !== index)
      .map((opt, i) => ({
        ...opt,
        position: i + 1,
        blankNo: questionType === 'FILL_BLANK' ? i + 1 : opt.blankNo,
      }));
    setOptions(updated);
    markDirty();
  };

  const handleMoveOption = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= options.length) return;
    const next = [...options];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    setOptions(next.map((o, i) => ({ ...o, position: i + 1 })));
    markDirty();
  };

  const handleToggleCorrect = (index: number) => {
    if (questionType === 'MULTIPLE_CHOICE' || questionType === 'TRUE_FALSE') {
      setOptions(
        options.map((o, i) => ({
          ...o,
          position: i + 1,
          isCorrect: i === index,
        }))
      );
    } else {
      setOptions(
        options.map((o, i) =>
          i === index ? { ...o, position: i + 1, isCorrect: !o.isCorrect } : o
        )
      );
    }
    markDirty();
  };

  const handleToggleBlankCaseSensitive = (blankNo: number) => {
    const current = settings.caseSensitiveBlanks || [];
    const exists = current.includes(blankNo);
    setSettings((prev) => ({
      ...prev,
      caseSensitiveBlanks: exists
        ? current.filter((n) => n !== blankNo)
        : [...current, blankNo],
    }));
    markDirty();
  };

  const handleAddDistractor = () => {
    const trimmed = newDistractorInput.trim();
    if (!trimmed) return;
    setSettings((prev) => ({
      ...prev,
      distractors: [...(prev.distractors || []), trimmed],
    }));
    setNewDistractorInput('');
    setShowAddDistractor(false);
    markDirty();
  };

  const handleRemoveDistractor = (idx: number) => {
    setSettings((prev) => ({
      ...prev,
      distractors: (prev.distractors || []).filter((_, i) => i !== idx),
    }));
    markDirty();
  };

  // Save to Question Bank (creates or updates + promotes to READY if valid)
  const saveQuestionToBank = useCallback(
    async (silent = false): Promise<string | null> => {
      if (!courseId) return questionId || null;
      if (!stem.trim()) {
        if (!silent) {
          pushToast({
            title: 'Vui lòng nhập nội dung câu hỏi trước khi lưu',
            tone: 'warning',
          });
        }
        return questionId || null;
      }

      const apiType: QuestionType =
        questionType === 'MULTIPLE_SELECT' ? 'MULTIPLE_CHOICE' : questionType;
      const allowMultiple = questionType === 'MULTIPLE_SELECT';

      const cleanOptions = options.map((o, i) => ({
        ...o,
        position: i + 1,
        blankNo: questionType === 'FILL_BLANK' ? i + 1 : o.blankNo ?? null,
        isCorrect: Boolean(o.isCorrect),
      }));

      // Essay/ShortEssay READY rule requires referenceAnswer or explanation
      const effectiveExplanation = explanation.trim() || null;
      const effectiveRefAnswer = referenceAnswer.trim() || null;

      const payload = {
        questionType: apiType,
        allowMultiple,
        stem: stem.trim(),
        explanation: effectiveExplanation,
        referenceAnswer: effectiveRefAnswer,
        difficultyCode: loadedQuestion?.difficultyCode ?? 1,
        defaultPoints: Math.max(0.5, defaultPoints || 1),
        tags: loadedQuestion?.tags ?? [],
        options: cleanOptions,
        settings,
      };

      try {
        let savedId = questionId || '';
        if (questionId) {
          const updated = await updateQuestionMutation.mutateAsync(payload);
          savedId = updated.id;
        } else {
          const created = await createQuestionMutation.mutateAsync(payload);
          savedId = created.id;
          onUpdate({
            title: stem.trim().slice(0, 80),
            questionId: created.id,
          });
        }

        // Try setting status READY (if validation fails e.g. missing distractor/blank, leave as DRAFT)
        if (savedId) {
          try {
            await setStatusMutation.mutateAsync({
              questionId: savedId,
              status: 'READY',
            });
          } catch {
            // Keep DRAFT if optional/required fields for READY aren't complete yet
          }
        }

        setIsLocalDirty(false);
        if (!silent) {
          pushToast({
            title: questionId
              ? 'Đã cập nhật câu hỏi trong ngân hàng'
              : 'Đã lưu câu hỏi mới vào ngân hàng',
            tone: 'success',
          });
        }
        return savedId || null;
      } catch (err) {
        const errObj = err as { detail?: string; title?: string; message?: string };
        pushToast({
          title: 'Không thể lưu câu hỏi',
          description:
            errObj?.detail ||
            errObj?.message ||
            errObj?.title ||
            'Vui lòng kiểm tra lại dữ liệu câu hỏi.',
          tone: 'error',
        });
        if (silent) {
          throw err;
        }
        return null;
      }
    },
    [
      courseId,
      questionId,
      stem,
      questionType,
      options,
      explanation,
      referenceAnswer,
      loadedQuestion,
      defaultPoints,
      settings,
      updateQuestionMutation,
      createQuestionMutation,
      onUpdate,
      setStatusMutation,
      pushToast,
    ]
  );

  // Register auto-saver with ChapterEditorPage
  useEffect(() => {
    if (!onRegisterQuestionSaver || !blockId) return;
    const saver = async () => {
      if (!questionId || isLocalDirty) {
        return saveQuestionToBank(true);
      }
      return questionId;
    };
    onRegisterQuestionSaver(blockId, saver);
    return () => onRegisterQuestionSaver(blockId, null);
  }, [onRegisterQuestionSaver, blockId, questionId, isLocalDirty, saveQuestionToBank]);

  const handlePickFromBank = (q: QuestionItemDto) => {
    lastHydratedKeyRef.current = `${q.id}:${q.updatedAt || ''}`;
    const effType: QuestionType =
      q.questionType === 'MULTIPLE_CHOICE' && q.allowMultiple
        ? 'MULTIPLE_SELECT'
        : q.questionType;
    setQuestionType(effType);
    setStem(q.stem || '');
    setDefaultPoints(q.defaultPoints ?? 1);
    setExplanation(q.explanation || '');
    setReferenceAnswer(q.referenceAnswer || '');
    setOptions(
      q.options && q.options.length > 0
        ? q.options.map((o, i) => ({ ...o, position: o.position || i + 1 }))
        : defaultOptionsForType(effType)
    );
    setSettings({
      caseSensitiveBlanks: q.settings?.caseSensitiveBlanks ?? [],
      distractors: q.settings?.distractors ?? [],
      partialCredit: q.settings?.partialCredit ?? true,
      shuffleRight: q.settings?.shuffleRight ?? true,
      maxLength: q.settings?.maxLength ?? (effType === 'ESSAY' ? 1000 : 200),
    });
    setIsLocalDirty(false);
    setIsBankModalOpen(false);
    onUpdate({
      title: q.stem.slice(0, 80),
      questionId: q.id,
    });
  };

  const isSaving =
    createQuestionMutation.isPending ||
    updateQuestionMutation.isPending ||
    setStatusMutation.isPending;

  const perPairPoints =
    questionType === 'MATCHING' && options.length > 0
      ? (defaultPoints / options.length).toFixed(1).replace('.', ',')
      : '0,5';

  const filteredBank = bankQuestions.filter((q) =>
    !bankSearch.trim()
      ? true
      : q.stem.toLowerCase().includes(bankSearch.trim().toLowerCase())
  );

  return (
    <div className="space-y-4 rounded-xl border border-border/90 bg-card p-4 sm:p-5">
      {/* TOP BAR */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border/70 pb-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <GripVertical className="h-4 w-4 text-muted-foreground shrink-0" />

          {/* Question type dropdown */}
          <select
            value={questionType}
            onChange={(e) => handleTypeChange(e.target.value as QuestionType)}
            aria-label="Loại câu hỏi"
            className="h-9 rounded-lg border border-border bg-background/80 px-3 text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
          >
            {QUESTION_TYPES.map((qt) => (
              <option key={qt.value} value={qt.value}>
                {qt.label}
              </option>
            ))}
          </select>

          {/* Points pill */}
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background/80 px-2.5 h-9 text-xs">
            <span className="text-muted-foreground">Điểm:</span>
            <Input
              type="number"
              min={0.5}
              max={100}
              step={0.5}
              value={defaultPoints}
              onChange={(e) => {
                setDefaultPoints(Number(e.target.value) || 1);
                markDirty();
              }}
              aria-label="Điểm câu hỏi"
              className="h-6 w-14 border-0 bg-transparent p-0 text-center text-xs font-bold focus-visible:ring-0"
            />
            <span className="text-muted-foreground">đ</span>
          </div>
        </div>

        {/* Right actions: Tạo bằng AI, Từ ngân hàng & Lưu vào kho */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenAiQuestion?.()}
            className="h-8 px-3 text-xs font-semibold border-[#ff7a1a]/40 bg-[#ff7a1a]/15 text-[#ff7a1a] hover:bg-[#ff7a1a]/25 gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Tạo bằng AI
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsBankModalOpen(true)}
            className="h-8 px-3 text-xs font-medium gap-1.5"
          >
            <Building2 className="h-3.5 w-3.5" />
            Chọn từ ngân hàng
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isSaving}
            onClick={() => saveQuestionToBank(false)}
            className={`h-8 px-3 text-xs font-semibold gap-1.5 ${
              isLocalDirty || !questionId
                ? 'border-[#ff7a1a]/50 bg-[#ff7a1a]/15 text-[#ff7a1a] hover:bg-[#ff7a1a]/25'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
            }`}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Đang lưu...
              </>
            ) : (
              <>
                <BookmarkCheck className="h-3.5 w-3.5" />
                {questionId && !isLocalDirty ? 'Đã lưu ngân hàng' : 'Lưu vào ngân hàng'}
              </>
            )}
          </Button>
        </div>
      </div>

      {/* ======================================================= */}
      {/* TYPE: SHORT_ESSAY (Image 6)                             */}
      {/* ======================================================= */}
      {questionType === 'SHORT_ESSAY' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
              Nội dung câu hỏi ngắn
            </label>
            <textarea
              ref={stemRef}
              rows={2}
              value={stem}
              onChange={(e) => {
                setStem(e.target.value);
                markDirty();
              }}
              placeholder="Nhập câu hỏi trả lời ngắn..."
              className="w-full rounded-xl border border-border bg-background/70 p-3.5 text-sm sm:text-base font-semibold text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
            />
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-border bg-background/40 px-4 py-2.5 text-xs">
            <span className="text-muted-foreground">Giới hạn câu trả lời:</span>
            <Input
              type="number"
              min={20}
              max={2000}
              value={settings.maxLength ?? 200}
              onChange={(e) => {
                setSettings((prev) => ({
                  ...prev,
                  maxLength: Number(e.target.value) || 200,
                }));
                markDirty();
              }}
              className="h-7 w-20 text-center text-xs font-bold bg-card"
            />
            <span className="text-muted-foreground">ký tự</span>
          </div>

          <div className="rounded-xl border border-border bg-background/40 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5 text-[#ff7a1a]" />
                Đáp án mẫu / Tiêu chí chấp nhận
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                <Lock className="h-3 w-3" />
                Chỉ giảng viên thấy
              </span>
            </div>
            <textarea
              rows={2}
              value={referenceAnswer}
              onChange={(e) => {
                setReferenceAnswer(e.target.value);
                markDirty();
              }}
              placeholder="Nhập từ khóa hoặc đáp án mẫu để giảng viên/hệ thống đối chiếu khi chấm..."
              className="w-full rounded-lg border border-border bg-card/80 p-3 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
            />
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TYPE: ESSAY (Image 7)                                   */}
      {/* ======================================================= */}
      {questionType === 'ESSAY' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
              Đề bài luận chuyên sâu
            </label>
            <textarea
              ref={stemRef}
              rows={3}
              value={stem}
              onChange={(e) => {
                setStem(e.target.value);
                markDirty();
              }}
              placeholder="Nhập đề bài luận chuyên sâu..."
              className="w-full rounded-xl border border-border bg-background/70 p-3.5 text-sm sm:text-base font-semibold text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
            />
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-border bg-background/40 px-4 py-2.5 text-xs">
            <span className="text-muted-foreground">Giới hạn độ dài:</span>
            <Input
              type="number"
              min={50}
              max={10000}
              value={settings.maxLength ?? 1000}
              onChange={(e) => {
                setSettings((prev) => ({
                  ...prev,
                  maxLength: Number(e.target.value) || 1000,
                }));
                markDirty();
              }}
              className="h-7 w-24 text-center text-xs font-bold bg-card"
            />
            <span className="text-muted-foreground">từ</span>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground block">
              Ghi chú và lời giải chi tiết cho người học:
            </label>
            <textarea
              rows={3}
              value={explanation || referenceAnswer}
              onChange={(e) => {
                setExplanation(e.target.value);
                setReferenceAnswer(e.target.value);
                markDirty();
              }}
              placeholder="Nhập đáp án chuẩn hoặc gợi ý đọc thêm tài liệu..."
              className="w-full rounded-xl border border-border bg-background/60 p-3 text-xs sm:text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
            />
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TYPE: FILL_BLANK (Image 3)                              */}
      {/* ======================================================= */}
      {questionType === 'FILL_BLANK' && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Đoạn văn câu hỏi
              </label>
              <span className="text-[11px] text-muted-foreground">
                Dùng cú pháp <code className="text-[#ff7a1a]">{'{{từ_khóa}}'}</code> để tạo chỗ trống tự động
              </span>
            </div>
            <textarea
              ref={stemRef}
              rows={3}
              value={stem}
              onChange={(e) => handleFillBlankStemChange(e.target.value)}
              placeholder="Ví dụ: Trong hàm Python lồng nhau, ta sử dụng từ khóa {{nonlocal}} hoặc {{global}}."
              className="w-full rounded-xl border border-border bg-background/70 p-3.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Cấu hình câu trả lời chuẩn
              </span>
              <button
                type="button"
                onClick={handleAddOption}
                className="text-xs font-semibold text-[#ff7a1a] hover:underline inline-flex items-center gap-1"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm chỗ trống
              </button>
            </div>

            <div className="space-y-2.5">
              {options.map((opt, idx) => {
                const blankNo = opt.blankNo ?? idx + 1;
                const isCaseSensitive = (settings.caseSensitiveBlanks || []).includes(blankNo);
                return (
                  <div
                    key={idx}
                    className="rounded-xl border border-border bg-background/50 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="h-5 w-5 rounded-full bg-[#ff7a1a]/20 text-[#ff7a1a] text-[11px] font-bold flex items-center justify-center">
                          {blankNo}
                        </span>
                        <span className="text-xs font-semibold text-foreground">
                          Chỗ trống {blankNo}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[11px] text-muted-foreground">
                          Phân biệt hoa/thường:
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isCaseSensitive}
                          aria-label={`Phân biệt hoa thường cho chỗ trống ${blankNo}`}
                          onClick={() => handleToggleBlankCaseSensitive(blankNo)}
                          className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${
                            isCaseSensitive ? 'bg-[#ff7a1a]' : 'bg-muted-foreground/30'
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                              isCaseSensitive ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                        {options.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveOption(idx)}
                            className="p-1 text-muted-foreground hover:text-destructive"
                            aria-label={`Xóa chỗ trống ${blankNo}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 rounded-lg border border-border bg-card/80 px-3 py-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                      <Input
                        value={opt.content}
                        onChange={(e) => {
                          setOptions(
                            options.map((o, i) =>
                              i === idx ? { ...o, content: e.target.value, blankNo } : o
                            )
                          );
                          markDirty();
                        }}
                        placeholder="Nhập đáp án chấp nhận (cách nhau bằng ; nếu nhiều đáp án)..."
                        className="h-7 border-0 bg-transparent p-0 font-mono text-xs focus-visible:ring-0"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TYPE: MATCHING (Image 5)                                */}
      {/* ======================================================= */}
      {questionType === 'MATCHING' && (
        <div className="space-y-4">
          {/* Stem + toolbar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Nội dung câu hỏi
              </label>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-background/60 px-1.5 py-0.5">
                <button
                  type="button"
                  onClick={() => applyStemSnippet('**', '**', 'chữ đậm')}
                  className="p-1 text-muted-foreground hover:text-foreground"
                  title="In đậm"
                >
                  <Bold className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => applyStemSnippet('*', '*', 'chữ nghiêng')}
                  className="p-1 text-muted-foreground hover:text-foreground"
                  title="In nghiêng"
                >
                  <Italic className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => applyStemSnippet('`', '`', 'code')}
                  className="p-1 text-muted-foreground hover:text-foreground"
                  title="Mã inline"
                >
                  <Code className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => applyStemSnippet('[', '](https://)', 'liên kết')}
                  className="p-1 text-muted-foreground hover:text-foreground"
                  title="Liên kết"
                >
                  <Link2 className="h-3 w-3" />
                </button>
              </div>
            </div>
            <textarea
              ref={stemRef}
              rows={2}
              value={stem}
              onChange={(e) => {
                setStem(e.target.value);
                markDirty();
              }}
              placeholder="Ghép mỗi khái niệm ở cột trái với định nghĩa tương ứng ở cột phải..."
              className="w-full rounded-xl border border-border bg-background/70 p-3.5 text-sm font-medium text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
            />
          </div>

          {/* Pairs list */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                Thiết lập các cặp tương ứng
              </span>
              <span className="rounded-md bg-emerald-500/15 border border-emerald-500/25 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500">
                Tỷ lệ: {perPairPoints} đ / cặp
              </span>
            </div>

            <div className="space-y-2">
              {options.map((opt, idx) => {
                const isRightInvalid =
                  touchedMatchingRows[idx] && !(opt.matchContent || '').trim();
                return (
                  <div
                    key={idx}
                    draggable
                    onDragStart={() => {
                      draggedOptionIdxRef.current = idx;
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (
                        draggedOptionIdxRef.current !== null &&
                        draggedOptionIdxRef.current !== idx
                      ) {
                        handleMoveOption(draggedOptionIdxRef.current, idx);
                      }
                      draggedOptionIdxRef.current = null;
                    }}
                    className="rounded-xl border border-border bg-background/40 p-2.5 space-y-1"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-[28px_1fr_20px_1fr_32px] items-center gap-2">
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <GripVertical className="h-3.5 w-3.5 cursor-grab shrink-0" />
                        <span className="font-mono font-bold">{idx + 1}</span>
                      </div>

                      <Input
                        value={opt.content}
                        onChange={(e) => {
                          setOptions(
                            options.map((o, i) =>
                              i === idx ? { ...o, content: e.target.value } : o
                            )
                          );
                          markDirty();
                        }}
                        placeholder="Vế trái (khái niệm)..."
                        className="h-9 text-xs bg-card/80"
                      />

                      <span className="hidden sm:inline text-center text-[#ff7a1a] font-bold">
                        →
                      </span>

                      <Input
                        value={opt.matchContent || ''}
                        onChange={(e) => {
                          setOptions(
                            options.map((o, i) =>
                              i === idx ? { ...o, matchContent: e.target.value } : o
                            )
                          );
                          markDirty();
                        }}
                        onBlur={() =>
                          setTouchedMatchingRows((prev) => ({ ...prev, [idx]: true }))
                        }
                        placeholder="Vế phải (định nghĩa)..."
                        aria-invalid={isRightInvalid}
                        className={`h-9 text-xs bg-card/80 ${
                          isRightInvalid ? 'border-rose-500 ring-1 ring-rose-500/40' : ''
                        }`}
                      />

                      <button
                        type="button"
                        disabled={options.length <= 2}
                        onClick={() => handleRemoveOption(idx)}
                        aria-label={`Xóa cặp ${idx + 1}`}
                        className="h-8 w-8 flex items-center justify-center rounded-lg text-muted-foreground hover:text-destructive disabled:opacity-30 justify-self-end"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {isRightInvalid && (
                      <p className="text-[11px] text-rose-400 flex items-center gap-1 sm:pl-[calc(50%+18px)]">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        Có ô còn trống
                      </p>
                    )}
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handleAddOption}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#ff7a1a] hover:underline pt-1"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm cặp mới
            </button>
          </div>

          {/* Distractors box */}
          <div className="rounded-xl border border-border bg-background/40 p-4 space-y-2.5">
            <div className="flex items-start gap-2">
              <Info className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
              <div>
                <span className="text-xs font-semibold text-foreground block">
                  Đáp án nhiễu (Distractors - Tùy chọn)
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Chỉ xuất hiện ở danh sách lựa chọn bên phải, không tương ứng với bất kỳ vế trái nào nhằm tăng tính phân loại học viên.
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(settings.distractors || []).map((dist, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-foreground"
                >
                  <span>{dist}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveDistractor(idx)}
                    aria-label={`Xóa đáp án nhiễu ${dist}`}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            {showAddDistractor ? (
              <div className="flex items-center gap-2 pt-1">
                <Input
                  value={newDistractorInput}
                  onChange={(e) => setNewDistractorInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddDistractor();
                    }
                  }}
                  placeholder="Nhập đáp án nhiễu..."
                  className="h-8 text-xs max-w-xs bg-card"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleAddDistractor}
                  className="h-8 text-xs"
                >
                  Thêm
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAddDistractor(false)}
                  className="h-8 text-xs"
                >
                  Hủy
                </Button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowAddDistractor(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-400 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm đáp án nhiễu
              </button>
            )}
          </div>

          {/* Matching Options */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-background/40 px-4 py-3 text-xs">
            <label className="flex items-center gap-2 cursor-pointer font-medium text-foreground">
              <input
                type="checkbox"
                checked={settings.partialCredit ?? true}
                onChange={(e) => {
                  setSettings((prev) => ({ ...prev, partialCredit: e.target.checked }));
                  markDirty();
                }}
                className="h-4 w-4 rounded accent-[#ff7a1a]"
              />
              <span>Chấm điểm một phần (Partial credit)</span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer font-medium text-foreground">
              <input
                type="checkbox"
                checked={settings.shuffleRight ?? true}
                onChange={(e) => {
                  setSettings((prev) => ({ ...prev, shuffleRight: e.target.checked }));
                  markDirty();
                }}
                className="h-4 w-4 rounded accent-[#ff7a1a]"
              />
              <span>Đảo ngẫu nhiên thứ tự cột phải</span>
            </label>
          </div>
        </div>
      )}

      {/* ======================================================= */}
      {/* TYPE: MULTIPLE_CHOICE / MULTIPLE_SELECT / TRUE_FALSE    */}
      {/* ======================================================= */}
      {(questionType === 'MULTIPLE_CHOICE' ||
        questionType === 'MULTIPLE_SELECT' ||
        questionType === 'TRUE_FALSE') && (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                Nội dung câu hỏi
              </label>
              <div className="flex items-center gap-1 rounded-lg border border-border bg-background/60 px-1.5 py-0.5">
                <button
                  type="button"
                  onClick={() => applyStemSnippet('**', '**', 'chữ đậm')}
                  className="p-1 text-muted-foreground hover:text-foreground"
                  title="In đậm"
                >
                  <Bold className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => applyStemSnippet('*', '*', 'chữ nghiêng')}
                  className="p-1 text-muted-foreground hover:text-foreground"
                  title="In nghiêng"
                >
                  <Italic className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => applyStemSnippet('`', '`', 'code')}
                  className="p-1 text-muted-foreground hover:text-foreground"
                  title="Mã inline"
                >
                  <Code className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => applyStemSnippet('$', '$', 'x^2')}
                  className="p-1 text-muted-foreground hover:text-foreground"
                  title="Công thức toán"
                >
                  <Sigma className="h-3 w-3" />
                </button>
              </div>
            </div>

            <textarea
              ref={stemRef}
              rows={3}
              value={stem}
              onChange={(e) => {
                setStem(e.target.value);
                markDirty();
              }}
              placeholder="Nhập nội dung câu hỏi..."
              className="w-full rounded-xl border border-border bg-background/70 p-3.5 text-sm font-medium text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
            />
          </div>

          <div className="space-y-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
              Danh sách đáp án
            </span>

            <div className="space-y-2">
              {options.map((opt, idx) => {
                const letter = String.fromCharCode(65 + idx);
                const isCorrect = Boolean(opt.isCorrect);

                return (
                  <div
                    key={idx}
                    draggable={questionType !== 'TRUE_FALSE'}
                    onDragStart={() => {
                      draggedOptionIdxRef.current = idx;
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (
                        draggedOptionIdxRef.current !== null &&
                        draggedOptionIdxRef.current !== idx
                      ) {
                        handleMoveOption(draggedOptionIdxRef.current, idx);
                      }
                      draggedOptionIdxRef.current = null;
                    }}
                    className={`flex items-center gap-2.5 rounded-xl border px-3 py-2 transition-colors ${
                      isCorrect
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-border bg-background/50 hover:border-border/90'
                    }`}
                  >
                    {questionType !== 'TRUE_FALSE' && (
                      <GripVertical className="h-3.5 w-3.5 text-muted-foreground cursor-grab shrink-0" />
                    )}

                    <input
                      type={questionType === 'MULTIPLE_SELECT' ? 'checkbox' : 'radio'}
                      name={`correct-opt-${blockId || 'q'}`}
                      checked={isCorrect}
                      onChange={() => handleToggleCorrect(idx)}
                      aria-label={`Đánh dấu đáp án ${letter} là đúng`}
                      className="h-4 w-4 accent-emerald-500 cursor-pointer shrink-0"
                    />

                    <span className="text-xs font-bold text-muted-foreground w-5 shrink-0">
                      {letter}.
                    </span>

                    <Input
                      value={opt.content}
                      disabled={questionType === 'TRUE_FALSE'}
                      onChange={(e) => {
                        setOptions(
                          options.map((o, i) =>
                            i === idx ? { ...o, content: e.target.value } : o
                          )
                        );
                        markDirty();
                      }}
                      placeholder={`Nhập phương án ${letter}...`}
                      className="h-8 border-0 bg-transparent p-0 text-xs sm:text-sm focus-visible:ring-0"
                    />

                    {isCorrect && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-500 shrink-0">
                        <CheckCircle2 className="h-3 w-3" />
                        Đáp án đúng
                      </span>
                    )}

                    {questionType !== 'TRUE_FALSE' && options.length > 2 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveOption(idx)}
                        aria-label={`Xóa phương án ${letter}`}
                        className="p-1 text-muted-foreground hover:text-destructive shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {questionType !== 'TRUE_FALSE' && (
              <button
                type="button"
                onClick={handleAddOption}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#ff7a1a] hover:underline pt-1"
              >
                <Plus className="h-3.5 w-3.5" />
                Thêm phương án lựa chọn
              </button>
            )}
          </div>
        </div>
      )}

      {/* EXPLANATION SECTION (Shown for non-essay types) */}
      {questionType !== 'SHORT_ESSAY' && questionType !== 'ESSAY' && (
        <div className="rounded-xl border border-border bg-background/40 p-3.5 space-y-1.5">
          <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
            <Lightbulb className="h-3.5 w-3.5 text-amber-400" />
            {questionType === 'MATCHING'
              ? 'Giải thích đáp án (Hiển thị khi học viên xem lại bài):'
              : 'Giải thích chi tiết (Hiển thị sau khi người học nộp bài)'}
          </label>
          <textarea
            rows={2}
            value={explanation}
            onChange={(e) => {
              setExplanation(e.target.value);
              markDirty();
            }}
            placeholder="Nhập lời giải thích hoặc kiến thức bổ trợ..."
            className="w-full rounded-lg border border-border/70 bg-card/60 p-2.5 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
          />
        </div>
      )}

      {/* ADD ANOTHER QUESTION BLOCK BELOW */}
      {onAddQuestionBelow && (
        <button
          type="button"
          onClick={onAddQuestionBelow}
          className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-xs font-semibold text-[#ff7a1a] hover:bg-[#ff7a1a]/10 hover:border-[#ff7a1a]/50 transition-colors"
        >
          <Plus className="h-3.5 w-3.5" />
          Thêm câu hỏi
        </button>
      )}

      {/* BANK QUESTION PICKER MODAL */}
      <Dialog open={isBankModalOpen} onOpenChange={(open) => !open && setIsBankModalOpen(false)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Chọn câu hỏi từ Ngân hàng</DialogTitle>
            <DialogDescription>
              Chọn một câu hỏi có sẵn trong ngân hàng câu hỏi của khóa học để gắn vào khối này.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <Input
              value={bankSearch}
              onChange={(e) => setBankSearch(e.target.value)}
              placeholder="Tìm kiếm nội dung câu hỏi..."
              className="text-xs"
            />

            <div className="max-h-80 overflow-y-auto space-y-2">
              {filteredBank.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  Không tìm thấy câu hỏi phù hợp trong ngân hàng.
                </p>
              ) : (
                filteredBank.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handlePickFromBank(q)}
                    className="w-full text-left flex items-center justify-between gap-3 rounded-xl border border-border bg-background/60 p-3 hover:border-[#ff7a1a]/60 hover:bg-[#ff7a1a]/10 transition-colors"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px]">
                        <span className="px-1.5 py-0.5 rounded bg-muted font-semibold text-foreground">
                          {QUESTION_TYPES.find((t) => t.value === q.questionType)?.label ||
                            q.questionType}
                        </span>
                        <span
                          className={`px-1.5 py-0.5 rounded font-semibold ${
                            q.status === 'READY'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : 'bg-amber-500/15 text-amber-500'
                          }`}
                        >
                          {q.status === 'READY' ? 'Sẵn sàng' : 'Bản nháp'}
                        </span>
                      </div>
                      <p className="text-xs font-medium text-foreground line-clamp-2">
                        {q.stem}
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#ff7a1a] shrink-0">
                      {q.defaultPoints} đ
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
