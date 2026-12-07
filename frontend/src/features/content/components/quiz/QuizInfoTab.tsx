import { useState, useRef, useEffect, useId } from 'react';
import {
  FileText,
  Clock,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  X,
  Plus,
  Dices,
  Bold,
  Italic,
  Underline,
  List,
  ListOrdered,
  Code,
  Link2,
  AlertCircle,
} from 'lucide-react';
import {
  Button,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/shared/ui';
import { useChaptersQuery, type QuizConfig, type BlockDto } from '../../api/contentApi';

interface QuizInfoTabProps {
  courseId: string;
  currentChapterId?: string;
  currentChapterBlocks?: BlockDto[];
  title: string;
  body: string;
  config: QuizConfig;
  hasUnsavedChanges: boolean;
  isSaving?: boolean;
  onChangeTitle: (title: string) => void;
  onChangeBody: (body: string) => void;
  onChangeConfig: (updater: (prev: QuizConfig) => QuizConfig) => void;
  onResetChanges: () => void;
  onSaveConfig: () => Promise<void> | void;
}

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function fromLocalDateTimeInput(val: string): string | null {
  if (!val) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function generateRandomPassword(length = 12): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '@#$!%';
  const all = upper + lower + digits + symbols;
  const chars = [
    upper[Math.floor(Math.random() * upper.length)] ?? 'P',
    lower[Math.floor(Math.random() * lower.length)] ?? 'y',
    digits[Math.floor(Math.random() * digits.length)] ?? '2',
    symbols[Math.floor(Math.random() * symbols.length)] ?? '@',
  ];
  for (let i = chars.length; i < length; i++) {
    chars.push(all[Math.floor(Math.random() * all.length)] ?? 'a');
  }
  return chars.sort(() => Math.random() - 0.5).join('');
}

const RESULT_MODES = [
  {
    value: 'AFTER_EACH_ANSWER' as const,
    title: 'Ngay sau khi chọn',
    description:
      'Dành cho bài luyện tập tự do. Người học nhận phản hồi giải thích ngay tức thì sau mỗi câu.',
  },
  {
    value: 'AFTER_SUBMIT' as const,
    title: 'Ngay sau khi nộp',
    description:
      'Học viên thấy ngay tổng điểm và kết quả bài làm ngay khi bấm nộp bài kiểm tra.',
  },
  {
    value: 'AFTER_CLOSE' as const,
    title: 'Sau khi đóng bài',
    description:
      'Chỉ công bố điểm và đáp án chi tiết sau khi thời hạn làm bài kiểm tra kết thúc để chống gian lận.',
  },
  {
    value: 'AFTER_GRADING' as const,
    title: 'Chấm sau thủ công',
    description:
      'Dành cho bài thi có câu tự luận dài cần giảng viên chấm tay trước khi phát hành bảng điểm.',
  },
];

export function QuizInfoTab({
  courseId,
  currentChapterId,
  currentChapterBlocks = [],
  title,
  body,
  config,
  hasUnsavedChanges,
  isSaving = false,
  onChangeTitle,
  onChangeBody,
  onChangeConfig,
  onResetChanges,
  onSaveConfig,
}: QuizInfoTabProps) {
  const titleInputId = useId();
  const openAtId = useId();
  const closeAtId = useId();
  const timeLimitId = useId();
  const maxAttemptsId = useId();
  const unlimitedAttemptsId = useId();
  const passScoreId = useId();
  const passwordInputId = useId();
  const allowReviewId = useId();

  const descRef = useRef<HTMLDivElement>(null);
  const isInternalDescEditRef = useRef(false);

  const [scheduleMode, setScheduleMode] = useState<'SCHEDULED' | 'IMMEDIATE'>(
    config.openAt || config.closeAt ? 'SCHEDULED' : 'IMMEDIATE'
  );
  const [passwordEnabled, setPasswordEnabled] = useState<boolean>(
    Boolean((config.hasPassword && !config.clearPassword) || config.password)
  );
  const [showPassword, setShowPassword] = useState(false);
  const [isPrereqModalOpen, setIsPrereqModalOpen] = useState(false);
  const [touchedFields, setTouchedFields] = useState<Record<string, boolean>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const { data: chapters = [] } = useChaptersQuery(courseId);

  // Sync schedule mode & password enabled when config resets
  useEffect(() => {
    setScheduleMode(config.openAt || config.closeAt ? 'SCHEDULED' : 'IMMEDIATE');
    setPasswordEnabled(Boolean((config.hasPassword && !config.clearPassword) || config.password));
  }, [config.openAt, config.closeAt, config.hasPassword, config.clearPassword, config.password]);

  // Sync description HTML into contentEditable
  useEffect(() => {
    if (descRef.current && !isInternalDescEditRef.current) {
      if (descRef.current.innerHTML !== (body || '')) {
        descRef.current.innerHTML = body || '';
      }
    }
    isInternalDescEditRef.current = false;
  }, [body]);

  const handleExecDescFormat = (command: string, value?: string) => {
    descRef.current?.focus();
    document.execCommand(command, false, value);
    if (descRef.current) {
      isInternalDescEditRef.current = true;
      onChangeBody(descRef.current.innerHTML);
    }
  };

  const handleInsertLink = () => {
    const url = window.prompt('Nhập đường dẫn liên kết (URL):', 'https://');
    if (url && url.trim()) {
      handleExecDescFormat('createLink', url.trim());
    }
  };

  const handleToggleScheduleMode = (mode: 'SCHEDULED' | 'IMMEDIATE') => {
    setScheduleMode(mode);
    if (mode === 'IMMEDIATE') {
      onChangeConfig((prev) => ({
        ...prev,
        openAt: null,
        closeAt: null,
        timeLimitMinutes: prev.timeLimitMinutes && prev.timeLimitMinutes > 0 ? prev.timeLimitMinutes : 45,
        resultDisplay: prev.resultDisplay === 'AFTER_CLOSE' ? 'AFTER_SUBMIT' : prev.resultDisplay,
      }));
    } else {
      const now = new Date();
      const later = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
      onChangeConfig((prev) => ({
        ...prev,
        openAt: prev.openAt || now.toISOString(),
        closeAt: prev.closeAt || later.toISOString(),
      }));
    }
  };

  const handleTogglePassword = () => {
    const next = !passwordEnabled;
    setPasswordEnabled(next);
    if (!next) {
      onChangeConfig((prev) => ({
        ...prev,
        password: null,
        clearPassword: true,
      }));
    } else {
      onChangeConfig((prev) => ({
        ...prev,
        clearPassword: false,
      }));
    }
  };

  const handleGeneratePassword = () => {
    const pwd = generateRandomPassword(12);
    setPasswordEnabled(true);
    setShowPassword(true);
    onChangeConfig((prev) => ({
      ...prev,
      password: pwd,
      clearPassword: false,
    }));
  };

  // Validation (deferred until touched/blur or submitAttempted)
  const titleError = !title.trim() ? 'Vui lòng nhập tên bài kiểm tra.' : null;
  const scheduleError =
    scheduleMode === 'SCHEDULED'
      ? !config.openAt || !config.closeAt
        ? 'Vui lòng chọn cả thời gian mở đề và thời gian đóng đề.'
        : new Date(config.openAt) >= new Date(config.closeAt)
          ? 'Thời gian mở đề phải trước thời gian đóng đề.'
          : null
      : null;
  const timeLimitError =
    scheduleMode === 'IMMEDIATE' && (!config.timeLimitMinutes || config.timeLimitMinutes <= 0)
      ? 'Khi đăng ngay không hẹn giờ, vui lòng nhập thời gian làm bài lớn hơn 0 phút.'
      : null;
  const passScoreVal = config.passScore ?? 70;
  const passScoreError =
    passScoreVal < 0 || passScoreVal > 100 ? 'Điểm ngưỡng đạt phải nằm trong khoảng 0 - 100%.' : null;
  const resultModeError =
    config.resultDisplay === 'AFTER_CLOSE' && !config.closeAt
      ? "Chế độ 'Sau khi đóng bài' yêu cầu phải hẹn thời gian đóng đề."
      : null;

  const hasAnyError = Boolean(
    titleError || scheduleError || timeLimitError || passScoreError || resultModeError
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitAttempted(true);
    if (hasAnyError) return;
    await onSaveConfig();
  };

  const prerequisites = config.prerequisites || [];
  const isUnlimitedAttempts = config.maxAttempts === null || config.maxAttempts === undefined;

  const resolvePrerequisiteLabel = (targetKind?: string, targetId?: string): string => {
    if (!targetId) return 'Nội dung tiên quyết';
    if (targetKind === 'CHAPTER') {
      const ch = chapters.find((c) => c.id === targetId);
      return ch?.title || `Chương ${targetId.slice(0, 8)}`;
    }
    const blk = currentChapterBlocks.find((b) => b.id === targetId);
    return blk?.title || `Khối nội dung ${targetId.slice(0, 8)}`;
  };

  const togglePrerequisite = (targetKind: 'CHAPTER' | 'BLOCK', targetId: string) => {
    onChangeConfig((prev) => {
      const list = prev.prerequisites || [];
      const exists = list.some((p) => p.targetKind === targetKind && p.targetId === targetId);
      return {
        ...prev,
        prerequisites: exists
          ? list.filter((p) => !(p.targetKind === targetKind && p.targetId === targetId))
          : [...list, { targetKind, targetId }],
      };
    });
  };

  const scoreOutOfTen = ((passScoreVal / 10) || 0).toFixed(1).replace('.', ',');

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      {/* SECTION 1: THÔNG TIN CHUNG */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#ff7a1a]/15 text-[#ff7a1a] flex items-center justify-center">
            <FileText className="h-4 w-4" />
          </div>
          <h2 className="text-base font-bold text-foreground">Thông tin chung</h2>
        </div>

        {/* Tên bài kiểm tra */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor={titleInputId} className="text-xs font-semibold text-foreground">
              Tên bài kiểm tra <span className="text-destructive">*</span>
            </label>
            <span className="text-[11px] font-medium text-muted-foreground">
              {title.length} / 120 ký tự
            </span>
          </div>
          <Input
            id={titleInputId}
            name="quizTitle"
            maxLength={120}
            required
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            onBlur={() => setTouchedFields((p) => ({ ...p, title: true }))}
            placeholder="Ví dụ: Kiểm tra Giữa kỳ: Cấu trúc điều khiển & Hàm Python"
            aria-invalid={(touchedFields.title || submitAttempted) && Boolean(titleError)}
            aria-describedby={(touchedFields.title || submitAttempted) && titleError ? 'quiz-title-err' : undefined}
            className="bg-background/70 text-sm"
          />
          {(touchedFields.title || submitAttempted) && titleError && (
            <p id="quiz-title-err" className="text-xs text-destructive flex items-center gap-1 pt-0.5">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {titleError}
            </p>
          )}
        </div>

        {/* Mô tả và hướng dẫn làm bài */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-foreground block">
            Mô tả và hướng dẫn làm bài
          </label>
          <div className="rounded-xl border border-border bg-background/70 overflow-hidden focus-within:ring-2 focus-within:ring-[#ff7a1a]/40">
            <div className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/30 px-2.5 py-1.5">
              <button
                type="button"
                onClick={() => handleExecDescFormat('bold')}
                title="In đậm"
                aria-label="In đậm"
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Bold className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleExecDescFormat('italic')}
                title="In nghiêng"
                aria-label="In nghiêng"
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Italic className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleExecDescFormat('underline')}
                title="Gạch chân"
                aria-label="Gạch chân"
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Underline className="h-3.5 w-3.5" />
              </button>
              <div className="h-4 w-px bg-border mx-1" />
              <button
                type="button"
                onClick={() => handleExecDescFormat('insertUnorderedList')}
                title="Danh sách dấu chấm"
                aria-label="Danh sách dấu chấm"
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <List className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleExecDescFormat('insertOrderedList')}
                title="Danh sách đánh số"
                aria-label="Danh sách đánh số"
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <ListOrdered className="h-3.5 w-3.5" />
              </button>
              <div className="h-4 w-px bg-border mx-1" />
              <button
                type="button"
                onClick={() => handleExecDescFormat('formatBlock', 'PRE')}
                title="Đoạn mã"
                aria-label="Đoạn mã"
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Code className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={handleInsertLink}
                title="Chèn liên kết"
                aria-label="Chèn liên kết"
                className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
              >
                <Link2 className="h-3.5 w-3.5" />
              </button>
            </div>
            <div
              ref={descRef}
              contentEditable
              suppressContentEditableWarning
              role="textbox"
              aria-multiline="true"
              aria-label="Mô tả và hướng dẫn làm bài"
              data-placeholder="Nhập mô tả hoặc hướng dẫn làm bài cho học viên..."
              onInput={() => {
                if (descRef.current) {
                  isInternalDescEditRef.current = true;
                  onChangeBody(descRef.current.innerHTML);
                }
              }}
              className="min-h-[110px] p-3 text-sm text-foreground outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground/50 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
            />
          </div>
        </div>
      </section>

      {/* SECTION 2: THỜI GIAN VÀ LƯỢT LÀM BÀI */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#ff7a1a]/15 text-[#ff7a1a] flex items-center justify-center">
            <Clock className="h-4 w-4" />
          </div>
          <h2 className="text-base font-bold text-foreground">Thời gian và lượt làm bài</h2>
        </div>

        <fieldset className="space-y-3">
          <legend className="sr-only">Lịch mở và đóng đề thi</legend>

          {/* Option 1: Scheduled */}
          <div
            className={`rounded-xl border p-4 transition-colors ${
              scheduleMode === 'SCHEDULED'
                ? 'border-[#ff7a1a]/60 bg-[#ff7a1a]/5'
                : 'border-border bg-background/50 hover:bg-muted/20'
            }`}
          >
            <label className="flex items-center gap-2.5 cursor-pointer">
              <input
                type="radio"
                name="quiz-schedule-mode"
                checked={scheduleMode === 'SCHEDULED'}
                onChange={() => handleToggleScheduleMode('SCHEDULED')}
                className="h-4 w-4 accent-[#ff7a1a]"
              />
              <span className="text-xs sm:text-sm font-semibold text-foreground">
                Hẹn giờ mở/đóng đề thi
              </span>
            </label>

            {scheduleMode === 'SCHEDULED' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 pl-6">
                <div className="space-y-1">
                  <label htmlFor={openAtId} className="text-[11px] font-medium text-muted-foreground block">
                    Thời gian mở đề
                  </label>
                  <Input
                    id={openAtId}
                    type="datetime-local"
                    value={toLocalDateTimeInput(config.openAt)}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        openAt: fromLocalDateTimeInput(e.target.value),
                      }))
                    }
                    onBlur={() => setTouchedFields((p) => ({ ...p, schedule: true }))}
                    className="text-xs bg-background/80"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor={closeAtId} className="text-[11px] font-medium text-muted-foreground block">
                    Thời gian đóng đề
                  </label>
                  <Input
                    id={closeAtId}
                    type="datetime-local"
                    value={toLocalDateTimeInput(config.closeAt)}
                    onChange={(e) =>
                      onChangeConfig((prev) => ({
                        ...prev,
                        closeAt: fromLocalDateTimeInput(e.target.value),
                      }))
                    }
                    onBlur={() => setTouchedFields((p) => ({ ...p, schedule: true }))}
                    className="text-xs bg-background/80"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Option 2: Immediate */}
          <div
            className={`rounded-xl border p-4 transition-colors ${
              scheduleMode === 'IMMEDIATE'
                ? 'border-[#ff7a1a]/60 bg-[#ff7a1a]/5'
                : 'border-border bg-background/50 hover:bg-muted/20'
            }`}
          >
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="radio"
                name="quiz-schedule-mode"
                checked={scheduleMode === 'IMMEDIATE'}
                onChange={() => handleToggleScheduleMode('IMMEDIATE')}
                className="h-4 w-4 mt-0.5 accent-[#ff7a1a]"
              />
              <div>
                <span className="text-xs sm:text-sm font-semibold text-foreground block">
                  Đăng ngay khi bấm Đăng tải
                </span>
                <span className="text-[11px] text-muted-foreground">
                  Bài thi hiển thị ngay lập tức; không giới hạn ngày đóng
                </span>
              </div>
            </label>
          </div>

          {(touchedFields.schedule || submitAttempted) && scheduleError && (
            <p className="text-xs text-destructive flex items-center gap-1">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              {scheduleError}
            </p>
          )}
        </fieldset>

        {/* Duration, Max Attempts, Pass Score */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          {/* Thời gian làm bài */}
          <div className="space-y-1.5">
            <label htmlFor={timeLimitId} className="text-xs font-semibold text-foreground block">
              Thời gian làm bài
            </label>
            <div className="relative">
              <Input
                id={timeLimitId}
                type="number"
                min={1}
                max={600}
                value={config.timeLimitMinutes ?? ''}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    timeLimitMinutes: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                onBlur={() => setTouchedFields((p) => ({ ...p, timeLimit: true }))}
                placeholder={scheduleMode === 'IMMEDIATE' ? '60' : 'Không giới hạn'}
                className="pr-12 text-sm bg-background/70"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                phút
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">Tính giờ từ lúc bấm bắt đầu</p>
            {(touchedFields.timeLimit || submitAttempted) && timeLimitError && (
              <p className="text-xs text-destructive flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {timeLimitError}
              </p>
            )}
          </div>

          {/* Số lần được làm */}
          <div className="space-y-1.5">
            <label htmlFor={maxAttemptsId} className="text-xs font-semibold text-foreground block">
              Số lần được làm
            </label>
            <div className="relative">
              <Input
                id={maxAttemptsId}
                type="number"
                min={1}
                max={50}
                disabled={isUnlimitedAttempts}
                value={isUnlimitedAttempts ? '' : (config.maxAttempts ?? '')}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    maxAttempts: e.target.value ? Math.max(1, Number(e.target.value)) : 1,
                  }))
                }
                placeholder={isUnlimitedAttempts ? 'Vô hạn' : '2'}
                className="pr-12 text-sm bg-background/70 disabled:opacity-50"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                lượt
              </span>
            </div>
            <div className="flex items-center gap-2 pt-0.5">
              <input
                id={unlimitedAttemptsId}
                type="checkbox"
                checked={isUnlimitedAttempts}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    maxAttempts: e.target.checked ? null : 2,
                  }))
                }
                className="h-3.5 w-3.5 rounded border-border accent-[#ff7a1a]"
              />
              <label htmlFor={unlimitedAttemptsId} className="text-[11px] text-muted-foreground cursor-pointer">
                Không giới hạn
              </label>
            </div>
          </div>

          {/* Điểm ngưỡng đạt */}
          <div className="space-y-1.5">
            <label htmlFor={passScoreId} className="text-xs font-semibold text-foreground block">
              Điểm ngưỡng đạt
            </label>
            <div className="relative">
              <Input
                id={passScoreId}
                type="number"
                min={0}
                max={100}
                value={config.passScore ?? 70}
                onChange={(e) =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    passScore: e.target.value === '' ? 0 : Number(e.target.value),
                  }))
                }
                onBlur={() => setTouchedFields((p) => ({ ...p, passScore: true }))}
                className="pr-10 text-sm bg-background/70"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground pointer-events-none">
                %
              </span>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Tối thiểu {scoreOutOfTen}/10 để đạt bài
            </p>
            {(touchedFields.passScore || submitAttempted) && passScoreError && (
              <p className="text-xs text-destructive flex items-center gap-1">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                {passScoreError}
              </p>
            )}
          </div>
        </div>
      </section>

      {/* SECTION 3: ĐIỀU KIỆN TRUY CẬP */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#ff7a1a]/15 text-[#ff7a1a] flex items-center justify-center">
            <Lock className="h-4 w-4" />
          </div>
          <h2 className="text-base font-bold text-foreground">Điều kiện truy cập</h2>
        </div>

        {/* Mật khẩu bài kiểm tra */}
        <div className="rounded-xl border border-border bg-background/40 p-4 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-xs sm:text-sm font-semibold text-foreground block">
                Mật khẩu bài kiểm tra
              </span>
              {passwordEnabled && config.hasPassword && !config.password && (
                <span className="text-[11px] text-emerald-500 font-medium">
                  Đã thiết lập mật khẩu (nhập giá trị mới nếu muốn thay đổi)
                </span>
              )}
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={passwordEnabled}
              aria-label="Bật mật khẩu bài kiểm tra"
              onClick={handleTogglePassword}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${
                passwordEnabled ? 'bg-[#ff7a1a]' : 'bg-muted-foreground/30'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                  passwordEnabled ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {passwordEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 pt-1">
              <div className="relative">
                <label htmlFor={passwordInputId} className="sr-only">
                  Nhập mật khẩu bài kiểm tra
                </label>
                <Input
                  id={passwordInputId}
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={config.password || ''}
                  onChange={(e) =>
                    onChangeConfig((prev) => ({
                      ...prev,
                      password: e.target.value,
                      clearPassword: false,
                    }))
                  }
                  placeholder={
                    config.hasPassword
                      ? '•••••••• (giữ nguyên nếu không nhập mới)'
                      : 'Nhập mật khẩu truy cập đề thi...'
                  }
                  className="pr-10 text-xs sm:text-sm bg-background/80"
                />
                <button
                  type="button"
                  aria-pressed={showPassword}
                  aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                  onClick={() => setShowPassword((s) => !s)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground rounded"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleGeneratePassword}
                className="h-10 px-3.5 text-xs gap-1.5 border-border/80 bg-background/80"
              >
                <Dices className="h-3.5 w-3.5 text-[#ff7a1a]" />
                Tạo mật khẩu ngẫu nhiên
              </Button>
            </div>
          )}
        </div>

        {/* Điều kiện tiên quyết */}
        <div className="space-y-2.5">
          <div>
            <h3 className="text-xs font-semibold text-foreground">Điều kiện tiên quyết</h3>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              Học viên chỉ có thể mở đề nếu đã hoàn thành 100% các nội dung sau:
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {prerequisites.map((prereq, idx) => (
              <span
                key={`${prereq.targetKind}-${prereq.targetId}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400"
              >
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate max-w-[240px]">
                  {resolvePrerequisiteLabel(prereq.targetKind, prereq.targetId)}
                </span>
                <button
                  type="button"
                  aria-label={`Xóa điều kiện ${resolvePrerequisiteLabel(prereq.targetKind, prereq.targetId)}`}
                  onClick={() =>
                    prereq.targetKind &&
                    prereq.targetId &&
                    togglePrerequisite(prereq.targetKind, prereq.targetId)
                  }
                  className="ml-0.5 rounded p-0.5 hover:bg-emerald-500/20 text-muted-foreground hover:text-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}

            <button
              type="button"
              onClick={() => setIsPrereqModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-foreground/40 transition-colors"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm điều kiện tiên quyết
            </button>
          </div>
        </div>
      </section>

      {/* SECTION 4: HIỂN THỊ KẾT QUẢ */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-5 shadow-xs">
        <div className="flex items-center gap-2.5">
          <div className="h-8 w-8 rounded-lg bg-[#ff7a1a]/15 text-[#ff7a1a] flex items-center justify-center">
            <Eye className="h-4 w-4" />
          </div>
          <h2 className="text-base font-bold text-foreground">Hiển thị kết quả</h2>
        </div>

        <fieldset className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <legend className="sr-only">Thời điểm hiển thị kết quả</legend>
          {RESULT_MODES.map((mode) => {
            const isSelected = (config.resultDisplay || 'AFTER_SUBMIT') === mode.value;
            return (
              <label
                key={mode.value}
                className={`relative flex flex-col justify-between gap-2 rounded-xl border p-4 cursor-pointer transition-all ${
                  isSelected
                    ? 'border-[#ff7a1a] bg-[#ff7a1a]/10 ring-1 ring-[#ff7a1a]/40'
                    : 'border-border bg-background/50 hover:bg-muted/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-foreground">
                      {mode.title}
                    </span>
                    {isSelected && (
                      <span className="rounded bg-[#ff7a1a] px-1.5 py-0.5 text-[10px] font-bold text-[#3b1700]">
                        Đang chọn
                      </span>
                    )}
                  </div>
                  <input
                    type="radio"
                    name="quiz-result-display"
                    checked={isSelected}
                    onChange={() =>
                      onChangeConfig((prev) => ({ ...prev, resultDisplay: mode.value }))
                    }
                    className="h-4 w-4 accent-[#ff7a1a]"
                  />
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  {mode.description}
                </p>
              </label>
            );
          })}
        </fieldset>

        {submitAttempted && resultModeError && (
          <p className="text-xs text-destructive flex items-center gap-1">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            {resultModeError}
          </p>
        )}

        {/* Allow detailed review checkbox */}
        <div className="flex items-start gap-2.5 pt-1 border-t border-border/60">
          <input
            id={allowReviewId}
            type="checkbox"
            checked={config.allowReview ?? true}
            onChange={(e) =>
              onChangeConfig((prev) => ({ ...prev, allowReview: e.target.checked }))
            }
            className="h-4 w-4 mt-0.5 rounded border-border accent-[#ff7a1a]"
          />
          <label htmlFor={allowReviewId} className="cursor-pointer">
            <span className="text-xs font-semibold text-foreground block">
              Cho phép học viên xem lại lời giải chi tiết
            </span>
            <span className="text-[11px] text-muted-foreground">
              Bao gồm đáp án đúng, gợi ý tham khảo và tài liệu đọc bổ trợ
            </span>
          </label>
        </div>
      </section>

      {/* BOTTOM ACTION BAR */}
      <div className="flex items-center justify-end gap-3 pt-2">
        <Button
          type="button"
          variant="outline"
          onClick={onResetChanges}
          disabled={!hasUnsavedChanges || isSaving}
          className="text-xs h-9 px-4"
        >
          Hủy thay đổi
        </Button>
        <Button
          type="submit"
          variant="primary"
          disabled={isSaving}
          className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#3b1700] font-bold text-xs h-9 px-5 shadow-xs"
        >
          {isSaving ? 'Đang lưu...' : 'Lưu cấu hình'}
        </Button>
      </div>

      {/* PREREQUISITE PICKER DIALOG */}
      <Dialog open={isPrereqModalOpen} onOpenChange={(open) => !open && setIsPrereqModalOpen(false)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Chọn điều kiện tiên quyết</DialogTitle>
            <DialogDescription>
              Học viên phải hoàn thành 100% các chương hoặc khối bài học được chọn trước khi mở bài kiểm tra này.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-72 overflow-y-auto space-y-2 py-2">
            {chapters.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                Khóa học chưa có chương bài học nào khác.
              </p>
            ) : (
              chapters
                .filter((ch) => ch.id && ch.id !== currentChapterId)
                .map((ch) => {
                  const chId = ch.id!;
                  const isChecked = prerequisites.some(
                    (p) => p.targetKind === 'CHAPTER' && p.targetId === chId
                  );
                  return (
                    <label
                      key={chId}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3 cursor-pointer text-xs transition-colors ${
                        isChecked
                          ? 'border-emerald-500/50 bg-emerald-500/10'
                          : 'border-border hover:bg-muted/30'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => togglePrerequisite('CHAPTER', chId)}
                          className="h-4 w-4 rounded accent-emerald-500"
                        />
                        <span className="font-semibold text-foreground truncate">
                          {ch.title}
                        </span>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                        {ch.status === 'PUBLISHED' ? 'Đã xuất bản' : 'Nháp'}
                      </span>
                    </label>
                  );
                })
            )}
          </div>

          <DialogFooter>
            <Button type="button" variant="primary" size="sm" onClick={() => setIsPrereqModalOpen(false)}>
              Xong
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </form>
  );
}
