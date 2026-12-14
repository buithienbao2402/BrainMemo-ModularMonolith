import { useState, useMemo, useEffect } from 'react';
import { Building2, RotateCcw, Check } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  Button,
} from '@/shared/ui';
import type { QuestionItemDto } from '../../api/contentApi';

interface PickFromBankModalProps {
  isOpen: boolean;
  onClose: () => void;
  bankQuestions: QuestionItemDto[];
  existingQuestionIds: string[];
  onAddQuestions: (questions: QuestionItemDto[]) => void;
}

const QUESTION_TYPE_GROUPS = [
  { id: 'MULTIPLE_CHOICE', label: 'Trắc nghiệm 1 đáp án', types: ['MULTIPLE_CHOICE', 'TRUE_FALSE'] },
  { id: 'MULTIPLE_SELECT', label: 'Nhiều đáp án', types: ['MULTIPLE_SELECT'] },
  { id: 'MATCHING_FILL', label: 'Ghép cặp / Điền khuyết', types: ['MATCHING', 'FILL_BLANK'] },
  { id: 'ESSAY', label: 'Tự luận', types: ['SHORT_ESSAY', 'ESSAY'] },
] as const;

function getEffectiveQuestionType(q: QuestionItemDto): string {
  if (q.questionType === 'MULTIPLE_CHOICE' && q.allowMultiple) {
    return 'MULTIPLE_SELECT';
  }
  return q.questionType;
}

function getDifficultyLabel(code?: number | null): string {
  switch (code) {
    case 1:
      return 'Dễ';
    case 2:
      return 'Trung bình';
    case 3:
      return 'Khó';
    default:
      return 'Mặc định';
  }
}

