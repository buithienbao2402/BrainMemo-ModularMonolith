import * as React from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gavel,
  ShieldAlert,
  User,
} from 'lucide-react';
import {
  useAdminReport,
  useReportTargetContent,
  useResolveReport,
} from '../api/moderationApi';
import { ErrorState, Skeleton, useToast } from '@/shared/ui';
import type { SanctionRequestItem } from '../types';

function formatDateTimeVi(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('vi-VN');
}

export function AdminReportDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const { data: report, isLoading, isError, refetch } = useAdminReport(id);
  const { data: targetContent, isError: isTargetError } = useReportTargetContent(id);
  const { mutateAsync: resolveReport, isPending: isResolving } = useResolveReport(id);

  const [decision, setDecision] = React.useState<'ACCEPTED' | 'REJECTED'>('ACCEPTED');
  const [selectedSanction, setSelectedSanction] = React.useState<number>(2);
  const [hideDays, setHideDays] = React.useState<string>('7');
  const [lockDays, setLockDays] = React.useState<string>('30');
  const [reasonText, setReasonText] = React.useState<string>('');

  React.useEffect(() => {
    if (report?.targetType === 'COMMENT') {
      setSelectedSanction(1);
    } else if (report?.targetType === 'COURSE') {
      setSelectedSanction(2);
    }
    if (report?.resolutionNote) {
      setReasonText(report.resolutionNote);
    }
  }, [report?.targetType, report?.resolutionNote]);

  const isAlreadyResolved = React.useMemo(() => {
    const s = (report?.status || '').toUpperCase();
    return s === 'ACCEPTED' || s === 'REJECTED' || s === 'RESOLVED_ACCEPTED' || s === 'RESOLVED_REJECTED';
  }, [report?.status]);

  const handleSubmitResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!report) return;

    const trimmedReason = reasonText.trim();
    if (!trimmedReason) {
      pushToast({
        title: 'Thiếu lý do xử lý',
        description: 'Vui lòng nhập lý do & căn cứ xử lý trước khi xác nhận.',
        tone: 'error',
      });
      return;
    }

    try {
      const sanctions: SanctionRequestItem[] = [];
      let confirmPermanentDelete = false;

      if (decision === 'ACCEPTED') {
        if (selectedSanction === 1) {
          sanctions.push({
            sanctionType: 'COMMENT_DELETE',
            targetId: report.targetId,
            reason: trimmedReason,
          });
        } else if (selectedSanction === 2) {
          const days = Math.max(1, parseInt(hideDays, 10) || 7);
          sanctions.push({
            sanctionType: 'COURSE_HIDE',
            targetId: report.targetCourseId || report.targetId,
            reason: trimmedReason,
            expiresAt: new Date(Date.now() + days * 86_400_000).toISOString(),
          });
        } else if (selectedSanction === 3) {
          const days = Math.max(1, parseInt(lockDays, 10) || 30);
          sanctions.push({
            sanctionType: 'ACCOUNT_LOCK_TEMPORARY',
            targetId: report.targetOwner?.id || report.targetId,
            reason: trimmedReason,
            expiresAt: new Date(Date.now() + days * 86_400_000).toISOString(),
          });
        } else if (selectedSanction === 4) {
          sanctions.push({
            sanctionType: 'ACCOUNT_LOCK_PERMANENT',
            targetId: report.targetOwner?.id || report.targetId,
            reason: trimmedReason,
          });
        } else if (selectedSanction === 5) {
          confirmPermanentDelete = true;
          sanctions.push({
            sanctionType: 'COURSE_PERMANENT_DELETE',
            targetId: report.targetCourseId || report.targetId,
            reason: trimmedReason,
            confirm: true,
          });
        }
      }

      await resolveReport({
        decision,
        reason: trimmedReason,
        sanctions: sanctions.length > 0 ? sanctions : undefined,
        confirmPermanentDelete,
      });

      pushToast({
        title: 'Thành công',
        description: 'Quyết định xử lý báo cáo đã được lưu.',
        tone: 'success',
      });

      navigate('/admin/reports');
    } catch (err: any) {
      pushToast({
        title: 'Không thể xử lý báo cáo',
        description: err?.detail || err?.message || 'Vui lòng kiểm tra lại đối tượng chế tài hoặc quyền hạn.',
        tone: 'error',
      });
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        <Skeleton className="h-10 w-48 rounded-lg bg-[#1c1c24]" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Skeleton className="lg:col-span-7 h-96 rounded-2xl bg-[#1c1c24]" />
          <Skeleton className="lg:col-span-5 h-96 rounded-2xl bg-[#1c1c24]" />
        </div>
      </div>
    );
  }

  if (isError || !report) {
    return (
      <div className="max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8">
        <ErrorState onRetry={() => refetch()} />
      </div>
    );
  }

  const isAi = report.source === 'AI' || report.source === 'AI_FINDING';
  const courseId = report.targetCourseId || (report.targetType === 'COURSE' ? report.targetId : undefined);
  const evidences = report.evidence ?? report.evidences ?? [];
  const meta = (targetContent?.metadata || {}) as Record<string, unknown>;
  const targetTitle =
    (typeof meta.courseName === 'string' && meta.courseName) ||
    (typeof meta.title === 'string' && meta.title) ||
    report.targetSnapshot ||
    `Đối tượng ${report.targetType}`;
  const lockExpiryPreview = formatDateTimeVi(
    new Date(Date.now() + Math.max(1, parseInt(lockDays, 10) || 30) * 86_400_000).toISOString(),
  );

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8" data-testid="admin-report-detail-page">
      <h1 className="sr-only">Chi tiết & Xử lý báo cáo</h1>
      <span className="sr-only">Nội dung đối tượng tại thời điểm xem xét</span>
      <span className="sr-only">Xác nhận vi phạm</span>
      <span className="sr-only">Bác bỏ báo cáo</span>

      {/* Top Header Navigation Bar */}
      <div className="flex items-center justify-between border-b border-[#23232e] pb-4">
        <Link
          to="/admin/reports"
          className="inline-flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Hàng đợi</span>
        </Link>

        <div className="flex items-center gap-4 text-xs text-zinc-400">
          <span className="font-mono text-zinc-300">#{report.reportNumber || report.id.slice(0, 8)}</span>
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-zinc-500" />
            <span>Tạo lúc: {formatDateTimeVi(report.createdAt)}</span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmitResolution} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column */}
        <div className="lg:col-span-7 space-y-6">
          {/* Section 1: Đối tượng bị báo cáo */}
          <div className="rounded-2xl border border-[#23232e] bg-[#16161d] p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-1 h-4 bg-[#f97316] rounded-full" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-white">
                  Đối tượng bị báo cáo
                </h2>
              </div>
              {courseId && (
                <Link
                  to={`/courses/${courseId}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white transition-colors"
                >
                  <span>Mở trang khóa học</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            <div className="rounded-xl border border-[#23232e] bg-[#13131a] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span className="font-mono bg-[#202028] px-2 py-0.5 rounded border border-zinc-800 text-zinc-300">
                  {report.targetType} • {report.targetId}
                </span>
                {typeof meta.status === 'string' && (
                  <span className="text-[#10b981] font-medium">{meta.status}</span>
                )}
              </div>

              <h3 className="font-bold text-sm sm:text-base text-white leading-snug">{targetTitle}</h3>

              {isTargetError ? (
                <p className="text-xs text-amber-400">
                  Không thể tải bản xem trước trực tiếp cho đối tượng này (có thể đã bị ẩn hoặc xóa).
                </p>
              ) : (
                targetContent?.contentSnapshot && (
                  <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap bg-[#181820] p-3 rounded-lg border border-zinc-800">
                    {targetContent.contentSnapshot}
                  </p>
                )
              )}

              {(report.targetOwner || typeof meta.author === 'string') && (
                <div className="flex items-center gap-2 pt-1 text-xs text-zinc-300">
                  <User className="w-3.5 h-3.5 text-zinc-500" />
                  <span>
                    Chủ sở hữu:{' '}
                    <strong className="text-white">
                      {report.targetOwner?.displayName ||
                        report.targetOwner?.email ||
                        (typeof meta.author === 'string' ? meta.author : '-')}
                    </strong>
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Section 2: Chi tiết báo cáo */}
          <div className="rounded-2xl border border-[#23232e] bg-[#16161d] p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="w-1 h-4 bg-[#f97316] rounded-full" />
                <h2 className="text-xs font-bold uppercase tracking-wider text-white">
                  Chi tiết báo cáo
                </h2>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium border ${
                  isAi
                    ? 'bg-[#3b2314] text-[#fb923c] border-[#ea580c]/50'
                    : 'bg-[#182338] text-[#60a5fa] border-[#2563eb]/50'
                }`}
              >
                {isAi ? <Bot className="w-3.5 h-3.5" /> : <User className="w-3 h-3" />}
                {isAi ? 'Cờ AI phát hiện' : 'Từ Người dùng'}
              </span>
            </div>

            {isAi && report.aiScore != null && (
              <div className="rounded-xl border border-[#23232e] bg-[#13131a] p-4 flex items-center justify-between">
                <div className="flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-xl bg-[#362114] border border-[#ea580c]/40 text-[#f97316] flex items-center justify-center">
                    <ShieldAlert className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-semibold text-white text-sm">Điểm đánh giá AI</div>
                    <div className="text-xs text-zinc-400 mt-0.5">Mức độ rủi ro mô hình ghi nhận</div>
                  </div>
                </div>
                <div className="rounded-xl border border-zinc-700/60 bg-[#24242e] px-4 py-2 text-center">
                  <div className="text-2xl font-black text-white leading-tight">
                    {Number(report.aiScore).toFixed(2)}
                  </div>
                  <div className="text-[10px] text-zinc-400 font-medium">/ 1.0</div>
                </div>
              </div>
            )}

            <div className="space-y-3 text-xs">
              <div>
                <span className="text-zinc-400 font-bold uppercase tracking-wider">Mã lý do:</span>
                <span className="ml-2 bg-[#38161b] text-[#f87171] border border-[#dc2626]/40 px-2.5 py-0.5 rounded font-mono">
                  {report.reasonCode || report.reason || '-'}
                </span>
              </div>

              {report.description && (
                <div className="bg-[#13131a] border border-[#23232e] rounded-xl p-3 text-zinc-200 leading-relaxed">
                  {report.description}
                </div>
              )}

              {(report.reporter || report.reporterName) && (
                <div className="text-zinc-400">
                  Người báo cáo:{' '}
                  <span className="text-zinc-200 font-medium">
                    {report.reporter?.displayName || report.reporter?.email || report.reporterName}
                  </span>
                </div>
              )}

              {evidences.length > 0 && (
                <div className="space-y-1.5 pt-2">
                  <div className="text-zinc-400 font-bold uppercase tracking-wider">Bằng chứng đính kèm:</div>
                  <ul className="space-y-1.5">
                    {evidences.map((ev) => (
                      <li
                        key={ev.id}
                        className="bg-[#13131a] border border-[#23232e] rounded-lg px-3 py-2 text-zinc-300 font-mono text-[11px] break-all"
                      >
                        [{ev.kind}] {ev.url || ev.uploadKey || ev.content}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right Column: Quyết định xử lý */}
        <div className="lg:col-span-5 rounded-2xl border border-[#23232e] bg-[#16161d] p-6 space-y-6 shadow-sm h-fit">
          <div className="flex items-center gap-2">
            <Gavel className="w-5 h-5 text-[#f97316]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Quyết định xử lý
            </h2>
          </div>

          {isAlreadyResolved ? (
            <div className="rounded-xl border border-zinc-700 bg-[#13131a] p-4 space-y-2 text-xs">
              <div className="font-bold text-white">Báo cáo đã được xử lý ({report.status})</div>
              <div className="text-zinc-300">
                Lý do: {report.resolutionReason || report.resolutionNote || '-'}
              </div>
              {report.resolvedAt && (
                <div className="text-zinc-400">Thời gian: {formatDateTimeVi(report.resolvedAt)}</div>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-3">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Kết luận của Quản trị viên <span className="text-[#f97316]">*</span>
                </label>

                <div className="space-y-2.5">
                  <div
                    onClick={() => setDecision('REJECTED')}
                    className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                      decision === 'REJECTED'
                        ? 'border-[#ea580c]/50 bg-[#251710]'
                        : 'border-[#23232e] bg-[#13131a] hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                          decision === 'REJECTED' ? 'border-[#f97316]' : 'border-zinc-600'
                        }`}
                      >
                        {decision === 'REJECTED' && <div className="w-2 h-2 rounded-full bg-[#f97316]" />}
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-white leading-snug">Từ chối báo cáo</div>
                        <div className="text-xs text-zinc-400 mt-0.5">
                          Nội dung hợp lệ, khiếu nại không đủ cơ sở
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    onClick={() => setDecision('ACCEPTED')}
                    className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                      decision === 'ACCEPTED'
                        ? 'border-[#ea580c]/50 bg-[#251710]'
                        : 'border-[#23232e] bg-[#13131a] hover:border-zinc-700'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                          decision === 'ACCEPTED' ? 'border-[#f97316]' : 'border-zinc-600'
                        }`}
                      >
                        {decision === 'ACCEPTED' && <div className="w-2 h-2 rounded-full bg-[#f97316]" />}
                      </div>
                      <div>
                        <div className="font-semibold text-sm text-white leading-snug">Chấp nhận báo cáo</div>
                        <div className="text-xs text-zinc-400 mt-0.5">
                          Xác nhận có dấu hiệu vi phạm điều khoản nền tảng
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {decision === 'ACCEPTED' && (
                <div className="space-y-3">
                  <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Chế tài áp dụng <span className="text-[#f97316]">*</span>
                  </label>

                  <div className="space-y-2">
                    <div
                      onClick={() => setSelectedSanction(1)}
                      className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                        selectedSanction === 1
                          ? 'border-[#ea580c]/50 bg-[#251710]'
                          : 'border-[#23232e] bg-[#13131a] hover:border-zinc-700'
                      }`}
                    >
                      <div className="font-semibold text-xs text-white">1. Xóa bình luận vi phạm</div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        Áp dụng khi đối tượng là bình luận trao đổi
                      </div>
                    </div>

                    <div
                      onClick={() => setSelectedSanction(2)}
                      className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                        selectedSanction === 2
                          ? 'border-[#ea580c]/50 bg-[#251710]'
                          : 'border-[#23232e] bg-[#13131a] hover:border-zinc-700'
                      }`}
                    >
                      <div className="font-semibold text-xs text-white">2. Tạm ẩn khóa học</div>
                      {selectedSanction === 2 && (
                        <div className="mt-2 pt-2 border-t border-[#ea580c]/30 flex items-center gap-2 text-xs">
                          <span className="text-zinc-400">Số ngày tạm ẩn:</span>
                          <input
                            type="number"
                            min={1}
                            value={hideDays}
                            onChange={(e) => setHideDays(e.target.value)}
                            className="bg-[#181820] border border-zinc-700 rounded px-2 py-1 text-xs text-white w-16 font-mono"
                          />
                          <span className="text-zinc-400">ngày</span>
                        </div>
                      )}
                    </div>

                    <div
                      onClick={() => setSelectedSanction(3)}
                      className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                        selectedSanction === 3
                          ? 'border-[#ea580c]/50 bg-[#251710]'
                          : 'border-[#23232e] bg-[#13131a] hover:border-zinc-700'
                      }`}
                    >
                      <div className="font-semibold text-xs text-white">3. Khóa tài khoản có thời hạn</div>
                      {selectedSanction === 3 && (
                        <div className="mt-2 pt-2 border-t border-[#ea580c]/30 flex flex-wrap items-center gap-2 text-xs">
                          <input
                            type="number"
                            min={1}
                            value={lockDays}
                            onChange={(e) => setLockDays(e.target.value)}
                            className="bg-[#181820] border border-zinc-700 rounded px-2 py-1 text-xs text-white w-16 font-mono"
                          />
                          <span className="text-zinc-400">ngày • Hết hạn: {lockExpiryPreview}</span>
                        </div>
                      )}
                    </div>

                    <div
                      onClick={() => setSelectedSanction(4)}
                      className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                        selectedSanction === 4
                          ? 'border-[#ea580c]/50 bg-[#251710]'
                          : 'border-[#23232e] bg-[#13131a] hover:border-zinc-700'
                      }`}
                    >
                      <div className="font-semibold text-xs text-white">4. Khóa tài khoản vĩnh viễn</div>
                    </div>

                    <div
                      onClick={() => setSelectedSanction(5)}
                      className={`rounded-xl border p-3.5 cursor-pointer transition-all bg-[#38161b] ${
                        selectedSanction === 5 ? 'border-[#dc2626]' : 'border-[#dc2626]/40'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 text-[#f87171] mt-0.5 shrink-0" />
                        <div>
                          <div className="font-bold text-xs text-[#f87171]">5. Xóa vĩnh viễn khóa học</div>
                          <div className="text-[11px] text-[#fca5a5]/80 mt-1">
                            Thao tác không thể hoàn tác.
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <label className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Lý do & Căn cứ xử lý <span className="text-[#f97316]">*</span>
                </label>
                <textarea
                  rows={4}
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  maxLength={500}
                  placeholder="Nhập căn cứ kiểm duyệt và lý do xử lý..."
                  className="w-full bg-[#13131a] border border-[#23232e] rounded-xl p-3 text-xs text-zinc-200 leading-relaxed focus:outline-none focus:border-zinc-700 resize-none"
                />
                <div className="text-right text-[11px] text-zinc-500">{reasonText.length}/500 ký tự</div>
              </div>

              <button
                type="submit"
                disabled={isResolving}
                className="w-full py-3.5 rounded-xl bg-[#f97316] hover:bg-[#ea580c] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20 transition-all cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{isResolving ? 'Đang xử lý...' : 'Xác nhận quyết định'}</span>
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  );
}
