import { useState } from 'react';
import {
  AlertCircle,
  ChevronDown,
  Clock,
  Filter,
  Lock,
  Plus,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  EmptyState,
  ErrorState,
  Input,
  Pagination,
  Skeleton,
  useToast,
} from '@/shared/ui';
import {
  useAdminSanctions,
  useApplySanction,
  useLiftSanction,
} from '../api/moderationApi';
import type {
  SanctionDto,
  SanctionTargetType,
  SanctionType,
} from '../types';

export function AdminSanctionsPage() {
  const { pushToast } = useToast();
  const [page, setPage] = useState(1);
  const pageSize = 15;
  const [activeOnly, setActiveOnly] = useState(true);
  const [targetType, setTargetType] = useState<string>('ALL');

  const { data, isLoading, isError, refetch } = useAdminSanctions({
    activeOnly,
    targetType: targetType === 'ALL' ? undefined : targetType,
    page,
    pageSize,
  });

  const sanctions = data?.items ?? [];
  const totalPages = data?.totalPages ?? data?.meta?.totalPages ?? 1;

  // Modals state
  const [isDirectModalOpen, setIsDirectModalOpen] = useState(false);
  const [sanctionToLift, setSanctionToLift] = useState<SanctionDto | null>(null);
  const [liftReason, setLiftReason] = useState('');
  const [liftError, setLiftError] = useState<string | null>(null);

  const { mutateAsync: applySanction, isPending: isApplying } = useApplySanction();
  const { mutateAsync: liftSanction, isPending: isLifting } = useLiftSanction(
    sanctionToLift?.id || ''
  );

  // Direct Sanction Form State
  const [directType, setDirectType] = useState<SanctionType>('COURSE_HIDE');
  const [directTargetType, setDirectTargetType] = useState<SanctionTargetType>('COURSE');
  const [directTargetId, setDirectTargetId] = useState('');
  const [directReason, setDirectReason] = useState('');
  const [directDays, setDirectDays] = useState(7);
  const [directError, setDirectError] = useState<string | null>(null);

  const handleOpenDirectModal = () => {
    setDirectType('COURSE_HIDE');
    setDirectTargetType('COURSE');
    setDirectTargetId('');
    setDirectReason('');
    setDirectDays(7);
    setDirectError(null);
    setIsDirectModalOpen(true);
  };

  const handleDirectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDirectError(null);

    if (!directTargetId.trim()) {
      setDirectError('Vui lòng nhập ID đối tượng cần áp dụng chế tài.');
      return;
    }
    if (!directReason.trim()) {
      setDirectError('Vui lòng nhập lý do áp dụng chế tài.');
      return;
    }

    try {
      await applySanction({
        type: directType,
        targetType: directTargetType,
        targetId: directTargetId.trim(),
        reason: directReason.trim(),
        durationDays:
          directType === 'COURSE_HIDE' || directType === 'ACCOUNT_LOCK_TEMPORARY'
            ? directDays
            : undefined,
      });

      setIsDirectModalOpen(false);
      pushToast({
        title: 'Áp dụng chế tài thành công',
        description: 'Chế tài kỷ luật đã được áp dụng ngay lập tức cho đối tượng.',
        tone: 'success',
      });
      refetch();
    } catch (err: any) {
      setDirectError(err?.message || 'Không thể áp dụng chế tài. Vui lòng kiểm tra lại ID đối tượng.');
    }
  };

  const handleLiftSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sanctionToLift) return;
    setLiftError(null);

    if (!liftReason.trim()) {
      setLiftError('Vui lòng cung cấp lý do gỡ bỏ chế tài kiểm toán.');
      return;
    }

    try {
      await liftSanction({ reason: liftReason.trim() });
      setSanctionToLift(null);
      setLiftReason('');
      pushToast({
        title: 'Đã gỡ bỏ chế tài kỷ luật',
        description: 'Trạng thái đối tượng đã được phục hồi theo yêu cầu.',
        tone: 'success',
      });
      refetch();
    } catch (err: any) {
      setLiftError(err?.message || 'Không thể gỡ chế tài.');
    }
  };

  return (
    <div
      className="space-y-6 max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 [color-scheme:dark]"
      data-testid="admin-sanctions-page"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="w-1 h-5 bg-[#f97316] rounded-full shrink-0" aria-hidden="true" />
            <h1 className="text-base sm:text-lg font-bold uppercase tracking-wider text-white flex items-center gap-2">
              Quản lý chế tài kỷ luật & xử phạt
            </h1>
          </div>
          <p className="text-xs sm:text-sm text-zinc-400 pl-3.5">
            Theo dõi danh sách các lệnh khóa tài khoản, ẩn khóa học và gỡ bỏ chế tài theo quy trình kiểm toán.
          </p>
        </div>

        <Button
          onClick={handleOpenDirectModal}
          className="shrink-0 gap-1.5 text-xs font-semibold bg-[#ea580c] hover:bg-[#c2410c] text-white border-0 shadow-sm"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Áp dụng chế tài trực tiếp
        </Button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#252530] bg-[#18181f] p-4 sm:p-5 shadow-xl">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 mr-1">
            Hiển thị:
          </span>
          <div className="flex items-center rounded-xl border border-[#2c2d38] bg-[#111116] p-1 gap-1">
            <button
              type="button"
              onClick={() => {
                setActiveOnly(true);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeOnly
                  ? 'bg-[#ea580c] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Đang hiệu lực (Active)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveOnly(false);
                setPage(1);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                !activeOnly
                  ? 'bg-[#ea580c] text-white shadow-sm'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              Toàn bộ lịch sử
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <Filter className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
          <span className="font-medium text-zinc-400">Đối tượng:</span>
          <div className="relative">
            <select
              aria-label="Lọc theo đối tượng"
              value={targetType}
              onChange={(e) => {
                setTargetType(e.target.value);
                setPage(1);
              }}
              className="appearance-none rounded-lg border border-[#2c2d38] bg-[#111116] pl-3 pr-8 py-1.5 text-xs text-zinc-100 hover:border-zinc-500 focus:outline-none focus:border-[#f97316] cursor-pointer"
            >
              <option value="ALL">Tất cả đối tượng</option>
              <option value="COURSE">Khóa học</option>
              <option value="ACCOUNT">Tài khoản người dùng</option>
              <option value="COMMENT">Bình luận</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
              aria-hidden="true"
            />
          </div>
        </div>
      </div>

      {/* Main Table */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-12 w-full rounded-xl bg-[#18181f]" />
          <Skeleton className="h-64 w-full rounded-2xl bg-[#18181f]" />
        </div>
      ) : isError ? (
        <ErrorState
          onRetry={() => refetch()}
          className="rounded-2xl border-rose-500/30 bg-[#18181f] text-zinc-100 [&_h3]:text-white [&_p]:text-zinc-400 [&_button]:border-[#2c2d38] [&_button]:bg-[#141419] [&_button]:text-zinc-200 [&_button:hover]:bg-[#20202a]"
        />
      ) : sanctions.length === 0 ? (
        <EmptyState
          title="Không có chế tài nào"
          description="Hiện không có bản ghi chế tài xử phạt nào phù hợp với bộ lọc."
          className="rounded-2xl border-[#252530] bg-[#18181f] text-zinc-100 [&>div:first-child]:bg-[#23232e] [&>div:first-child]:text-zinc-400 [&_h3]:text-white [&_p]:text-zinc-400"
        />
      ) : (
        <div className="rounded-2xl border border-[#252530] bg-[#18181f] overflow-hidden shadow-xl">
          <div
            tabIndex={0}
            role="region"
            aria-label="Danh sách chế tài kỷ luật"
            className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-[#f97316]"
          >
            <table className="w-full text-left text-xs border-collapse">
              <thead className="sticky top-0 z-10 border-b border-[#252530] bg-[#141419] text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                <tr>
                  <th className="py-4 px-4">MÃ CHẾ TÀI</th>
                  <th className="py-4 px-4">LOẠI CHẾ TÀI</th>
                  <th className="py-4 px-4">ĐỐI TƯỢNG KỶ LUẬT</th>
                  <th className="py-4 px-4">LÝ DO</th>
                  <th className="py-4 px-4">NGÀY ÁP DỤNG</th>
                  <th className="py-4 px-4">HẠN HIỆU LỰC</th>
                  <th className="py-4 px-4">TRẠNG THÁI</th>
                  <th className="py-4 px-4 text-right">THAO TÁC</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#20202a]">
                {sanctions.map((sanc) => {
                  const sanctionType = sanc.type ?? sanc.sanctionType ?? 'COMMENT_DELETE';
                  const status =
                    sanc.status ??
                    (sanc.liftedAt
                      ? 'LIFTED'
                      : sanc.expiresAt && Date.parse(sanc.expiresAt) <= Date.now()
                        ? 'EXPIRED'
                        : sanc.isActive === false
                          ? 'LIFTED'
                          : 'ACTIVE');
                  const targetTypeLabel =
                    sanc.targetType === 'USER' || sanc.targetType === 'ACCOUNT'
                      ? 'USER'
                      : sanc.targetType || '—';

                  return (
                  <tr key={sanc.id} className="hover:bg-[#1f1f28]/60 transition-colors">
                    <td className="py-3.5 px-4 font-mono font-bold text-zinc-100">
                      #{(sanc.id ?? '').substring(0, 8)}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          sanctionType === 'COURSE_HIDE'
                            ? 'bg-amber-500/20 text-amber-400'
                            : sanctionType === 'COMMENT_DELETE'
                            ? 'bg-purple-500/20 text-purple-400'
                            : sanctionType.includes('ACCOUNT_LOCK')
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        <Lock className="h-3 w-3" aria-hidden="true" />
                        {sanctionType}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-zinc-200 whitespace-nowrap">
                      <span className="font-semibold text-zinc-400">[{targetTypeLabel}]</span>{' '}
                      <span className="truncate max-w-[140px] inline-block align-bottom">{sanc.targetId}</span>
                    </td>
                    <td className="py-3.5 px-4 text-zinc-200 max-w-xs truncate" title={sanc.reason}>
                      {sanc.reason || '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-zinc-400 whitespace-nowrap">
                      {sanc.appliedAt ? new Date(sanc.appliedAt).toLocaleDateString('vi-VN') : '—'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-zinc-400 whitespace-nowrap">
                      {sanc.expiresAt ? (
                        <span className="flex items-center gap-1 text-amber-400">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          {new Date(sanc.expiresAt).toLocaleDateString('vi-VN')}
                        </span>
                      ) : (
                        'Vĩnh viễn'
                      )}
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          status === 'ACTIVE'
                            ? 'bg-rose-500/20 text-rose-400'
                            : status === 'LIFTED'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {status === 'ACTIVE'
                          ? 'Đang hiệu lực'
                          : status === 'LIFTED'
                          ? 'Đã gỡ'
                          : 'Hết hạn'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      {status === 'ACTIVE' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs border-[#2c2d38] bg-[#13131a] text-emerald-400 hover:bg-[#1a2e25] hover:text-emerald-300 hover:border-emerald-500/60"
                          onClick={() => {
                            setSanctionToLift(sanc);
                            setLiftReason('');
                            setLiftError(null);
                          }}
                        >
                          <Unlock className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
                          Gỡ chế tài
                        </Button>
                      ) : (
                        <span className="text-[11px] text-zinc-500 italic">
                          {sanc.liftKind ? `(${sanc.liftKind})` : '–'}
                        </span>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 ? (
        <Pagination
          page={page}
          pageSize={pageSize}
          totalItems={data?.totalCount ?? data?.meta?.total ?? sanctions.length}
          onPageChange={(p) => setPage(p)}
          className="border-[#252530] text-zinc-300 [&_span]:text-zinc-400 [&_button]:border-[#2c2d38] [&_button]:bg-[#141419] [&_button]:text-zinc-200 [&_button:hover]:bg-[#20202a]"
        />
      ) : null}

      {/* Direct Sanction Modal */}
      <Dialog open={isDirectModalOpen} onOpenChange={setIsDirectModalOpen}>
        <DialogContent className="max-w-lg [color-scheme:dark] border-[#2b2b38] bg-[#181820] text-zinc-100 [&>button]:text-zinc-400 [&>button:hover]:bg-[#252532] [&>button:hover]:text-white">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-rose-400">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              Áp dụng chế tài trực tiếp
            </DialogTitle>
            <DialogDescription className="text-zinc-400">
              Áp dụng chế tài kỷ luật thủ công mà không cần thông qua báo cáo vi phạm. Thao tác này sẽ ghi nhật ký kiểm toán.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleDirectSubmit} className="space-y-4 pt-2">
            {directError ? (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/15 p-3 text-sm text-rose-300">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{directError}</span>
              </div>
            ) : null}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <label className="font-semibold uppercase tracking-wider text-zinc-400">
                  Loại chế tài
                </label>
                <select
                  value={directType}
                  onChange={(e) => {
                    const t = e.target.value as SanctionType;
                    setDirectType(t);
                    if (t === 'COURSE_HIDE' || t === 'COURSE_PERMANENT_DELETE') {
                      setDirectTargetType('COURSE');
                    } else if (t === 'COMMENT_DELETE') {
                      setDirectTargetType('COMMENT');
                    } else {
                      setDirectTargetType('ACCOUNT');
                    }
                  }}
                  className="w-full rounded-lg border border-[#2c2d38] bg-[#111116] p-2 text-xs text-zinc-100 focus:outline-none focus:border-[#f97316]"
                >
                  <option value="COURSE_HIDE">Ẩn khóa học (COURSE_HIDE)</option>
                  <option value="COMMENT_DELETE">Xóa bình luận (COMMENT_DELETE)</option>
                  <option value="ACCOUNT_LOCK_TEMPORARY">Khóa tài khoản tạm thời</option>
                  <option value="ACCOUNT_LOCK_PERMANENT">Khóa tài khoản vĩnh viễn</option>
                  <option value="COURSE_PERMANENT_DELETE">Xóa vĩnh viễn khóa học</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="font-semibold uppercase tracking-wider text-zinc-400">
                  Loại đối tượng
                </label>
                <select
                  value={directTargetType}
                  onChange={(e) => setDirectTargetType(e.target.value as SanctionTargetType)}
                  className="w-full rounded-lg border border-[#2c2d38] bg-[#111116] p-2 text-xs text-zinc-100 focus:outline-none focus:border-[#f97316]"
                >
                  <option value="COURSE">COURSE (Khóa học)</option>
                  <option value="COMMENT">COMMENT (Bình luận)</option>
                  <option value="ACCOUNT">ACCOUNT (Tài khoản)</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Mã đối tượng (Target ID) <span className="text-rose-400">*</span>
              </label>
              <Input
                type="text"
                value={directTargetId}
                onChange={(e) => setDirectTargetId(e.target.value)}
                placeholder="Nhập ID khóa học, ID bình luận hoặc ID tài khoản..."
                className="border-[#2c2d38] bg-[#111116] text-xs text-zinc-100 placeholder:text-zinc-500 focus-visible:border-[#f97316]"
              />
            </div>

            {(directType === 'COURSE_HIDE' || directType === 'ACCOUNT_LOCK_TEMPORARY') ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Thời hạn áp dụng (ngày)
                </label>
                <Input
                  type="number"
                  min={1}
                  max={365}
                  value={directDays}
                  onChange={(e) => setDirectDays(Number(e.target.value))}
                  className="w-32 border-[#2c2d38] bg-[#111116] text-xs text-zinc-100 focus-visible:border-[#f97316]"
                />
              </div>
            ) : null}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Lý do áp dụng <span className="text-rose-400">*</span>
              </label>
              <textarea
                rows={3}
                value={directReason}
                onChange={(e) => setDirectReason(e.target.value)}
                placeholder="Nhập căn cứ, điều khoản vi phạm hoặc quyết định kỷ luật..."
                className="w-full rounded-lg border border-[#2c2d38] bg-[#111116] p-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f97316]"
              />
            </div>

            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsDirectModalOpen(false)}
                disabled={isApplying}
                className="border-[#2c2d38] bg-[#13131a] text-zinc-300 hover:bg-[#23232e] hover:text-white"
              >
                Hủy
              </Button>
              <Button type="submit" variant="destructive" disabled={isApplying}>
                {isApplying ? 'Đang thực thi...' : 'Áp dụng chế tài'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Lift Sanction Modal */}
      {sanctionToLift ? (
        <Dialog open={Boolean(sanctionToLift)} onOpenChange={() => setSanctionToLift(null)}>
          <DialogContent className="max-w-md [color-scheme:dark] border-[#2b2b38] bg-[#181820] text-zinc-100 [&>button]:text-zinc-400 [&>button:hover]:bg-[#252532] [&>button:hover]:text-white">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-emerald-400">
                <Unlock className="h-5 w-5" aria-hidden="true" />
                Gỡ bỏ chế tài kỷ luật
              </DialogTitle>
              <DialogDescription className="text-zinc-400">
                Bạn chuẩn bị gỡ bỏ chế tài{' '}
                <strong className="text-zinc-200">{sanctionToLift.type ?? sanctionToLift.sanctionType}</strong> áp dụng cho đối tượng{' '}
                <strong className="text-zinc-200">{sanctionToLift.targetId}</strong>.
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleLiftSubmit} className="space-y-4 pt-2">
              {liftError ? (
                <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/15 p-3 text-sm text-rose-300">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{liftError}</span>
                </div>
              ) : null}

              <div className="space-y-1.5">
                <label className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Lý do gỡ chế tài (Kiểm toán bắt buộc) <span className="text-rose-400">*</span>
                </label>
                <textarea
                  rows={3}
                  value={liftReason}
                  onChange={(e) => setLiftReason(e.target.value)}
                  placeholder="Nhập căn cứ giải trình, khiếu nại thành công hoặc quyết định ân xá..."
                  className="w-full rounded-lg border border-[#2c2d38] bg-[#111116] p-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#f97316]"
                />
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setSanctionToLift(null)}
                  disabled={isLifting}
                  className="border-[#2c2d38] bg-[#13131a] text-zinc-300 hover:bg-[#23232e] hover:text-white"
                >
                  Hủy
                </Button>
                <Button type="submit" variant="primary" disabled={isLifting}>
                  {isLifting ? 'Đang gỡ...' : 'Xác nhận gỡ chế tài'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
