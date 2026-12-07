import { useState, useMemo, useEffect } from 'react';
import { LayoutGrid, Plus, MinusCircle } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
  Input,
} from '@/shared/ui';
import type { QuestionItemDto, QuizConfig } from '../../api/contentApi';

type RandomRuleItem = NonNullable<QuizConfig['randomRules']>[number];
type RandomRuleQuestionType = NonNullable<RandomRuleItem['filterQuestionType']>;

interface RandomQuestionMatrixModalProps {
  isOpen: boolean;
  onClose: () => void;
  bankQuestions: QuestionItemDto[];
  initialRules: RandomRuleItem[];
  onApplyRules: (rules: RandomRuleItem[]) => void;
}

const QUESTION_TYPE_OPTIONS: Array<{ value: '' | RandomRuleQuestionType; label: string }> = [
  { value: '', label: 'Tất cả loại câu hỏi' },
  { value: 'MULTIPLE_CHOICE', label: 'Trắc nghiệm 1 đáp án' },
  { value: 'TRUE_FALSE', label: 'Đúng / Sai' },
  { value: 'FILL_BLANK', label: 'Điền khuyết' },
  { value: 'MATCHING', label: 'Ghép cặp' },
  { value: 'SHORT_ESSAY', label: 'Tự luận ngắn' },
  { value: 'ESSAY', label: 'Tự luận' },
];

