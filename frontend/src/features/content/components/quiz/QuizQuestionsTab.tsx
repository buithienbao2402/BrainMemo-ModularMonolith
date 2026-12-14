import { useState, useRef } from 'react';
import {
  ListOrdered,
  GripVertical,
  SlidersHorizontal,
  Trash2,
  Plus,
  Building2,
  Shuffle,
  CheckCircle2,
  AlertTriangle,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { Button, Input, useToast } from '@/shared/ui';
import {
  useQuestionsQuery,
  useSetQuestionStatusByIdMutation,
  type QuestionItemDto,
  type QuizConfig,
} from '../../api/contentApi';
import { QuestionEditorModal } from '../QuestionEditorModal';
import { PickFromBankModal } from './PickFromBankModal';
import { RandomQuestionMatrixModal } from './RandomQuestionMatrixModal';

interface QuizQuestionsTabProps {
  courseId: string;
  config: QuizConfig;
  onChangeConfig: (updater: (prev: QuizConfig) => QuizConfig) => void;
}

function getQuestionTypeMeta(type?: string): { label: string; badgeClass: string } {
  switch (type) {
    case 'MULTIPLE_CHOICE':
      return {
        label: 'Trắc nghiệm 1 đáp án',
        badgeClass: 'bg-sky-500/15 text-sky-400 border-sky-500/20',
      };
    case 'MULTIPLE_SELECT':
      return {
        label: 'Nhiều đáp án',
        badgeClass: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/20',
      };
    case 'TRUE_FALSE':
      return {
        label: 'Đúng / Sai',
        badgeClass: 'bg-teal-500/15 text-teal-400 border-teal-500/20',
      };
    case 'MATCHING':
      return {
        label: 'Ghép cặp',
        badgeClass: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20',
      };
    case 'FILL_BLANK':
      return {
        label: 'Điền khuyết',
        badgeClass: 'bg-amber-500/15 text-amber-400 border-amber-500/20',
      };
    case 'SHORT_ESSAY':
      return {
        label: 'Tự luận ngắn',
        badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
      };
    case 'ESSAY':
      return {
        label: 'Tự luận',
        badgeClass: 'bg-purple-500/15 text-purple-400 border-purple-500/20',
      };
    default:
      return {
        label: 'Câu hỏi',
        badgeClass: 'bg-muted text-muted-foreground border-border',
      };
  }
}

export function QuizQuestionsTab({
  courseId,
  config,
  onChangeConfig,
}: QuizQuestionsTabProps) {
  const { pushToast } = useToast();
  const { data: bankData } = useQuestionsQuery(courseId, { pageSize: 200 });
  const bankQuestions = bankData?.items ?? [];
  const setStatusMutation = useSetQuestionStatusByIdMutation(courseId);

  const [isActivatingAll, setIsActivatingAll] = useState(false);

  const [isBankModalOpen, setIsBankModalOpen] = useState(false);
  const [isRandomModalOpen, setIsRandomModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<QuestionItemDto | null>(null);
  const draggedIdxRef = useRef<number | null>(null);

  const manualQuestions = config.questions || [];
  const randomRules = config.randomRules || [];

  const totalManualCount = manualQuestions.length;
  const totalManualPoints = manualQuestions.reduce((s, q) => s + (q.points || 0), 0);
  const totalRandomCount = randomRules.reduce((s, r) => s + (r.pickCount || 0), 0);
  const totalRandomPoints = randomRules.reduce(
    (s, r) => s + (r.pickCount || 0) * (r.pointsEach || 0),
    0
  );

  const totalCount = totalManualCount + totalRandomCount;
  const totalPoints = totalManualPoints + totalRandomPoints;

  const handleAddFromBank = (picked: QuestionItemDto[]) => {
    onChangeConfig((prev) => {
      const existing = prev.questions || [];
      const existingIds = new Set(existing.map((q) => q.questionId));
      const added = picked
        .filter((q) => !existingIds.has(q.id))
        .map((q, idx) => ({
          questionId: q.id,
          position: existing.length + idx + 1,
          points: q.defaultPoints ?? 1,
        }));
      return {
        ...prev,
        questions: [...existing, ...added],
      };
    });
  };

  const handleRemoveQuestion = (questionId?: string) => {
    if (!questionId) return;
    onChangeConfig((prev) => ({
      ...prev,
      questions: (prev.questions || [])
        .filter((q) => q.questionId !== questionId)
        .map((q, idx) => ({ ...q, position: idx + 1 })),
    }));
  };

  const handleUpdatePoints = (questionId: string, points: number) => {
    onChangeConfig((prev) => ({
      ...prev,
      questions: (prev.questions || []).map((q) =>
        q.questionId === questionId ? { ...q, points: Math.max(0.5, points) } : q
      ),
    }));
  };

  const handleMoveQuestion = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= manualQuestions.length || fromIdx === toIdx) return;
    onChangeConfig((prev) => {
      const list = [...(prev.questions || [])];
      const [moved] = list.splice(fromIdx, 1);
      if (!moved) return prev;
      list.splice(toIdx, 0, moved);
      return {
        ...prev,
        questions: list.map((q, idx) => ({ ...q, position: idx + 1 })),
      };
    });
  };

  const handleRemoveRandomRule = (index: number) => {
    onChangeConfig((prev) => ({
      ...prev,
      randomRules: (prev.randomRules || [])
        .filter((_, i) => i !== index)
        .map((r, i) => ({ ...r, position: i + 1 })),
    }));
  };

  return (
    <div className="space-y-4">
      {/* TOP SUMMARY & ACTION CARD */}
      <div className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Summary count & weight */}
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#ff7a1a]/15 text-[#ff7a1a] flex items-center justify-center shrink-0">
              <ListOrdered className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                {totalCount} câu hỏi
              </h2>
              <p className="text-xs text-muted-foreground">
                Tổng trọng số:{' '}
                <strong className="text-foreground">
                  {totalPoints.toFixed(1).replace('.', ',')} điểm
                </strong>
              </p>
            </div>
          </div>

          {/* Shuffle toggles */}
          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2.5 text-xs font-medium text-foreground cursor-pointer">
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(config.shuffleQuestions)}
                aria-label="Đảo thứ tự câu hỏi"
                onClick={() =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    shuffleQuestions: !prev.shuffleQuestions,
                  }))
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${
                  config.shuffleQuestions ? 'bg-[#ff7a1a]' : 'bg-muted-foreground/30'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                    config.shuffleQuestions ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
              <span>Đảo thứ tự câu hỏi</span>
            </label>

            <label className="flex items-center gap-2.5 text-xs font-medium text-foreground cursor-pointer">
              <button
                type="button"
                role="switch"
                aria-checked={Boolean(config.shuffleOptions)}
                aria-label="Đảo thứ tự đáp án"
                onClick={() =>
                  onChangeConfig((prev) => ({
                    ...prev,
                    shuffleOptions: !prev.shuffleOptions,
                  }))
                }
                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors ${
                  config.shuffleOptions ? 'bg-[#ff7a1a]' : 'bg-muted-foreground/30'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                    config.shuffleOptions ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
              <span>Đảo thứ tự đáp án</span>
            </label>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsBankModalOpen(true)}
              className="h-9 px-3.5 text-xs font-semibold gap-1.5"
            >
              <Building2 className="h-3.5 w-3.5" />
              + Chọn từ ngân hàng
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsRandomModalOpen(true)}
              className="h-9 px-3.5 text-xs font-semibold gap-1.5 border-[#ff7a1a]/40 bg-[#ff7a1a]/10 text-[#ff7a1a] hover:bg-[#ff7a1a]/20"
            >
              <Shuffle className="h-3.5 w-3.5" />
              + Lấy ngẫu nhiên
            </Button>
          </div>
        </div>

        {/* Academic fairness callout */}
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-3.5 py-2.5 text-xs text-emerald-500">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>
            Mỗi học viên nhận đề, thứ tự được giữ cố định khi tải lại trang nhằm đảm bảo tính công bằng học thuật.
          </span>
        </div>

        {/* Pending DRAFT warning + 1-click READY activation */}
        {(() => {
          const draftItems = manualQuestions
            .map((qItem) => bankQuestions.find((bq) => bq.id === (qItem.questionId || '')))
            .filter((bq): bq is QuestionItemDto => Boolean(bq && bq.status !== 'READY'));

          if (draftItems.length === 0) return null;

          const handleActivateAllDrafts = async () => {
            setIsActivatingAll(true);
            let okCount = 0;
            let failCount = 0;
            let firstErr = '';
            for (const q of draftItems) {
              try {
                await setStatusMutation.mutateAsync({ questionId: q.id, status: 'READY' });
                okCount += 1;
              } catch (err: any) {
                failCount += 1;
                if (!firstErr) {
                  firstErr = err?.detail || err?.message || 'Thiếu thông tin bắt buộc';
                }
              }
            }
            setIsActivatingAll(false);
            if (failCount === 0) {
              pushToast({
                title: `Đã kích hoạt ${okCount} câu hỏi sang trạng thái READY`,
                tone: 'success',
              });
            } else {
              pushToast({
                title: `Đã kích hoạt ${okCount}/${draftItems.length} câu hỏi`,
                description: `${failCount} câu chưa đủ điều kiện READY: ${firstErr}`,
                tone: 'error',
              });
            }
          };

          return (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-600 dark:text-amber-400">
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  Có <strong>{draftItems.length}</strong> câu hỏi đang ở trạng thái Bản nháp (DRAFT) và sẽ chặn đăng tải chương nếu chưa chuyển sang READY.
                </span>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isActivatingAll}
                onClick={handleActivateAllDrafts}
                className="h-8 shrink-0 border-amber-500/40 bg-amber-500/15 text-xs font-semibold text-amber-700 hover:bg-amber-500/25 dark:text-amber-300"
              >
                {isActivatingAll ? 'Đang kích hoạt...' : `Kích hoạt tất cả (${draftItems.length}) sang READY`}
              </Button>
            </div>
          );
        })()}
      </div>

      {/* MANUAL QUESTIONS LIST */}
      {manualQuestions.length > 0 ? (
        <div className="space-y-2.5">
          {manualQuestions.map((qItem, idx) => {
            const qId = qItem.questionId || '';
            const details = bankQuestions.find((bq) => bq.id === qId);
            const effectiveType =
              details?.questionType === 'MULTIPLE_CHOICE' && details?.allowMultiple
                ? 'MULTIPLE_SELECT'
                : details?.questionType;
            const typeMeta = getQuestionTypeMeta(effectiveType);
            const indexLabel = String(idx + 1).padStart(2, '0');

            return (
              <div
                key={qId || idx}
                draggable
                onDragStart={() => {
                  draggedIdxRef.current = idx;
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={() => {
                  if (draggedIdxRef.current !== null && draggedIdxRef.current !== idx) {
                    handleMoveQuestion(draggedIdxRef.current, idx);
                  }
                  draggedIdxRef.current = null;
                }}
                className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3.5 hover:border-border/80 transition-colors"
              >
                <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className="cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground p-0.5"
                      title="Kéo thả để sắp xếp thứ tự"
                    >
                      <GripVertical className="h-4 w-4" />
                    </span>
                    <span className="text-sm font-bold font-mono text-muted-foreground w-6 text-center">
                      {indexLabel}
                    </span>
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${typeMeta.badgeClass}`}
                      >
                        {typeMeta.label}
                      </span>
                      {details && (
                        <span
                          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                            details.status === 'READY'
                              ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/25'
                              : 'bg-amber-500/15 text-amber-500 border-amber-500/25'
                          }`}
                        >
                          {details.status === 'READY' ? 'READY' : 'DRAFT'}
                        </span>
                      )}
                      {(details?.tags || []).map((tag) => (
                        <span
                          key={tag}
                          className="text-[11px] font-medium text-muted-foreground"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-foreground line-clamp-1">
                      {details?.stem || `Câu hỏi ${qId.slice(0, 8)}...`}
                    </p>
                  </div>
                </div>

                {/* Right controls */}
                <div className="flex items-center justify-end gap-2 shrink-0">
                  <div className="hidden sm:flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveQuestion(idx, idx - 1)}
                      aria-label="Di chuyển lên"
                      className="p-1 rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === manualQuestions.length - 1}
                      onClick={() => handleMoveQuestion(idx, idx + 1)}
                      aria-label="Di chuyển xuống"
                      className="p-1 rounded text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 rounded-lg border border-border bg-background/70 px-2.5 py-1">
                    <span className="text-[11px] text-muted-foreground">Điểm:</span>
                    <Input
                      type="number"
                      min={0.5}
                      max={100}
                      step={0.5}
                      value={qItem.points ?? 1}
                      onChange={(e) =>
                        handleUpdatePoints(qId, Number(e.target.value) || 0.5)
                      }
                      className="h-6 w-14 border-0 bg-transparent p-0 text-center text-xs font-bold focus-visible:ring-0"
                    />
                    <span className="text-[11px] text-muted-foreground">đ</span>
                  </div>

                  {details && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setEditingQuestion(details)}
                      className="h-8 px-2.5 text-xs gap-1"
                    >
                      <SlidersHorizontal className="h-3 w-3" />
                      Cấu hình
                    </Button>
                  )}

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemoveQuestion(qId)}
                    aria-label="Xóa câu hỏi khỏi đề"
                    className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        randomRules.length === 0 && (
          <div className="rounded-2xl border border-dashed border-border bg-card/50 p-10 text-center space-y-3">
            <p className="text-sm font-medium text-foreground">
              Bài kiểm tra chưa có câu hỏi nào
            </p>
            <p className="text-xs text-muted-foreground">
              Chọn câu hỏi cố định từ ngân hàng hoặc thiết lập ma trận bốc ngẫu nhiên cho từng học viên.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsBankModalOpen(true)}
                className="text-xs gap-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Chọn từ ngân hàng
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsRandomModalOpen(true)}
                className="text-xs gap-1.5 border-[#ff7a1a]/40 text-[#ff7a1a]"
              >
                <Shuffle className="h-3.5 w-3.5" />
                Lấy ngẫu nhiên
              </Button>
            </div>
          </div>
        )
      )}

      {/* RANDOM RULES SUMMARY LIST */}
      {randomRules.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Ma trận bốc ngẫu nhiên ({randomRules.length} ràng buộc · {totalRandomCount} câu)
            </h3>
            <button
              type="button"
              onClick={() => setIsRandomModalOpen(true)}
              className="text-xs font-semibold text-[#ff7a1a] hover:underline"
            >
              Chỉnh sửa ma trận
            </button>
          </div>
          <div className="space-y-2">
            {randomRules.map((rule, idx) => (
              <div
                key={idx}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/80 bg-background/60 px-3.5 py-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#ff7a1a]/15 text-[#ff7a1a] font-semibold text-[11px]">
                    Ngẫu nhiên #{idx + 1}
                  </span>
                  <span className="font-semibold text-foreground">
                    {rule.pickCount} câu × {Number(rule.pointsEach || 1).toFixed(1).replace('.', ',')} đ
                  </span>
                  {rule.filterTag && (
                    <span className="text-sky-400 font-medium">#{rule.filterTag}</span>
                  )}
                  {rule.filterDifficultyCode != null && (
                    <span className="text-muted-foreground">
                      · Độ khó:{' '}
                      {rule.filterDifficultyCode === 1
                        ? 'Dễ'
                        : rule.filterDifficultyCode === 2
                          ? 'Trung bình'
                          : 'Khó'}
                    </span>
                  )}
                  {rule.filterQuestionType && (
                    <span className="text-muted-foreground">
                      · {getQuestionTypeMeta(rule.filterQuestionType).label}
                    </span>
                  )}
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRemoveRandomRule(idx)}
                  aria-label="Xóa quy tắc ngẫu nhiên"
                  className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-MODAL 1: CHỌN TỪ NGÂN HÀNG */}
      <PickFromBankModal
        isOpen={isBankModalOpen}
        onClose={() => setIsBankModalOpen(false)}
        bankQuestions={bankQuestions}
        existingQuestionIds={manualQuestions.map((q) => q.questionId || '').filter(Boolean)}
        onAddQuestions={handleAddFromBank}
      />

      {/* SUB-MODAL 2: LẤY CÂU HỎI NGẪU NHIÊN */}
      <RandomQuestionMatrixModal
        isOpen={isRandomModalOpen}
        onClose={() => setIsRandomModalOpen(false)}
        bankQuestions={bankQuestions}
        initialRules={randomRules}
        onApplyRules={(rules) =>
          onChangeConfig((prev) => ({
            ...prev,
            randomRules: rules,
          }))
        }
      />

      {/* QUESTION EDITOR MODAL WHEN CLICKING "Cấu hình" */}
      {editingQuestion && (
        <QuestionEditorModal
          courseId={courseId}
          question={editingQuestion}
          isOpen={Boolean(editingQuestion)}
          onClose={() => setEditingQuestion(null)}
        />
      )}
    </div>
  );
}
