import { useState, useRef, useEffect, useId, useMemo } from 'react';
import {
  Calendar,
  Bold,
  Italic,
  Underline,
  Code,
  List,
  ListOrdered,
  Link2,
  Sigma,
  X,
  Plus,
  Target,
  CheckCircle2,
} from 'lucide-react';
import {
  Input,
  Button,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  useToast,
} from '@/shared/ui';
import {
  useClos,
  useComponent,
  useUpsertComponent,
  BloomBadge,
} from '@/features/assessment';

export interface AssignmentConfig {
  dueAt?: string | null;
  maxPoints?: number | null;
  maxFileSizeBytes?: number;
}

interface AssignmentBlockEditorProps {
  courseId?: string;
  blockId?: string;
  isBlockSavedInDb?: boolean;
  title?: string | null;
  body?: string | null;
  assignmentConfig?: AssignmentConfig | null;
  onUpdate: (updates: {
    title?: string | null;
    body?: string | null;
    assignmentConfig?: AssignmentConfig;
  }) => void;
  onSaveChapterFirst?: () => Promise<boolean>;
}

function formatDateTimeLocal(isoString?: string | null): string {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '';
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
  } catch {
    return '';
  }
}

export function AssignmentBlockEditor({
  courseId = '',
  blockId = '',
  isBlockSavedInDb = false,
  title,
  body,
  assignmentConfig,
  onUpdate,
  onSaveChapterFirst,
}: AssignmentBlockEditorProps) {
  const { pushToast } = useToast();
  const titleInputId = useId();
  const dueAtInputId = useId();
  const maxPointsInputId = useId();
  const editorRef = useRef<HTMLDivElement>(null);
  const isInternalChangeRef = useRef(false);

  const currentConfig: AssignmentConfig = assignmentConfig || {
    dueAt: null,
    maxPoints: 10,
    maxFileSizeBytes: 20 * 1024 * 1024,
  };

  const isGraded = currentConfig.maxPoints !== null && currentConfig.maxPoints !== undefined;

  // CLO linking state
  const { data: closData } = useClos(courseId);
  const clos = useMemo(() => closData ?? [], [closData]);
  const { data: component } = useComponent(courseId, isBlockSavedInDb ? blockId : '');
  const upsertComponentMutation = useUpsertComponent(courseId, blockId);
  const [isCloModalOpen, setIsCloModalOpen] = useState(false);
  const [cloSelection, setCloSelection] = useState<
    Record<string, { linked: boolean; weight: number }>
  >({});

  useEffect(() => {
    const next: Record<string, { linked: boolean; weight: number }> = {};
    for (const clo of clos) {
      const existing = component?.cloWeights?.find((w) => w.cloId === clo.id);
      next[clo.id] = {
        linked: Boolean(existing && existing.weight > 0),
        weight: existing?.weight ?? 0,
      };
    }
    setCloSelection(next);
  }, [clos, component]);

  // Sync HTML body into contentEditable
  useEffect(() => {
    if (editorRef.current && !isInternalChangeRef.current) {
      if (editorRef.current.innerHTML !== (body || '')) {
        editorRef.current.innerHTML = body || '';
      }
    }
    isInternalChangeRef.current = false;
  }, [body]);

  const handleConfigChange = <K extends keyof AssignmentConfig>(
    field: K,
    val: AssignmentConfig[K]
  ) => {
    onUpdate({
      title,
      body,
      assignmentConfig: {
        ...currentConfig,
        maxFileSizeBytes: currentConfig.maxFileSizeBytes || 20 * 1024 * 1024,
        [field]: val,
      },
    });
  };

  const handleBodyInput = () => {
    if (editorRef.current) {
      isInternalChangeRef.current = true;
      onUpdate({
        title,
        body: editorRef.current.innerHTML,
        assignmentConfig: currentConfig,
      });
    }
  };

  const execFormat = (command: string, arg?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    handleBodyInput();
  };

  const handleInsertInlineCode = () => {
    editorRef.current?.focus();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      const text = sel.toString();
      document.execCommand(
        'insertHTML',
        false,
        `<code class="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground">${text}</code>`
      );
    } else {
      document.execCommand(
        'insertHTML',
        false,
        '<pre class="my-2 rounded-lg bg-black/50 p-3 font-mono text-xs text-slate-200 overflow-x-auto"><code># Nhập mã nguồn ví dụ...</code></pre><p></p>'
      );
    }
    handleBodyInput();
  };

  const handleInsertLink = () => {
    const url = window.prompt('Nhập địa chỉ liên kết (URL):', 'https://');
    if (url && url.trim()) {
      execFormat('createLink', url.trim());
    }
  };

  const handleInsertFormula = () => {
    editorRef.current?.focus();
    document.execCommand('insertText', false, '∑ ');
    handleBodyInput();
  };

  const handleSetDuePreset = (daysToAdd: number | null) => {
    if (daysToAdd === null) {
      handleConfigChange('dueAt', null);
      return;
    }
    const base = currentConfig.dueAt ? new Date(currentConfig.dueAt) : new Date();
    const target = Number.isNaN(base.getTime()) ? new Date() : base;
    target.setDate(target.getDate() + daysToAdd);
    target.setHours(23, 59, 0, 0);
    handleConfigChange('dueAt', target.toISOString());
  };

  const handleToggleGraded = () => {
    handleConfigChange('maxPoints', isGraded ? null : 10);
  };

  const linkedClos = (component?.cloWeights || [])
    .filter((w) => w.weight > 0)
    .map((w) => {
      const clo = clos.find((c) => c.id === w.cloId);
      return {
        cloId: w.cloId,
        code: clo?.code || 'CLO',
        description: clo?.description || '',
        weight: w.weight,
      };
    });

  const handleSaveCloLinks = async (
    nextSelection: Record<string, { linked: boolean; weight: number }>
  ) => {
    if (!courseId || !blockId) return;
    if (!isBlockSavedInDb && onSaveChapterFirst) {
      const ok = await onSaveChapterFirst();
      if (!ok) return;
    }

    const cloWeights = Object.entries(nextSelection)
      .filter(([, val]) => val.linked && val.weight > 0)
      .map(([cloId, val]) => ({ cloId, weight: val.weight }));

    try {
      await upsertComponentMutation.mutateAsync({
        courseWeight: component?.courseWeight ?? 0,
        cloWeights,
      });
      setIsCloModalOpen(false);
      pushToast({
        title: 'Đã cập nhật liên kết CLO cho bài tập',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Không thể lưu liên kết CLO',
        description:
          err instanceof Error
            ? err.message
            : 'Vui lòng lưu nháp chương trước khi liên kết chuẩn đầu ra.',
        tone: 'error',
      });
    }
  };

  const handleRemoveLinkedClo = async (cloId: string) => {
    const next = {
      ...cloSelection,
      [cloId]: { linked: false, weight: 0 },
    };
    setCloSelection(next);
    await handleSaveCloLinks(next);
  };

  const modalTotalWeight = Object.values(cloSelection).reduce(
    (s, v) => s + (v.linked ? v.weight : 0),
    0
  );

  return (
    <div className="space-y-4 rounded-xl border border-border/90 border-l-2 border-l-[#ff7a1a] bg-card p-4 sm:p-5">
      {/* Compact Assignment Title */}
      <div className="space-y-1">
        <label
          htmlFor={titleInputId}
          className="text-xs font-medium text-muted-foreground block"
        >
          Tiêu đề bài tập
        </label>
        <Input
          id={titleInputId}
          value={title || ''}
          onChange={(e) =>
            onUpdate({
              title: e.target.value,
              body,
              assignmentConfig: currentConfig,
            })
          }
          placeholder="Ví dụ: Bài tập lập trình Closure trong Python..."
          className="h-9 text-sm font-semibold bg-background/60"
        />
      </div>

      {/* Mô tả (Rich Text Editor with formatting toolbar) */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-muted-foreground block">Mô tả</label>
        <div className="rounded-xl border border-border bg-background/60 overflow-hidden focus-within:ring-1 focus-within:ring-[#ff7a1a]/50">
          {/* Toolbar */}
          <div className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/25 px-2.5 py-1.5">
            <button
              type="button"
              onClick={() => execFormat('bold')}
              title="In đậm"
              aria-label="In đậm"
              className="p-1.5 rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors font-bold text-xs"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => execFormat('italic')}
              title="In nghiêng"
              aria-label="In nghiêng"
              className="p-1.5 rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => execFormat('underline')}
              title="Gạch chân"
              aria-label="Gạch chân"
              className="p-1.5 rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <Underline className="h-3.5 w-3.5" />
            </button>

            <div className="h-4 w-px bg-border mx-1" />

            <button
              type="button"
              onClick={handleInsertInlineCode}
              title="Chèn mã (Code)"
              aria-label="Chèn mã"
              className="p-1.5 rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <Code className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => execFormat('insertUnorderedList')}
              title="Danh sách dấu chấm"
              aria-label="Danh sách dấu chấm"
              className="p-1.5 rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => execFormat('insertOrderedList')}
              title="Danh sách đánh số"
              aria-label="Danh sách đánh số"
              className="p-1.5 rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleInsertLink}
              title="Chèn liên kết"
              aria-label="Chèn liên kết"
              className="p-1.5 rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <Link2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleInsertFormula}
              title="Chèn ký hiệu công thức"
              aria-label="Chèn ký hiệu công thức"
              className="p-1.5 rounded text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            >
              <Sigma className="h-3.5 w-3.5" />
            </button>
          </div>

          <div
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-label="Mô tả bài tập"
            data-placeholder="Mô tả chi tiết yêu cầu đề bài, ví dụ đầu ra mong muốn và định dạng tệp cần nộp..."
            onInput={handleBodyInput}
            className="min-h-[140px] p-3.5 text-xs sm:text-sm leading-relaxed text-foreground outline-none empty:before:content-[attr(data-placeholder)] empty:before:text-muted-foreground/50 [&_code]:rounded [&_code]:bg-muted [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_pre]:my-2 [&_pre]:rounded-lg [&_pre]:bg-black/50 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5"
          />
        </div>
      </div>

      {/* Due date & Grading toggle (2 columns) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Left: Hạn chót nộp bài */}
        <div className="rounded-xl border border-border bg-background/40 p-4 space-y-3">
          <label
            htmlFor={dueAtInputId}
            className="text-xs font-semibold text-foreground flex items-center gap-1.5"
          >
            <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
            Hạn chót nộp bài
          </label>

          <Input
            id={dueAtInputId}
            type="datetime-local"
            value={formatDateTimeLocal(currentConfig.dueAt)}
            onChange={(e) =>
              handleConfigChange(
                'dueAt',
                e.target.value ? new Date(e.target.value).toISOString() : null
              )
            }
            className="text-xs sm:text-sm font-medium bg-card"
          />

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSetDuePreset(3)}
              className="rounded-md border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              + 3 ngày
            </button>
            <button
              type="button"
              onClick={() => handleSetDuePreset(7)}
              className="rounded-md border border-border bg-muted/40 px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
            >
              + 1 tuần
            </button>
            <button
              type="button"
              onClick={() => handleSetDuePreset(null)}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                !currentConfig.dueAt
                  ? 'border-[#ff7a1a]/50 bg-[#ff7a1a]/15 text-[#ff7a1a]'
                  : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground hover:bg-muted'
              }`}
            >
              Không thời hạn
            </button>
          </div>
        </div>

        {/* Right: Có tính điểm bài học */}
        <div className="rounded-xl border border-border bg-background/40 p-4 flex flex-col justify-between gap-3">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-xs font-semibold text-foreground block">
                Có tính điểm bài học
              </span>
              <span className="text-[11px] text-muted-foreground">
                Cộng trực tiếp vào điểm tổng kết học phần
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isGraded}
              aria-label="Có tính điểm bài học"
              onClick={handleToggleGraded}
              className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${
                isGraded ? 'bg-[#ff7a1a]' : 'bg-muted-foreground/30'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform ${
                  isGraded ? 'translate-x-5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {isGraded ? (
            <div className="flex items-center justify-between gap-3 pt-1 border-t border-border/50">
              <label
                htmlFor={maxPointsInputId}
                className="text-xs text-muted-foreground"
              >
                Thang điểm tối đa:
              </label>
              <div className="flex items-center gap-2">
                <Input
                  id={maxPointsInputId}
                  type="number"
                  min={1}
                  max={100}
                  step={0.5}
                  value={currentConfig.maxPoints ?? 10}
                  onChange={(e) =>
                    handleConfigChange('maxPoints', Number(e.target.value) || 10)
                  }
                  className="h-8 w-20 text-center text-sm font-bold bg-card"
                />
                <span className="text-xs text-muted-foreground">điểm</span>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground italic pt-1 border-t border-border/50">
              Bài tập thực hành không tính điểm (chỉ đánh dấu hoàn thành).
            </p>
          )}
        </div>
      </div>

      {/* Bottom: Liên kết Chuẩn đầu ra (CLO) */}
      <div className="pt-2 border-t border-border/60 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Target className="h-4 w-4 text-[#ff7a1a]" />
            <span className="text-xs font-semibold text-foreground">
              Liên kết Chuẩn đầu ra (CLO)
            </span>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
              {linkedClos.length} liên kết
            </span>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsCloModalOpen(true)}
            className="h-8 px-3 text-xs gap-1.5"
          >
            <Plus className="h-3.5 w-3.5" />
            Liên kết CLO
          </Button>
        </div>

        {linkedClos.length > 0 ? (
          <div className="flex flex-col gap-1.5">
            {linkedClos.map((item) => (
              <div
                key={item.cloId}
                className="inline-flex items-center justify-between gap-3 self-start rounded-lg border border-border bg-background/60 px-3 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-bold text-[#ff7a1a] shrink-0">{item.code}</span>
                  <span className="text-muted-foreground">·</span>
                  <span className="text-foreground truncate max-w-[260px]">
                    {item.description}
                  </span>
                  <span className="rounded bg-[#ff7a1a]/15 px-1.5 py-0.5 text-[11px] font-bold text-[#ff7a1a] shrink-0">
                    {item.weight}%
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveLinkedClo(item.cloId)}
                  aria-label={`Gỡ liên kết ${item.code}`}
                  className="text-muted-foreground hover:text-destructive p-0.5 rounded"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground">
            Chưa liên kết chuẩn đầu ra nào cho bài tập này.
          </p>
        )}
      </div>

      {/* CLO Picker Modal */}
      <Dialog open={isCloModalOpen} onOpenChange={(open) => !open && setIsCloModalOpen(false)}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Liên kết Chuẩn đầu ra (CLO) cho bài tập</DialogTitle>
            <DialogDescription>
              Chọn các CLO được đánh giá bởi bài tập này và phân bổ phần trăm trọng số đóng góp.
            </DialogDescription>
          </DialogHeader>

          <div className="max-h-72 overflow-y-auto space-y-2 py-2">
            {clos.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-6">
                Khóa học chưa có Chuẩn đầu ra (CLO) nào. Hãy tạo CLO ở mục Chuẩn đầu ra của khóa học.
              </p>
            ) : (
              clos.map((clo) => {
                const state = cloSelection[clo.id] || { linked: false, weight: 0 };
                return (
                  <div
                    key={clo.id}
                    className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-xs ${
                      state.linked
                        ? 'border-[#ff7a1a]/60 bg-[#ff7a1a]/10'
                        : 'border-border bg-background/60'
                    }`}
                  >
                    <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={state.linked}
                        onChange={() =>
                          setCloSelection((prev) => {
                            const cur = prev[clo.id] || { linked: false, weight: 0 };
                            const nextLinked = !cur.linked;
                            return {
                              ...prev,
                              [clo.id]: {
                                linked: nextLinked,
                                weight: nextLinked ? (cur.weight > 0 ? cur.weight : 50) : 0,
                              },
                            };
                          })
                        }
                        className="h-4 w-4 mt-0.5 rounded accent-[#ff7a1a]"
                      />
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-[#ff7a1a]">{clo.code}</span>
                          <BloomBadge levelCode={clo.bloomLevelCode} />
                        </div>
                        <p className="text-foreground truncate">{clo.description}</p>
                      </div>
                    </label>

                    {state.linked && (
                      <div className="flex items-center gap-1 shrink-0">
                        <Input
                          type="number"
                          min={1}
                          max={100}
                          value={state.weight}
                          onChange={(e) =>
                            setCloSelection((prev) => ({
                              ...prev,
                              [clo.id]: {
                                linked: true,
                                weight: Math.max(1, Math.min(100, Number(e.target.value) || 1)),
                              },
                            }))
                          }
                          className="h-8 w-16 text-center text-xs font-bold"
                        />
                        <span className="text-muted-foreground">%</span>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <DialogFooter className="items-center sm:justify-between">
            <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
              Tổng trọng số: <strong className="text-foreground">{modalTotalWeight}%</strong>
            </span>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsCloModalOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={upsertComponentMutation.isPending || clos.length === 0}
                onClick={() => handleSaveCloLinks(cloSelection)}
                className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#3b1700] font-bold"
              >
                {upsertComponentMutation.isPending ? 'Đang lưu...' : 'Lưu liên kết'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