export function RandomQuestionMatrixModal({
  isOpen,
  onClose,
  bankQuestions,
  initialRules,
  onApplyRules,
}: RandomQuestionMatrixModalProps) {
  const [rows, setRows] = useState<RandomRuleItem[]>([]);

  useEffect(() => {
    if (isOpen) {
      if (initialRules.length > 0) {
        setRows(initialRules.map((r, i) => ({ ...r, position: i + 1 })));
      } else {
        setRows([
          {
            position: 1,
            pickCount: 5,
            pointsEach: 1,
            filterTag: null,
            filterDifficultyCode: 1,
            filterQuestionType: undefined,
          },
        ]);
      }
    }
  }, [isOpen, initialRules]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const q of bankQuestions) {
      for (const t of q.tags || []) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return Array.from(set).sort();
  }, [bankQuestions]);

  const countMatchingReady = (rule: RandomRuleItem): number => {
    return bankQuestions.filter((q) => {
      if (q.status !== 'READY') return false;
      if (rule.filterTag && !(q.tags || []).includes(rule.filterTag)) return false;
      if (
        rule.filterDifficultyCode != null &&
        q.difficultyCode !== rule.filterDifficultyCode
      ) {
        return false;
      }
      if (rule.filterQuestionType && q.questionType !== rule.filterQuestionType) {
        return false;
      }
      return true;
    }).length;
  };

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      {
        position: prev.length + 1,
        pickCount: 5,
        pointsEach: 1,
        filterTag: null,
        filterDifficultyCode: undefined,
        filterQuestionType: undefined,
      },
    ]);
  };

  const handleRemoveRow = (index: number) => {
    setRows((prev) =>
      prev.filter((_, i) => i !== index).map((r, i) => ({ ...r, position: i + 1 }))
    );
  };

  const handleUpdateRow = (index: number, patch: Partial<RandomRuleItem>) => {
    setRows((prev) =>
      prev.map((r, i) => (i === index ? { ...r, ...patch } : r))
    );
  };

  const handleSubmit = () => {
    const normalized = rows
      .filter((r) => (r.pickCount || 0) > 0)
      .map((r, i) => ({
        ...r,
        position: i + 1,
        pickCount: Math.max(1, r.pickCount || 1),
        pointsEach: Math.max(0.5, r.pointsEach || 1),
      }));
    onApplyRules(normalized);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl p-0 overflow-hidden gap-0">
        {/* Header */}
        <DialogHeader className="px-6 py-4 border-b border-border flex flex-row items-center gap-3 space-y-0">
          <div className="h-9 w-9 rounded-lg bg-[#ff7a1a]/15 text-[#ff7a1a] flex items-center justify-center shrink-0">
            <LayoutGrid className="h-4 w-4" />
          </div>
          <div className="min-w-0 pr-8">
            <DialogTitle className="text-base font-bold">Lấy câu hỏi ngẫu nhiên</DialogTitle>
            <DialogDescription className="text-xs">
              Thiết lập ma trận để hệ thống bốc ngẫu nhiên câu hỏi từ ngân hàng cho đề thi.
            </DialogDescription>
          </div>
        </DialogHeader>

        {/* Body */}
        <div className="p-6 space-y-3 max-h-[60vh] overflow-y-auto">
          {rows.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
              Chưa có ràng buộc nào. Nhấn &quot;+ Thêm ràng buộc&quot; để thiết lập ma trận bốc đề.
            </div>
          ) : (
            rows.map((rule, idx) => {
              const availableReady = countMatchingReady(rule);
              const isShortage = availableReady < (rule.pickCount || 0);

              return (
                <div
                  key={idx}
                  className="rounded-xl border border-border bg-background/60 p-3.5 space-y-2"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-[1.1fr_0.9fr_1.2fr_auto_auto_auto] gap-2.5 items-end">
                    {/* Chủ đề (Tag) */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Chủ đề (Tag)
                      </label>
                      <select
                        value={rule.filterTag || ''}
                        onChange={(e) =>
                          handleUpdateRow(idx, { filterTag: e.target.value || null })
                        }
                        className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                      >
                        <option value="">Tất cả chủ đề</option>
                        {allTags.map((tag) => (
                          <option key={tag} value={tag}>
                            #{tag}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Độ khó */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Độ khó
                      </label>
                      <select
                        value={rule.filterDifficultyCode ?? ''}
                        onChange={(e) =>
                          handleUpdateRow(idx, {
                            filterDifficultyCode: e.target.value
                              ? Number(e.target.value)
                              : undefined,
                          })
                        }
                        className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                      >
                        <option value="">Tất cả</option>
                        <option value="1">Dễ</option>
                        <option value="2">Trung bình</option>
                        <option value="3">Khó</option>
                      </select>
                    </div>

                    {/* Loại câu hỏi */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Loại câu hỏi
                      </label>
                      <select
                        value={rule.filterQuestionType || ''}
                        onChange={(e) =>
                          handleUpdateRow(idx, {
                            filterQuestionType: (e.target.value || undefined) as
                              | RandomRuleQuestionType
                              | undefined,
                          })
                        }
                        className="h-9 w-full rounded-lg border border-border bg-card px-2.5 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                      >
                        {QUESTION_TYPE_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Số lượng */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Số lượng
                      </label>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min={1}
                          max={100}
                          value={rule.pickCount ?? 5}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              pickCount: Math.max(1, Number(e.target.value) || 1),
                            })
                          }
                          className="h-9 w-16 text-center text-xs bg-card"
                        />
                        <span className="text-xs text-muted-foreground">câu</span>
                      </div>
                    </div>

                    {/* Điểm mỗi câu */}
                    <div className="space-y-1">
                      <label className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                        Điểm/câu
                      </label>
                      <div className="flex items-center gap-1">
                        <Input
                          type="number"
                          min={0.5}
                          max={100}
                          step={0.5}
                          value={rule.pointsEach ?? 1}
                          onChange={(e) =>
                            handleUpdateRow(idx, {
                              pointsEach: Math.max(0.5, Number(e.target.value) || 1),
                            })
                          }
                          className="h-9 w-16 text-center text-xs bg-card"
                        />
                        <span className="text-xs text-muted-foreground">đ</span>
                      </div>
                    </div>

                    {/* Remove button */}
                    <button
                      type="button"
                      onClick={() => handleRemoveRow(idx)}
                      title="Xóa ràng buộc"
                      aria-label={`Xóa ràng buộc ${idx + 1}`}
                      className="h-9 w-9 flex items-center justify-center rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
                    >
                      <MinusCircle className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between text-[11px] pt-0.5">
                    <span
                      className={
                        isShortage
                          ? 'text-amber-500 font-medium'
                          : 'text-emerald-500 font-medium'
                      }
                    >
                      Ngân hàng có {availableReady} câu Sẵn sàng (READY) khớp điều kiện
                      {isShortage ? ' — lưu ý: cần thêm câu hỏi READY trước khi đăng tải' : ''}
                    </span>
                  </div>
                </div>
              );
            })
          )}

          <button
            type="button"
            onClick={handleAddRow}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-border px-3 py-2 text-xs font-medium text-muted-foreground hover:text-foreground hover:border-foreground/40 transition-colors"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm ràng buộc
          </button>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-border bg-muted/20">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Hủy
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleSubmit}
            className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#3b1700] font-bold gap-1.5"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Tạo danh sách câu hỏi
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
