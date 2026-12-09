import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckSquare, Square, FileText, HelpCircle, ExternalLink } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  Button,
} from '@/shared/ui';
import type { ComponentDto } from '../api/assessmentApi';

interface LinkAssessmentToCloModalProps {
  isOpen: boolean;
  onClose: () => void;
  courseId: string;
  clo: { id: string; code: string; description: string } | null;
  assessableBlocks: ComponentDto[];
  onSaveLinks: (
    updates: Array<{ block: ComponentDto; linked: boolean; weight: number }>
  ) => Promise<void>;
}

export function LinkAssessmentToCloModal({
  isOpen,
  onClose,
  courseId,
  clo,
  assessableBlocks,
  onSaveLinks,
}: LinkAssessmentToCloModalProps) {
  const [selections, setSelections] = useState<
    Record<string, { linked: boolean; weight: number }>
  >({});
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen || !clo) return;
    const next: Record<string, { linked: boolean; weight: number }> = {};
    for (const block of assessableBlocks) {
      const existingWeight = block.cloWeights?.find((w) => w.cloId === clo.id)?.weight;
      next[block.blockId] = {
        linked: existingWeight !== undefined && existingWeight > 0,
        weight: existingWeight ?? 20,
      };
    }
    setSelections(next);
  }, [isOpen, clo, assessableBlocks]);

  const toggleBlock = (blockId: string) => {
    setSelections((prev) => {
      const current = prev[blockId] ?? { linked: false, weight: 20 };
      return {
        ...prev,
        [blockId]: {
          linked: !current.linked,
          weight: current.weight > 0 ? current.weight : 20,
        },
      };
    });
  };

  const updateWeight = (blockId: string, val: number) => {
    const clamped = Math.max(1, Math.min(100, Number.isFinite(val) ? val : 1));
    setSelections((prev) => ({
      ...prev,
      [blockId]: {
        linked: true,
        weight: clamped,
      },
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clo) return;

    const updates = assessableBlocks.map((block) => {
      const sel = selections[block.blockId] ?? { linked: false, weight: 20 };
      return {
        block,
        linked: sel.linked,
        weight: sel.linked ? Math.max(1, Math.min(100, sel.weight || 20)) : 0,
      };
    });

    try {
      setIsSaving(true);
      await onSaveLinks(updates);
      onClose();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-xl" aria-labelledby="link-clo-modal-title">
        <DialogHeader>
          <DialogTitle id="link-clo-modal-title">
            Liên kết bài đánh giá tới {clo?.code}
          </DialogTitle>
          <DialogDescription>
            {clo?.description ||
              'Chọn các bài kiểm tra (Quiz) hoặc bài tập (Assignment) đóng góp vào chuẩn đầu ra này.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {assessableBlocks.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center space-y-3">
              <p className="text-sm text-muted-foreground">
                Khóa học chưa có bài kiểm tra (Quiz) hoặc bài tập (Assignment) nào được xuất bản.
              </p>
              <Link
                to={`/courses/${courseId}/manage/content`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ff7a1a] hover:underline"
              >
                <span>Đi tới Danh sách chương để tạo bài đánh giá</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : (
            <div className="max-h-[340px] overflow-y-auto space-y-2 pr-1">
              {assessableBlocks.map((block) => {
                const state = selections[block.blockId] ?? { linked: false, weight: 20 };
                const isQuiz = block.sourceKind.toUpperCase() === 'QUIZ';

                return (
                  <div
                    key={block.blockId}
                    className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                      state.linked
                        ? 'border-[#ff7a1a]/60 bg-[#ff7a1a]/5'
                        : 'border-border/80 bg-muted/15 hover:bg-muted/30'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleBlock(block.blockId)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    >
                      {state.linked ? (
                        <CheckSquare className="h-4 w-4 text-[#ff7a1a] shrink-0" />
                      ) : (
                        <Square className="h-4 w-4 text-muted-foreground shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                            {isQuiz ? (
                              <HelpCircle className="h-3 w-3" />
                            ) : (
                              <FileText className="h-3 w-3" />
                            )}
                            {isQuiz ? 'Quiz' : 'Bài tập'}
                          </span>
                          <span className="text-sm font-semibold text-foreground truncate">
                            {block.title}
                          </span>
                        </div>
                        <span className="text-[11px] text-muted-foreground block mt-0.5">
                          Điểm tối đa: {block.maxScore}
                          {block.courseWeight != null ? ` • Trọng số khóa: ${block.courseWeight}%` : ''}
                        </span>
                      </div>
                    </button>

                    {state.linked && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <label
                          htmlFor={`weight-${block.blockId}`}
                          className="text-[11px] font-semibold text-muted-foreground"
                        >
                          Đóng góp:
                        </label>
                        <input
                          id={`weight-${block.blockId}`}
                          type="number"
                          min={1}
                          max={100}
                          value={state.weight}
                          onChange={(e) => updateWeight(block.blockId, Number(e.target.value))}
                          className="w-16 h-8 text-center text-xs font-bold rounded-lg border border-input bg-background focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                        />
                        <span className="text-xs font-semibold text-muted-foreground">%</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <DialogFooter className="pt-2">
            <Button type="button" variant="outline" onClick={onClose} disabled={isSaving}>
              Hủy
            </Button>
            {assessableBlocks.length > 0 && (
              <Button
                type="submit"
                disabled={isSaving}
                className="bg-[#ff7a1a] hover:bg-[#e86f17] text-white font-semibold"
              >
                {isSaving ? 'Đang lưu...' : 'Lưu liên kết'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
