import { useState, useRef } from 'react';
import {
  Sparkles,
  Plus,
  Trash2,
  RotateCw,
  CheckCircle2,
  AlertCircle,
  GripVertical,
  FileUp,
  ChevronLeft,
  ChevronRight,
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
  useToast,
} from '@/shared/ui';

export interface FlashcardItem {
  front?: string;
  back?: string;
}

interface FlashcardBlockEditorProps {
  flashcards: FlashcardItem[];
  aiReviewStatus?: 'NOT_APPLICABLE' | 'PENDING' | 'APPROVED';
  onUpdate: (updates: {
    flashcards: FlashcardItem[];
    aiReviewStatus?: 'NOT_APPLICABLE' | 'PENDING' | 'APPROVED';
  }) => void;
  onOpenAiFlashcard?: () => void;
}

function parseCsvLines(raw: string): FlashcardItem[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const parsed: FlashcardItem[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    // Skip header line if it looks like front,back
    if (i === 0 && /^(front|mat_truoc|mặt trước)[,;\t]/i.test(line)) continue;
    const sep = line.includes('\t') ? '\t' : line.includes(';') ? ';' : ',';
    const parts = line.split(sep);
    const front = (parts[0] || '').replace(/^"|"$/g, '').trim();
    const back = parts.slice(1).join(sep).replace(/^"|"$/g, '').trim();
    if (front || back) {
      parsed.push({ front, back });
    }
  }
  return parsed;
}