export function PickFromBankModal({
  isOpen,
  onClose,
  bankQuestions,
  existingQuestionIds,
  onAddQuestions,
}: PickFromBankModalProps) {
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [difficultyFilter, setDifficultyFilter] = useState<number | null>(null);
  const [selectedTypeGroups, setSelectedTypeGroups] = useState<string[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isOpen) {
      setSelectedIds(new Set());
    }
  }, [isOpen]);

  const existingSet = useMemo(() => new Set(existingQuestionIds), [existingQuestionIds]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const q of bankQuestions) {
      for (const t of q.tags || []) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return Array.from(set).sort();
  }, [bankQuestions]);

  const allowedTypesSet = useMemo(() => {
    if (selectedTypeGroups.length === 0) return null;
    const set = new Set<string>();
    for (const grp of QUESTION_TYPE_GROUPS) {
      if (selectedTypeGroups.includes(grp.id)) {
        grp.types.forEach((t) => set.add(t));
      }
    }
    return set;
  }, [selectedTypeGroups]);

  const filteredQuestions = useMemo(() => {
    return bankQuestions.filter((q) => {
      if (selectedTags.length > 0) {
        const qTags = q.tags || [];
        if (!selectedTags.some((t) => qTags.includes(t))) return false;
      }
      if (difficultyFilter !== null && q.difficultyCode !== difficultyFilter) {
        return false;
      }
      if (allowedTypesSet && !allowedTypesSet.has(getEffectiveQuestionType(q))) {
        return false;
      }
      return true;
    });
  }, [bankQuestions, selectedTags, difficultyFilter, allowedTypesSet]);

  const selectableFiltered = useMemo(
    () => filteredQuestions.filter((q) => !existingSet.has(q.id)),
    [filteredQuestions, existingSet]
  );

  const toggleTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const toggleTypeGroup = (groupId: string) => {
    setSelectedTypeGroups((prev) =>
      prev.includes(groupId) ? prev.filter((g) => g !== groupId) : [...prev, groupId]
    );
  };

  const handleResetFilters = () => {
    setSelectedTags([]);
    setDifficultyFilter(null);
    setSelectedTypeGroups([]);
  };

  const toggleSelectQuestion = (id: string) => {
    if (existingSet.has(id)) return;
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const allSelectableSelected =
    selectableFiltered.length > 0 && selectableFiltered.every((q) => selectedIds.has(q.id));

  const handleSelectAll = () => {
    if (allSelectableSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(selectableFiltered.map((q) => q.id)));
    }
  };

  const selectedList = useMemo(
    () => bankQuestions.filter((q) => selectedIds.has(q.id)),
    [bankQuestions, selectedIds]
  );

  const tempPoints = selectedList.reduce((sum, q) => sum + (q.defaultPoints || 1), 0);

  const handleConfirm = () => {
    if (selectedList.length === 0) return;
    onAddQuestions(selectedList);
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl p-0 overflow-hidden gap-0">
        {/* Header */}
        <DialogHeader className="px-6 py-4 border-b border-border flex flex-row items-center gap-3 space-y-0">
          <div className="h-9 w-9 rounded-lg bg-[#ff7a1a]/15 text-[#ff7a1a] flex items-center justify-center shrink-0">
            <Building2 className="h-4 w-4" />
          </div>
          <div className="min-w-0 pr-8">
            <DialogTitle className="text-base font-bold">
              Chọn câu hỏi từ Ngân hàng
            </DialogTitle>
            <DialogDescription className="text-xs">
              Kho tài nguyên câu hỏi khảo sát học thuật BrainMemo
            </DialogDescription>
          </div>
        </DialogHeader>

        {/* Body */}
        <div className="grid grid-cols-1 md:grid-cols-[240px_1fr] max-h-[65vh] overflow-hidden">
          {/* Left Filter Sidebar */}
          <aside className="border-b md:border-b-0 md:border-r border-border bg-muted/20 p-4 space-y-5 overflow-y-auto">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-foreground">Bộ lọc câu hỏi</span>
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#ff7a1a] hover:underline"
              >
                <RotateCcw className="h-3 w-3" />
                Đặt lại
              </button>
            </div>

            {/* Tags */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                Chủ đề & thẻ (Tag)
              </span>
              {allTags.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">Chưa có thẻ phân loại</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {allTags.map((tag) => {
                    const active = selectedTags.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors ${
                          active
                            ? 'bg-[#ff7a1a] text-[#3b1700] font-bold'
                            : 'bg-muted text-muted-foreground hover:text-foreground'
                        }`}
                      >
                        #{tag}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Difficulty */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                Độ khó
              </span>
              <div className="grid grid-cols-4 rounded-lg border border-border bg-background/70 p-0.5 text-[11px]">
                {[
                  { label: 'Dễ', value: 1 },
                  { label: 'TB', value: 2 },
                  { label: 'Tất cả', value: null },
                  { label: 'Khó', value: 3 },
                ].map((opt) => {
                  const active = difficultyFilter === opt.value;
                  return (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setDifficultyFilter(opt.value)}
                      className={`py-1.5 rounded-md font-medium transition-colors ${
                        active
                          ? 'bg-muted text-foreground font-semibold shadow-xs'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Question types */}
            <div className="space-y-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                Loại câu hỏi
              </span>
              <div className="space-y-2">
                {QUESTION_TYPE_GROUPS.map((grp) => {
                  const checked = selectedTypeGroups.includes(grp.id);
                  return (
                    <label
                      key={grp.id}
                      className="flex items-center gap-2 text-xs text-foreground cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleTypeGroup(grp.id)}
                        className="h-3.5 w-3.5 rounded border-border accent-[#ff7a1a]"
                      />
                      <span>{grp.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </aside>

          {/* Right Question List */}
          <div className="flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b border-border bg-card/50">
              <span className="text-xs font-medium text-muted-foreground">
                Hiển thị câu hỏi lọc được ({filteredQuestions.length})
              </span>
              <button
                type="button"
                onClick={handleSelectAll}
                disabled={selectableFiltered.length === 0}
                className="text-xs font-semibold text-[#ff7a1a] hover:underline disabled:opacity-40"
              >
                {allSelectableSelected
                  ? 'Bỏ chọn tất cả'
                  : `Chọn tất cả (${selectableFiltered.length})`}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {filteredQuestions.length === 0 ? (
                <div className="py-12 text-center text-xs text-muted-foreground border border-dashed border-border rounded-xl">
                  Không có câu hỏi nào phù hợp bộ lọc hiện tại.
                </div>
              ) : (
                filteredQuestions.map((q) => {
                  const isAlreadyInQuiz = existingSet.has(q.id);
                  const isSelected = selectedIds.has(q.id);
                  const isReady = q.status === 'READY';

                  return (
                    <div
                      key={q.id}
                      onClick={() => !isAlreadyInQuiz && toggleSelectQuestion(q.id)}
                      className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                        isAlreadyInQuiz
                          ? 'border-border/50 bg-muted/20 opacity-60 cursor-not-allowed'
                          : isSelected
                            ? 'border-[#ff7a1a]/60 bg-[#ff7a1a]/10 cursor-pointer'
                            : 'border-border bg-background/60 hover:bg-muted/30 cursor-pointer'
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        <button
                          type="button"
                          disabled={isAlreadyInQuiz}
                          aria-label={`Chọn câu hỏi ${q.stem}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSelectQuestion(q.id);
                          }}
                          className={`mt-0.5 h-4 w-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                            isAlreadyInQuiz || isSelected
                              ? 'bg-blue-600 border-blue-600 text-white'
                              : 'border-muted-foreground/50 bg-background'
                          }`}
                        >
                          {(isSelected || isAlreadyInQuiz) && <Check className="h-3 w-3" />}
                        </button>

                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                isReady
                                  ? 'bg-emerald-500/15 text-emerald-500'
                                  : 'bg-amber-500/15 text-amber-500'
                              }`}
                            >
                              {isReady ? 'Sẵn sàng' : 'Bản nháp'}
                            </span>
                            <span className="text-muted-foreground">
                              Độ khó: {getDifficultyLabel(q.difficultyCode)}
                            </span>
                            {(q.tags || []).slice(0, 3).map((tag) => (
                              <span key={tag} className="text-sky-400 font-medium">
                                #{tag}
                              </span>
                            ))}
                            {isAlreadyInQuiz && (
                              <span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                                Đã có trong đề
                              </span>
                            )}
                          </div>
                          <p className="text-xs sm:text-sm font-medium text-foreground line-clamp-2">
                            {q.stem}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 rounded-lg border border-border bg-card px-2.5 py-1 text-[11px] font-semibold text-foreground">
                        Điểm: {Number(q.defaultPoints || 1).toFixed(1).replace('.', ',')}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-6 py-3.5 border-t border-border bg-muted/20">
          <p className="text-xs text-muted-foreground">
            Đã chọn <strong className="text-foreground">{selectedIds.size} câu hỏi</strong> · Tổng điểm tạm tính:{' '}
            <strong className="text-[#ff7a1a]">{tempPoints.toFixed(1).replace('.', ',')} đ</strong>
          </p>

          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onClose}>
              Hủy
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={selectedIds.size === 0}
              onClick={handleConfirm}
              className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#3b1700] font-bold"
            >
              Thêm {selectedIds.size} câu vào đề
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
