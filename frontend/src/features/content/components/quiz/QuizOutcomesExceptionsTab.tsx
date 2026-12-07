import { useState, useEffect, useMemo } from 'react';
import {
  GitBranch,
  Users,
  Plus,
  Trash2,
  Clock,
  AlertTriangle,
  CheckCircle2,
  Save,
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
import {
  useClos,
  useCreateClo,
  useComponent,
  useUpsertComponent,
  BloomBadge,
  CloFormModal,
  type CloFormData,
} from '@/features/assessment';
import { useEnrollmentsQuery } from '@/features/course/api/courseApi';
import {
  useQuizExceptionsQuery,
  useUpsertQuizExceptionMutation,
  useDeleteQuizExceptionMutation,
} from '../../api/contentApi';

interface QuizOutcomesExceptionsTabProps {
  courseId: string;
  blockId: string;
  baseMaxAttempts?: number | null;
  isBlockSavedInDb?: boolean;
  onSaveChapterFirst?: () => Promise<boolean>;
}

const REASON_PRESETS = ['Hỗ trợ y tế', 'Sự cố mạng', 'Trùng lịch học', 'Gia hạn đặc biệt'];

function getReasonBadgeClass(reason?: string | null): string {
  const lower = (reason || '').toLowerCase();
  if (lower.includes('y tế')) {
    return 'bg-rose-500/15 text-rose-400 border-rose-500/25';
  }
  if (lower.includes('mạng') || lower.includes('kỹ thuật')) {
    return 'bg-sky-500/15 text-sky-400 border-sky-500/25';
  }
  if (lower.includes('lịch')) {
    return 'bg-zinc-500/20 text-zinc-300 border-zinc-500/30';
  }
  return 'bg-amber-500/15 text-amber-400 border-amber-500/25';
}

export function QuizOutcomesExceptionsTab({
  courseId,
  blockId,
  baseMaxAttempts,
  isBlockSavedInDb = true,
  onSaveChapterFirst,
}: QuizOutcomesExceptionsTabProps) {
  const { pushToast } = useToast();

  // 1. CLO Linking Data
  const { data: closData, isLoading: isClosLoading } = useClos(courseId);
  const clos = useMemo(() => closData ?? [], [closData]);
  const { data: component } = useComponent(courseId, isBlockSavedInDb ? blockId : '');
  const upsertComponentMutation = useUpsertComponent(courseId, blockId);
  const createCloMutation = useCreateClo(courseId);

  const [cloSelection, setCloSelection] = useState<
    Record<string, { linked: boolean; weight: number }>
  >({});
  const [isCloDirty, setIsCloDirty] = useState(false);
  const [isCreateCloOpen, setIsCreateCloOpen] = useState(false);

  // Sync CLO selections from component when loaded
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
    setIsCloDirty(false);
  }, [clos, component]);

  const linkedClos = useMemo(
    () =>
      clos.filter((c) => {
        const sel = cloSelection[c.id];
        return sel?.linked;
      }),
    [clos, cloSelection]
  );

  const totalCloWeight = useMemo(
    () =>
      linkedClos.reduce((sum, c) => sum + (cloSelection[c.id]?.weight || 0), 0),
    [linkedClos, cloSelection]
  );

  const handleToggleClo = (cloId: string) => {
    setCloSelection((prev) => {
      const cur = prev[cloId] || { linked: false, weight: 0 };
      const nextLinked = !cur.linked;
      return {
        ...prev,
        [cloId]: {
          linked: nextLinked,
          weight: nextLinked ? (cur.weight > 0 ? cur.weight : 25) : 0,
        },
      };
    });
    setIsCloDirty(true);
  };

  const handleCloWeightChange = (cloId: string, weightVal: number) => {
    const clamped = Math.max(0, Math.min(100, Number.isFinite(weightVal) ? weightVal : 0));
    setCloSelection((prev) => ({
      ...prev,
      [cloId]: {
        linked: clamped > 0,
        weight: clamped,
      },
    }));
    setIsCloDirty(true);
  };

  const handleSaveCloLinks = async () => {
    if (!isBlockSavedInDb && onSaveChapterFirst) {
      const saved = await onSaveChapterFirst();
      if (!saved) return;
    }

    const cloWeights = linkedClos
      .filter((c) => (cloSelection[c.id]?.weight || 0) > 0)
      .map((c) => ({
        cloId: c.id,
        weight: cloSelection[c.id]?.weight || 0,
      }));

    try {
      await upsertComponentMutation.mutateAsync({
        courseWeight: component?.courseWeight ?? 0,
        cloWeights,
      });
      setIsCloDirty(false);
      pushToast({
        title: 'Đã lưu liên kết chuẩn đầu ra (CLO)',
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

  const handleCreateClo = async (data: CloFormData) => {
    await createCloMutation.mutateAsync({
      code: data.code,
      description: data.description,
      bloomLevelCode: data.bloomLevelCode,
    });
    pushToast({
      title: `Đã tạo chuẩn đầu ra ${data.code}`,
      tone: 'success',
    });
  };

  // 2. Exceptions Data
  const { data: exceptions = [] } = useQuizExceptionsQuery(
    courseId,
    isBlockSavedInDb ? blockId : ''
  );
  const upsertExceptionMutation = useUpsertQuizExceptionMutation(courseId, blockId);
  const deleteExceptionMutation = useDeleteQuizExceptionMutation(courseId, blockId);
  const { data: enrollmentsData } = useEnrollmentsQuery(courseId, {
    status: 'ACTIVE',
    page: 1,
    pageSize: 50,
  });
  const enrolledStudents = enrollmentsData?.items ?? [];

  const [isAddExceptionOpen, setIsAddExceptionOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [manualUserId, setManualUserId] = useState('');
  const [extraMinutes, setExtraMinutes] = useState<string>('30');
  const [extraAttempts, setExtraAttempts] = useState<string>('1');
  const [extendedCloseAt, setExtendedCloseAt] = useState<string>('');
  const [reason, setReason] = useState<string>('Hỗ trợ y tế');

  const handleOpenAddException = () => {
    setSelectedStudentId(enrolledStudents[0]?.user?.id || '');
    setManualUserId('');
    setExtraMinutes('30');
    setExtraAttempts('1');
    setExtendedCloseAt('');
    setReason('Hỗ trợ y tế');
    setIsAddExceptionOpen(true);
  };

  const handleCreateException = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUserId = (selectedStudentId || manualUserId).trim();
    if (!targetUserId) {
      pushToast({
        title: 'Vui lòng chọn hoặc nhập mã học viên',
        tone: 'warning',
      });
      return;
    }

    const mins = extraMinutes ? Number(extraMinutes) : null;
    const atts = extraAttempts ? Number(extraAttempts) : null;
    const closeIso = extendedCloseAt ? new Date(extendedCloseAt).toISOString() : null;

    if (!mins && !atts && !closeIso) {
      pushToast({
        title: 'Cần nhập ít nhất một giá trị ngoại lệ',
        description: 'Vui lòng nhập thời gian thêm, số lượt thêm hoặc hạn nộp gia hạn.',
        tone: 'warning',
      });
      return;
    }

    if (!isBlockSavedInDb && onSaveChapterFirst) {
      const saved = await onSaveChapterFirst();
      if (!saved) return;
    }

    try {
      await upsertExceptionMutation.mutateAsync({
        userId: targetUserId,
        extraMinutes: mins,
        extraAttempts: atts,
        extendedCloseAt: closeIso,
        reason: reason.trim() || null,
      });
      setIsAddExceptionOpen(false);
      pushToast({
        title: 'Đã cấp ngoại lệ cho học viên',
        tone: 'success',
      });
    } catch (err) {
      pushToast({
        title: 'Không thể cấp ngoại lệ',
        description:
          err instanceof Error
            ? err.message
            : 'Vui lòng kiểm tra mã học viên và đảm bảo bài kiểm tra đã được lưu nháp.',
        tone: 'error',
      });
    }
  };

  const handleDeleteException = async (userId: string) => {
    try {
      await deleteExceptionMutation.mutateAsync(userId);
      pushToast({
        title: 'Đã xóa ngoại lệ học viên',
        tone: 'success',
      });
    } catch {
      pushToast({
        title: 'Không thể xóa ngoại lệ',
        tone: 'error',
      });
    }
  };

  const resolveStudentMeta = (ex: {
    userId: string;
    userFullName?: string | null;
    userEmail?: string | null;
  }) => {
    const enrolled = enrolledStudents.find((e) => e.user?.id === ex.userId);
    const enrolledUser = enrolled?.user as
      | { id?: string; displayName?: string; email?: string | null }
      | undefined;
    const fullName =
      ex.userFullName || enrolledUser?.displayName || `Học viên ${ex.userId.slice(0, 8)}`;
    const email = ex.userEmail || enrolledUser?.email || ex.userId;
    const initial = fullName.trim().charAt(0).toUpperCase() || 'H';
    return { fullName, email, initial };
  };

  return (
    <div className="space-y-5">
      {/* Unsaved block prompt */}
      {!isBlockSavedInDb && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-500">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Khối bài kiểm tra này chưa được lưu vào cơ sở dữ liệu. Hãy lưu nháp chương để kích hoạt liên kết CLO và ngoại lệ học viên.
            </span>
          </div>
          {onSaveChapterFirst && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onSaveChapterFirst}
              className="shrink-0 h-8 text-xs border-amber-500/40 text-amber-400 hover:bg-amber-500/10"
            >
              Lưu nháp ngay
            </Button>
          )}
        </div>
      )}

      {/* CARD 1: LIÊN KẾT CHUẨN ĐẦU RA (CLO) */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-lg bg-[#ff7a1a]/15 text-[#ff7a1a] flex items-center justify-center shrink-0 mt-0.5">
              <GitBranch className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-foreground">
                Liên kết chuẩn đầu ra (CLO)
              </h2>
              <p className="text-xs text-muted-foreground mt-0.5">
                Ánh xạ kết quả bài kiểm tra vào hệ thống chuẩn đầu ra năng lực của học viên để tự động phân loại mức độ thuần thục.
              </p>
            </div>
          </div>

          {isCloDirty && (
            <Button
              type="button"
              size="sm"
              variant="primary"
              disabled={upsertComponentMutation.isPending}
              onClick={handleSaveCloLinks}
              className="shrink-0 bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#3b1700] font-bold text-xs h-8 px-3.5 gap-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              {upsertComponentMutation.isPending ? 'Đang lưu...' : 'Lưu liên kết CLO'}
            </Button>
          )}
        </div>

        {/* Warning when 0 CLOs linked */}
        {linkedClos.length === 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-border bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
            <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
            <span>
              Chưa có chuẩn đầu ra nào được liên kết. Kết quả làm bài sẽ không được tính vào bảng xếp loại năng lực của học viên.
            </span>
          </div>
        )}

        {/* CLO Table */}
        <div className="rounded-xl border border-border overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/30 border-b border-border text-[11px] font-semibold text-muted-foreground">
              <tr>
                <th className="py-3 px-4 w-10"></th>
                <th className="py-3 px-3">Mã CLO</th>
                <th className="py-3 px-3">Mô tả chuẩn đầu ra</th>
                <th className="py-3 px-3">Mức độ Bloom</th>
                <th className="py-3 px-4 text-right">Trọng số (%)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/70">
              {isClosLoading ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-muted-foreground">
                    Đang tải danh sách chuẩn đầu ra...
                  </td>
                </tr>
              ) : clos.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-muted-foreground">
                    Khóa học chưa có chuẩn đầu ra (CLO) nào. Nhấn &quot;+ Thêm liên kết CLO&quot; để tạo mới.
                  </td>
                </tr>
              ) : (
                clos.map((clo) => {
                  const sel = cloSelection[clo.id] || { linked: false, weight: 0 };
                  return (
                    <tr
                      key={clo.id}
                      className={`transition-colors ${
                        sel.linked ? 'bg-card' : 'opacity-65 hover:opacity-100'
                      }`}
                    >
                      <td className="py-3 px-4">
                        <input
                          type="checkbox"
                          checked={sel.linked}
                          aria-label={`Liên kết ${clo.code}`}
                          onChange={() => handleToggleClo(clo.id)}
                          className="h-4 w-4 rounded border-border accent-[#ff7a1a] cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-3 font-bold text-[#ff7a1a] whitespace-nowrap">
                        {clo.code}
                      </td>
                      <td className="py-3 px-3 text-foreground min-w-[220px]">
                        {clo.description}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <BloomBadge levelCode={clo.bloomLevelCode} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            value={sel.weight}
                            onChange={(e) =>
                              handleCloWeightChange(clo.id, Number(e.target.value))
                            }
                            aria-label={`Trọng số phần trăm cho ${clo.code}`}
                            className="w-16 h-8 text-center text-xs font-bold bg-background/80"
                          />
                          <span className="text-muted-foreground">%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsCreateCloOpen(true)}
              className="h-9 px-3.5 text-xs gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Thêm liên kết CLO
            </Button>
            {clos.length > 0 && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={upsertComponentMutation.isPending}
                onClick={handleSaveCloLinks}
                className="h-9 px-3.5 text-xs"
              >
                {upsertComponentMutation.isPending ? 'Đang lưu...' : 'Lưu phân bổ CLO'}
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2.5 text-xs">
            <span className="text-muted-foreground">Phân bổ chỉ số:</span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-semibold ${
                linkedClos.length > 0 && totalCloWeight === 100
                  ? 'border-emerald-500/30 bg-emerald-500/15 text-emerald-500'
                  : linkedClos.length > 0
                    ? 'border-amber-500/30 bg-amber-500/15 text-amber-500'
                    : 'border-border bg-muted/40 text-muted-foreground'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Tổng trọng số: {totalCloWeight}%
            </span>
          </div>
        </div>
      </section>

      {/* CARD 2: NGOẠI LỆ CHO HỌC VIÊN */}
      <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#ff7a1a]/15 text-[#ff7a1a] flex items-center justify-center shrink-0">
              <Users className="h-4 w-4" />
            </div>
            <h2 className="text-base font-bold text-foreground">Ngoại lệ cho học viên</h2>
          </div>

          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={handleOpenAddException}
            className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#3b1700] font-bold text-xs h-9 px-4 gap-1.5 shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Thêm ngoại lệ
          </Button>
        </div>

        {exceptions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border py-8 px-4 text-center text-xs text-muted-foreground">
            Chưa có học viên nào được cấp ngoại lệ cho bài kiểm tra này.
          </div>
        ) : (
          <div className="rounded-xl border border-border overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/30 border-b border-border text-[11px] font-semibold text-muted-foreground">
                <tr>
                  <th className="py-3 px-4">Học viên</th>
                  <th className="py-3 px-3">Thêm thời gian</th>
                  <th className="py-3 px-3">Thêm lượt làm</th>
                  <th className="py-3 px-3">Dời hạn đến</th>
                  <th className="py-3 px-3">Lý do</th>
                  <th className="py-3 px-4 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {exceptions.map((ex) => {
                  const meta = resolveStudentMeta(ex);
                  const totalAtts =
                    baseMaxAttempts && ex.extraAttempts
                      ? baseMaxAttempts + ex.extraAttempts
                      : null;
                  return (
                    <tr key={ex.userId} className="hover:bg-muted/15 transition-colors">
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center text-xs font-bold text-foreground shrink-0">
                            {meta.initial}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground truncate">
                              {meta.fullName}
                            </p>
                            <p className="text-[11px] text-muted-foreground truncate">
                              {meta.email}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {ex.extraMinutes ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[#ff7a1a]">
                            <Clock className="h-3.5 w-3.5" />+{ex.extraMinutes} phút
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {ex.extraAttempts ? (
                          <div>
                            <span className="font-semibold text-foreground block">
                              +{ex.extraAttempts} lượt
                            </span>
                            {totalAtts && (
                              <span className="text-[10px] text-muted-foreground">
                                tổng: {totalAtts} lượt
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-foreground">
                        {ex.extendedCloseAt
                          ? new Date(ex.extendedCloseAt).toLocaleString('vi-VN', {
                              day: '2-digit',
                              month: '2-digit',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '—'}
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        {ex.reason ? (
                          <span
                            className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${getReasonBadgeClass(
                              ex.reason
                            )}`}
                          >
                            {ex.reason}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </td>

                      <td className="py-3 px-4 text-right">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDeleteException(ex.userId)}
                          aria-label={`Xóa ngoại lệ của ${meta.fullName}`}
                          className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CREATE NEW CLO MODAL */}
      <CloFormModal
        isOpen={isCreateCloOpen}
        onClose={() => setIsCreateCloOpen(false)}
        onSave={handleCreateClo}
        defaultCode={`CLO${clos.length + 1}`}
      />

      {/* ADD EXCEPTION MODAL */}
      <Dialog open={isAddExceptionOpen} onOpenChange={(open) => !open && setIsAddExceptionOpen(false)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Thêm ngoại lệ cho học viên</DialogTitle>
            <DialogDescription>
              Cấp thêm thời gian, lượt làm bài hoặc gia hạn đóng đề cho học viên có hoàn cảnh đặc biệt.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleCreateException} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">
                Học viên trong khóa học
              </label>
              {enrolledStudents.length > 0 ? (
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-[#ff7a1a]"
                >
                  {enrolledStudents.map((en) => {
                    const userObj = en.user as
                      | { id?: string; displayName?: string; email?: string | null }
                      | undefined;
                    return (
                      <option key={userObj?.id || en.id} value={userObj?.id || ''}>
                        {userObj?.displayName || 'Học viên'} ({userObj?.email || userObj?.id})
                      </option>
                    );
                  })}
                  <option value="">-- Nhập UUID thủ công --</option>
                </select>
              ) : null}

              {(!selectedStudentId || enrolledStudents.length === 0) && (
                <Input
                  value={manualUserId}
                  onChange={(e) => setManualUserId(e.target.value)}
                  placeholder="Nhập UUID của học viên..."
                  className="text-xs font-mono"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground block">
                  Thêm thời gian (phút)
                </label>
                <Input
                  type="number"
                  min={0}
                  max={240}
                  value={extraMinutes}
                  onChange={(e) => setExtraMinutes(e.target.value)}
                  placeholder="Ví dụ: 30"
                  className="text-xs"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-foreground block">
                  Thêm lượt làm
                </label>
                <Input
                  type="number"
                  min={0}
                  max={10}
                  value={extraAttempts}
                  onChange={(e) => setExtraAttempts(e.target.value)}
                  placeholder="Ví dụ: 1"
                  className="text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-foreground block">
                Dời hạn đóng đề đến (Tùy chọn)
              </label>
              <Input
                type="datetime-local"
                value={extendedCloseAt}
                onChange={(e) => setExtendedCloseAt(e.target.value)}
                className="text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground block">Lý do</label>
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {REASON_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setReason(preset)}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                      reason === preset
                        ? 'border-[#ff7a1a] bg-[#ff7a1a]/15 text-[#ff7a1a]'
                        : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <Input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                maxLength={200}
                placeholder="Nhập lý do cấp ngoại lệ..."
                className="text-xs"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setIsAddExceptionOpen(false)}
              >
                Hủy
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={upsertExceptionMutation.isPending}
                className="bg-[#ff7a1a] hover:bg-[#ff7a1a]/90 text-[#3b1700] font-bold"
              >
                {upsertExceptionMutation.isPending ? 'Đang cấp...' : 'Cấp ngoại lệ'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