export function FlashcardBlockEditor({
  flashcards = [],
  aiReviewStatus = 'NOT_APPLICABLE',
  onUpdate,
  onOpenAiFlashcard,
}: FlashcardBlockEditorProps) {
  const { pushToast } = useToast();
  const [viewMode, setViewMode] = useState<'EDIT' | 'PREVIEW'>('EDIT');
  const [activeRowIndex, setActiveRowIndex] = useState<number | null>(null);
  const [previewIndex, setPreviewIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);

  const [isCsvModalOpen, setIsCsvModalOpen] = useState(false);
  const [csvText, setCsvText] = useState('');
  const draggedIdxRef = useRef<number | null>(null);

  const handleAddCard = () => {
    const updated = [...flashcards, { front: '', back: '' }];
    onUpdate({ flashcards: updated });
    setActiveRowIndex(updated.length - 1);
  };

  const handleRemoveCard = (index: number) => {
    const updated = flashcards.filter((_, i) => i !== index);
    onUpdate({ flashcards: updated });
    if (activeRowIndex === index) setActiveRowIndex(null);
    if (previewIndex >= updated.length && updated.length > 0) {
      setPreviewIndex(updated.length - 1);
    }
  };

  const handleCardChange = (index: number, field: 'front' | 'back', value: string) => {
    const updated = flashcards.map((card, i) =>
      i === index ? { ...card, [field]: value } : card
    );
    onUpdate({ flashcards: updated });
  };

  const handleMoveCard = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= flashcards.length) return;
    const next = [...flashcards];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    onUpdate({ flashcards: next });
    setActiveRowIndex(toIdx);
  };

  const handleApproveAi = () => {
    onUpdate({ flashcards, aiReviewStatus: 'APPROVED' });
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
  };

  const handleImportCsv = () => {
    const imported = parseCsvLines(csvText);
    if (imported.length === 0) {
      pushToast({
        title: 'Không tìm thấy thẻ hợp lệ',
        description: 'Mỗi dòng cần có Mặt trước và Mặt sau cách nhau bằng dấu phẩy (,), chấm phẩy (;) hoặc Tab.',
        tone: 'warning',
      });
      return;
    }
    const existingNonEmpty = flashcards.filter((c) => c.front?.trim() || c.back?.trim());
    onUpdate({ flashcards: [...existingNonEmpty, ...imported] });
    setCsvText('');
    setIsCsvModalOpen(false);
    pushToast({
      title: `Đã nhập ${imported.length} thẻ ghi nhớ`,
      tone: 'success',
    });
  };

  const safePreviewIndex = Math.min(previewIndex, Math.max(0, flashcards.length - 1));
  const currentPreviewCard = flashcards[safePreviewIndex];

  return (
    <div className="space-y-4 rounded-xl border border-border/90 bg-card p-4 sm:p-5">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-border/70 pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              if (onOpenAiFlashcard) {
                onOpenAiFlashcard();
              } else {
                pushToast({
                  title: 'Tính năng Tạo bằng AI khả dụng trong trình soạn thảo chương',
                  tone: 'default',
                });
              }
            }}
            className="h-8 px-3 text-xs font-semibold border-[#ff7a1a]/40 bg-[#ff7a1a]/15 text-[#ff7a1a] hover:bg-[#ff7a1a]/25 gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Tạo bằng AI
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsCsvModalOpen(true)}
            className="h-8 px-3 text-xs font-medium gap-1.5"
          >
            <FileUp className="h-3.5 w-3.5" />
            Nhập CSV
          </Button>

          {/* Edit / Preview Segmented Toggle */}
          <div
            role="tablist"
            aria-label="Chế độ hiển thị Flashcard"
            className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'EDIT'}
              onClick={() => setViewMode('EDIT')}
              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                viewMode === 'EDIT'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Chỉnh sửa
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'PREVIEW'}
              onClick={() => {
                setViewMode('PREVIEW');
                setIsFlipped(false);
              }}
              className={`px-3 py-1 rounded-md font-medium transition-colors ${
                viewMode === 'PREVIEW'
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              Xem trước
            </button>
          </div>
        </div>

        {/* AI Review Status Badge */}
        <div className="flex items-center gap-2">
          {aiReviewStatus === 'PENDING' && (
            <div className="flex items-center gap-2 rounded-lg bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 text-xs font-semibold text-amber-500">
              <AlertCircle className="h-3.5 w-3.5" />
              <span>AI chờ duyệt</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleApproveAi}
                className="h-6 px-2 text-[11px] bg-background text-foreground"
              >
                <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-500" />
                Phê duyệt
              </Button>
            </div>
          )}

          {aiReviewStatus === 'APPROVED' && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/10 border border-emerald-500/30 px-2.5 py-1 text-xs font-semibold text-emerald-500">
              <CheckCircle2 className="h-3.5 w-3.5" />
              Đã duyệt
            </span>
          )}
        </div>
      </div>

      {/* EDIT MODE */}
      {viewMode === 'EDIT' && (
        <div className="space-y-2.5">
          {/* Table Header */}
          {flashcards.length > 0 && (
            <div className="hidden sm:grid sm:grid-cols-[56px_1fr_1fr_36px] gap-3 px-3 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
              <span>STT</span>
              <span>Mặt trước</span>
              <span>Mặt sau</span>
              <span />
            </div>
          )}

          {flashcards.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              Chưa có thẻ ghi nhớ nào. Nhấn &quot;+ Thêm thẻ mới&quot; hoặc &quot;Nhập CSV&quot; để bắt đầu.
            </div>
          ) : (
            <div className="space-y-2">
              {flashcards.map((card, idx) => {
                const isActive = activeRowIndex === idx;
                const indexText = String(idx + 1).padStart(2, '0');

                return (
                  <div
                    key={idx}
                    draggable
                    onDragStart={() => {
                      draggedIdxRef.current = idx;
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (draggedIdxRef.current !== null && draggedIdxRef.current !== idx) {
                        handleMoveCard(draggedIdxRef.current, idx);
                      }
                      draggedIdxRef.current = null;
                    }}
                    onFocus={() => setActiveRowIndex(idx)}
                    className={`grid grid-cols-1 sm:grid-cols-[56px_1fr_1fr_36px] items-center gap-2.5 rounded-xl border p-2.5 transition-colors ${
                      isActive
                        ? 'border-[#ff7a1a]/70 bg-[#ff7a1a]/5'
                        : 'border-border bg-background/50 hover:border-border/90'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground"
                        title="Kéo thả sắp xếp thứ tự thẻ"
                      >
                        <GripVertical className="h-3.5 w-3.5" />
                      </span>
                      <span
                        className={`font-mono text-xs font-bold ${
                          isActive ? 'text-[#ff7a1a]' : 'text-muted-foreground'
                        }`}
                      >
                        {indexText}
                      </span>
                    </div>

                    <Input
                      value={card.front || ''}
                      onChange={(e) => handleCardChange(idx, 'front', e.target.value)}
                      placeholder="Nhập thuật ngữ, khái niệm..."
                      aria-label={`Mặt trước thẻ ${idx + 1}`}
                      className="h-9 text-xs sm:text-sm bg-card/80"
                    />

                    <Input
                      value={card.back || ''}
                      onChange={(e) => handleCardChange(idx, 'back', e.target.value)}
                      placeholder="Nhập định nghĩa, lời giải..."
                      aria-label={`Mặt sau thẻ ${idx + 1}`}
                      className="h-9 text-xs sm:text-sm bg-card/80"
                    />

                    <button
                      type="button"
                      onClick={() => handleRemoveCard(idx)}
                      title="Xóa thẻ"
                      aria-label={`Xóa thẻ ${idx + 1}`}
                      className="h-8 w-8 flex items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive justify-self-end transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add new card full-width dashed button */}
          <button
            type="button"
            onClick={handleAddCard}
            className="w-full flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-border py-2.5 text-xs font-semibold text-[#ff7a1a] hover:bg-[#ff7a1a]/10 hover:border-[#ff7a1a]/50 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm thẻ mới
          </button>
        </div>
      )}

      {/* PREVIEW MODE */}
      {viewMode === 'PREVIEW' && (
        <div className="space-y-4 py-2">
          {flashcards.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              Chưa có thẻ nào để xem trước.
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  Thẻ {safePreviewIndex + 1} / {flashcards.length}
                </span>
                <span>Nhấn vào thẻ để lật mặt</span>
              </div>

              <div
                onClick={() => setIsFlipped((f) => !f)}
                className={`min-h-[160px] rounded-2xl border-2 p-6 flex flex-col items-center justify-center text-center cursor-pointer select-none transition-colors ${
                  isFlipped
                    ? 'border-[#ff7a1a]/60 bg-[#ff7a1a]/10'
                    : 'border-border bg-background/70 hover:border-primary/40'
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#ff7a1a] mb-2">
                  {isFlipped ? 'Mặt sau (Định nghĩa / Đáp án)' : 'Mặt trước (Khái niệm / Câu hỏi)'}
                </span>
                <p className="text-sm sm:text-base font-semibold text-foreground max-w-xl">
                  {isFlipped
                    ? currentPreviewCard?.back || '(Chưa nhập mặt sau)'
                    : currentPreviewCard?.front || '(Chưa nhập mặt trước)'}
                </p>
              </div>

              <div className="flex items-center justify-between">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={flashcards.length <= 1}
                  onClick={() => {
                    setPreviewIndex((i) => (i - 1 + flashcards.length) % flashcards.length);
                    setIsFlipped(false);
                  }}
                  className="text-xs h-8"
                >
                  <ChevronLeft className="h-3.5 w-3.5 mr-1" />
                  Thẻ trước
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsFlipped((f) => !f)}
                  className="text-xs h-8 text-[#ff7a1a]"
                >
                  <RotateCw className="h-3.5 w-3.5 mr-1.5" />
                  Lật thẻ
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={flashcards.length <= 1}
                  onClick={() => {
                    setPreviewIndex((i) => (i + 1) % flashcards.length);
                    setIsFlipped(false);
                  }}
                  className="text-xs h-8"
                >
                  Thẻ sau
                  <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </div>
            </>
          )}
        </div>
      )}

      {/* IMPORT CSV MODAL */}
      <Dialog open={isCsvModalOpen} onOpenChange={(open) => !open && setIsCsvModalOpen(false)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Nhập thẻ ghi nhớ từ CSV</DialogTitle>
            <DialogDescription>
              Tải lên tệp .csv hoặc dán danh sách theo định dạng: Mặt trước, Mặt sau (mỗi thẻ 1 dòng).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div>
              <input
                type="file"
                accept=".csv,.txt"
                onChange={handleCsvFileUpload}
                className="block w-full text-xs text-muted-foreground file:mr-3 file:rounded-lg file:border file:border-border file:bg-muted file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-foreground hover:file:bg-muted/80"
              />
            </div>

            <textarea
              rows={6}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder={"Local Scope,Vùng nhớ được tạo khi hàm được gọi\nLEGB Rule,Thứ tự tìm kiếm định danh trong Python"}
              className="w-full rounded-xl border border-border bg-background p-3 text-xs font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCsvModalOpen(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleImportCsv}
              className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#3b1700] font-bold"
            >
              Nhập thẻ
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
