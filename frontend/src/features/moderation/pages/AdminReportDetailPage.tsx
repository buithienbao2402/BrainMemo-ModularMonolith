import * as React from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gavel,
  User,
} from 'lucide-react';
import {
  useAdminReport,
  useReportTargetContent,
  useResolveReport,
} from '../api/moderationApi';
import { useToast } from '@/shared/ui';
import type { SanctionRequestItem } from '../types';

export function AdminReportDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { pushToast } = useToast();

  const { data: report, isLoading } = useAdminReport(id);
  const { data: targetContent } = useReportTargetContent(id);
  const { mutateAsync: resolveReport, isPending: isResolving } = useResolveReport(id);

  const [decision, setDecision] = React.useState<'ACCEPTED' | 'REJECTED'>('ACCEPTED');
  const [selectedSanction, setSelectedSanction] = React.useState<number>(2);
  const [hideDays, setHideDays] = React.useState('7');
  const [lockDays, setLockDays] = React.useState('30');
  const [reasonText, setReasonText] = React.useState('');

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

  const handleSubmitResolution = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const sanctions: SanctionRequestItem[] = [];
      if (decision === 'ACCEPTED') {
        if (selectedSanction === 1) {
          sanctions.push({
            type: 'COMMENT_DELETE',
            targetType: 'COMMENT',
            targetId: report?.targetId || '',
            reason: reasonText,
          });
        } else if (selectedSanction === 2) {
          sanctions.push({
            type: 'COURSE_HIDE',
            targetType: 'COURSE',
            targetId: report?.targetId || '',
            reason: reasonText,
            durationDays: parseInt(hideDays, 10) || 7,
          });
        } else if (selectedSanction === 3) {
          sanctions.push({
            type: 'ACCOUNT_LOCK_TEMPORARY',
            targetType: 'ACCOUNT',
            targetId: report?.reporterUserId || '',
            reason: reasonText,
            durationDays: parseInt(lockDays, 10) || 30,
          });
        } else if (selectedSanction === 4) {
          sanctions.push({
            type: 'ACCOUNT_LOCK_PERMANENT',
            targetType: 'ACCOUNT',
            targetId: report?.reporterUserId || '',
            reason: reasonText,
          });
        }
      }

      await resolveReport({
        resolution: decision,
        note: reasonText,
        sanctions: sanctions.length > 0 ? sanctions : undefined,
      });

      pushToast({
        title: 'Thành công',
        description: 'Quyết định xử lý báo cáo đã được áp dụng.',
        tone: 'success',
      });

      navigate('/admin/reports');
    } catch (err: any) {
      pushToast({
        title: 'Không thể xử lý báo cáo',
        description: err?.detail || err?.message || 'Có lỗi xảy ra khi lưu quyết định xử lý.',
        tone: 'error',
      });
    }
  };

  const createdLabel = report?.createdAt
    ? new Date(report.createdAt).toLocaleString('vi-VN')
    : '—';

  const targetMeta = (targetContent?.metadata ?? {}) as Record<string, unknown>;
  const targetTitle =
    typeof targetMeta.courseName === 'string'
      ? targetMeta.courseName
      : typeof targetMeta.title === 'string'
        ? targetMeta.title
        : report?.targetType === 'COURSE'
          ? `Khóa học (${report.targetId})`
          : `Bình luận / Hỏi đáp (${report?.targetId || id})`;

  const targetAuthorName =
    typeof targetMeta.ownerDisplayName === 'string'
      ? targetMeta.ownerDisplayName
      : typeof targetMeta.authorName === 'string'
        ? targetMeta.authorName
        : null;

  const targetUrl =
    report?.targetType === 'COURSE' && report?.targetId
      ? `/courses/${report.targetId}`
      : null;

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8" data-testid="admin-report-detail-page">
      {/* Accessible headings & landmarks */}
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
          {report?.reportNumber && (
            <span className="font-mono text-zinc-300">#{report.reportNumber}</span>
          )}
          <div className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-zinc-500" />
            <span>Tạo lúc: {createdLabel}</span>
          </div>
        </div>
      </div>

      {/* Two Column Grid */}
      <form onSubmit={handleSubmitResolution} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: Đối tượng, Chi tiết báo cáo, Bằng chứng */}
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
              {targetUrl && (
                <Link
                  to={targetUrl}
                  className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white transition-colors"
                >
                  <span>Mở trong trang khóa học</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              )}
            </div>

            {isLoading ? (
              <div className="h-28 rounded-xl bg-[#13131a] animate-pulse" />
            ) : (
              <div className="rounded-xl border border-[#23232e] bg-[#13131a] p-4 space-y-2.5">
                <div className="text-[11px] font-medium text-zinc-400 flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#24242e] text-zinc-200 font-semibold">
                    {report?.targetType || 'TARGET'}
                  </span>
                  <span>ID: {report?.targetId || id}</span>
                </div>

                <h3 className="font-bold text-sm sm:text-base text-white leading-snug">
                  {targetTitle}
                </h3>

                <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
                  {targetContent?.contentSnapshot ||
                    report?.description ||
                    'Chưa có bản chụp nội dung đối tượng.'}
                </p>

                {targetAuthorName && (
                  <div className="flex items-center gap-2 pt-1 text-xs text-zinc-400">
                    <User className="w-3.5 h-3.5" />
                    <span>Tác giả: {targetAuthorName}</span>
                  </div>
                )}
              </div>
            )}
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
              {report?.status && (
                <span className="bg-[#24242e] text-zinc-200 border border-zinc-700/60 text-xs px-2.5 py-0.5 rounded font-medium">
                  {report.status}
                </span>
              )}
            </div>

            <div className="rounded-xl border border-[#23232e] bg-[#13131a] p-4 space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-zinc-400">
                <div>
                  Người báo cáo:{' '}
                  <span className="text-zinc-200 font-medium">
                    {report?.reporterName || report?.reporterEmail || report?.reporterUserId || 'Ẩn danh'}
                  </span>
                </div>
                <div>
                  Lý do:{' '}
                  <span className="text-[#fb923c] font-semibold">
                    {report?.reason || '—'}
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-[#23232e]">
                <div className="text-zinc-400 font-semibold mb-1">Mô tả từ người báo cáo:</div>
                <p className="text-zinc-200 leading-relaxed whitespace-pre-line">
                  {report?.description || 'Không có mô tả thêm.'}
                </p>
              </div>
            </div>

            {report?.evidences && report.evidences.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Bằng chứng đính kèm ({report.evidences.length}):
                </div>
                <div className="space-y-2">
                  {report.evidences.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-lg border border-[#23232e] bg-[#13131a] px-3 py-2 text-xs text-zinc-300"
                    >
                      <span className="text-[10px] font-mono text-zinc-500 mr-2">[{ev.kind}]</span>
                      <span className="break-all">{ev.content}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Trạng thái / Ghi chú xử lý trước đó */}
          <div className="rounded-2xl border border-[#23232e] bg-[#16161d] p-6 space-y-3 shadow-sm">
            <div className="flex items-center gap-2.5">
              <span className="w-1 h-4 bg-[#f97316] rounded-full" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-white">
                Lịch sử xử lý báo cáo
              </h2>
            </div>

            {report?.resolvedAt ? (
              <div className="rounded-xl border border-[#23232e] bg-[#13131a] p-4 text-xs space-y-1.5">
                <div className="text-zinc-400">
                  Đã xử lý lúc: <span className="text-zinc-200">{new Date(report.resolvedAt).toLocaleString('vi-VN')}</span>
                </div>
                {report.resolutionNote && (
                  <div className="text-zinc-300">Ghi chú: {report.resolutionNote}</div>
                )}
              </div>
            ) : (
              <p className="text-xs text-zinc-400">
                Báo cáo này đang ở trạng thái chờ quản trị viên xem xét và ra quyết định.
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Quyết định xử lý */}
        <div className="lg:col-span-5 rounded-2xl border border-[#23232e] bg-[#16161d] p-6 space-y-6 shadow-sm">
          <div className="flex items-center gap-2">
            <Gavel className="w-5 h-5 text-[#f97316]" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-white">
              Quyết định xử lý
            </h2>
          </div>

          {/* Block 1: Kết luận */}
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
                  <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                    decision === 'REJECTED' ? 'border-[#f97316]' : 'border-zinc-600'
                  }`}>
                    {decision === 'REJECTED' && <div className="w-2 h-2 rounded-full bg-[#f97316]" />}
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-white leading-snug">
                      Từ chối báo cáo
                    </div>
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
                  <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                    decision === 'ACCEPTED' ? 'border-[#f97316]' : 'border-zinc-600'
                  }`}>
                    {decision === 'ACCEPTED' && <div className="w-2 h-2 rounded-full bg-[#f97316]" />}
                  </div>
                  <div>
                    <div className="font-semibold text-sm text-white leading-snug">
                      Chấp nhận báo cáo
                    </div>
                    <div className="text-xs text-zinc-400 mt-0.5">
                      Xác nhận có dấu hiệu vi phạm điều khoản nền tảng
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Block 2: Chế tài áp dụng */}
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
                  <div className="flex items-start gap-3">
                    <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                      selectedSanction === 1 ? 'border-[#f97316]' : 'border-zinc-600'
                    }`}>
                      {selectedSanction === 1 && <div className="w-2 h-2 rounded-full bg-[#f97316]" />}
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-white">
                        1. Xóa bình luận vi phạm
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        Chỉ áp dụng khi đối tượng bị báo cáo là bình luận trao đổi
                      </div>
                    </div>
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
                  <div className="flex items-start gap-3">
                    <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                      selectedSanction === 2 ? 'border-[#f97316]' : 'border-zinc-600'
                    }`}>
                      {selectedSanction === 2 && <div className="w-2 h-2 rounded-full bg-[#f97316]" />}
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold text-xs text-white">
                        2. Tạm ẩn khóa học
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        Khóa học sẽ tạm thời không hiển thị công khai trên hệ thống
                      </div>

                      {selectedSanction === 2 && (
                        <div className="mt-3 pt-3 border-t border-[#ea580c]/30 flex items-center gap-3 text-xs">
                          <span className="text-zinc-400">Số ngày tạm ẩn:</span>
                          <input
                            type="number"
                            min={1}
                            value={hideDays}
                            onChange={(e) => setHideDays(e.target.value)}
                            className="bg-[#181820] border border-zinc-700 rounded px-2.5 py-1 text-xs text-white w-20 focus:outline-none focus:border-orange-500 font-mono"
                          />
                          <span className="text-zinc-500 text-[11px]">ngày</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  onClick={() => setSelectedSanction(3)}
                  className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                    selectedSanction === 3
                      ? 'border-[#ea580c]/50 bg-[#251710]'
                      : 'border-[#23232e] bg-[#13131a] hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                      selectedSanction === 3 ? 'border-[#f97316]' : 'border-zinc-600'
                    }`}>
                      {selectedSanction === 3 && <div className="w-2 h-2 rounded-full bg-[#f97316]" />}
                    </div>
                    <div className="flex-1">
                      <div className="font-semibold text-xs text-white">
                        3. Khóa tài khoản có thời hạn
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        Đình chỉ quyền truy cập của chủ tài khoản trong thời gian quy định
                      </div>

                      {selectedSanction === 3 && (
                        <div className="mt-3 pt-3 border-t border-[#ea580c]/30 flex items-center gap-2 text-xs">
                          <input
                            type="number"
                            min={1}
                            value={lockDays}
                            onChange={(e) => setLockDays(e.target.value)}
                            className="bg-[#181820] border border-zinc-700 rounded px-2.5 py-1 text-xs text-white w-16 focus:outline-none font-mono"
                          />
                          <span className="text-zinc-400">ngày</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                <div
                  onClick={() => setSelectedSanction(4)}
                  className={`rounded-xl border p-3.5 cursor-pointer transition-all ${
                    selectedSanction === 4
                      ? 'border-[#ea580c]/50 bg-[#251710]'
                      : 'border-[#23232e] bg-[#13131a] hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className={`w-4 h-4 rounded-full border mt-0.5 flex items-center justify-center shrink-0 ${
                      selectedSanction === 4 ? 'border-[#f97316]' : 'border-zinc-600'
                    }`}>
                      {selectedSanction === 4 && <div className="w-2 h-2 rounded-full bg-[#f97316]" />}
                    </div>
                    <div>
                      <div className="font-semibold text-xs text-white">
                        4. Khóa tài khoản vĩnh viễn
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5">
                        Vô hiệu hóa vĩnh viễn quyền truy cập toàn bộ hệ sinh thái LMS
                      </div>
                    </div>
                  </div>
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
                      <div className="font-bold text-xs text-[#f87171]">
                        5. Xóa vĩnh viễn khóa học
                      </div>
                      <div className="text-[11px] text-[#fca5a5]/80 mt-1 leading-relaxed">
                        Chỉ khả dụng đối với khóa học đã bị tạm ẩn hoặc trong hàng đợi xóa. Thao tác không thể hoàn tác.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Block 3: Lý do & Căn cứ xử lý */}
          <div className="space-y-2">
            <label htmlFor="report-resolution-note" className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Lý do & Căn cứ xử lý
            </label>
            <textarea
              id="report-resolution-note"
              rows={5}
              maxLength={500}
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              placeholder="Nhập lý do hoặc căn cứ xử lý báo cáo..."
              className="w-full bg-[#13131a] border border-[#23232e] rounded-xl p-3 text-xs text-zinc-200 leading-relaxed focus:outline-none focus:border-zinc-700 resize-none"
            />
            <div className="text-right text-[11px] text-zinc-500">
              {reasonText.length} / 500 ký tự
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={isResolving}
            className="w-full py-3.5 rounded-xl bg-[#f97316] hover:bg-[#ea580c] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20 transition-all cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{isResolving ? 'Đang xử lý...' : 'Xác nhận quyết định'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
