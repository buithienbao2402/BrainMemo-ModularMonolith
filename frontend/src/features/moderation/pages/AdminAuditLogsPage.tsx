import { useMemo, useState } from 'react';
import {
  Calendar,
  ChevronDown,
  Copy,
  Eye,
  Lock,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useToast } from '@/shared/ui';
import { useAdminAuditLogs } from '../api/moderationApi';

interface AuditLogRowItem {
  id: string;
  occurredAt: string;
  actorType: string;
  actorName: string;
  actorRole: string;
  actorInitials: string;
  actorIp?: string;
  actionCode: string;
  actionLabel: string;
  actionBadgeType: 'red-dot' | 'amber-dot' | 'blue-dot' | 'green-dot' | 'solid-red';
  targetName: string;
  targetSub: string;
  targetType: string;
  reason: string;
  metadata?: Record<string, unknown>;
}

function computeTimeRange(range: 'all' | 'today' | '7days' | '30days' | 'quarter'): {
  from?: string;
  to?: string;
  label: string;
} {
  if (range === 'all') {
    return { label: 'Toàn bộ thời gian' };
  }
  const now = new Date();
  const to = now.toISOString();
  const start = new Date(now);
  if (range === 'today') {
    start.setHours(0, 0, 0, 0);
  } else if (range === '7days') {
    start.setDate(start.getDate() - 7);
  } else if (range === '30days') {
    start.setDate(start.getDate() - 30);
  } else if (range === 'quarter') {
    start.setDate(start.getDate() - 90);
  }
  const fmt = (d: Date) =>
    d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return {
    from: start.toISOString(),
    to,
    label: `${fmt(start)} - ${fmt(now)}`,
  };
}

function resolveActionMeta(actionRaw: string): {
  label: string;
  badgeType: AuditLogRowItem['actionBadgeType'];
} {
  const code = actionRaw.toUpperCase().replace(/_/g, '');
  if (code === 'REPORTACCEPTED' || code === 'REPORTRESOLVE') {
    return { label: 'Chấp nhận báo cáo', badgeType: 'amber-dot' };
  }
  if (code === 'REPORTREJECTED') {
    return { label: 'Từ chối báo cáo', badgeType: 'blue-dot' };
  }
  if (code === 'COMMENTDELETED' || code === 'COMMENTDELETE') {
    return { label: 'Xóa bình luận', badgeType: 'red-dot' };
  }
  if (code === 'COMMENTRESTORED') {
    return { label: 'Khôi phục bình luận', badgeType: 'green-dot' };
  }
  if (code === 'COURSEHIDDEN' || code === 'COURSEHIDE') {
    return { label: 'Tạm ẩn khóa học', badgeType: 'amber-dot' };
  }
  if (code === 'COURSERESTORED' || code === 'COURSERESTORE') {
    return { label: 'Khôi phục khóa học', badgeType: 'green-dot' };
  }
  if (code === 'COURSEPERMANENTLYDELETED' || code === 'COURSEPURGE') {
    return { label: 'Xóa vĩnh viễn khóa học', badgeType: 'solid-red' };
  }
  if (code === 'ACCOUNTLOCKEDTEMPORARY') {
    return { label: 'Khóa tài khoản tạm thời', badgeType: 'red-dot' };
  }
  if (code === 'ACCOUNTLOCKEDPERMANENT' || code === 'ACCOUNTLOCK' || code === 'SANCTIONAPPLY') {
    return { label: 'Khóa tài khoản vĩnh viễn', badgeType: 'solid-red' };
  }
  if (code.startsWith('ACCOUNTLOCKED')) {
    return { label: 'Khóa tài khoản / Chế tài', badgeType: 'red-dot' };
  }
  if (code === 'ACCOUNTUNLOCKED' || code === 'SANCTIONLIFT') {
    return { label: 'Mở khóa tài khoản', badgeType: 'green-dot' };
  }
  if (code === 'ADMINROLEGRANTED') {
    return { label: 'Cấp quyền Admin', badgeType: 'amber-dot' };
  }
  if (code === 'ADMINROLEREVOKED') {
    return { label: 'Thu hồi quyền Admin', badgeType: 'red-dot' };
  }
  if (code === 'COURSEPUBLISHAPPROVED') {
    return { label: 'Duyệt xuất bản khóa', badgeType: 'green-dot' };
  }
  if (code === 'COURSEPUBLISHREJECTED') {
    return { label: 'Từ chối xuất bản khóa', badgeType: 'red-dot' };
  }
  if (code === 'COURSEUNPUBLISHED') {
    return { label: 'Gỡ xuất bản khóa học', badgeType: 'amber-dot' };
  }
  return { label: actionRaw, badgeType: 'blue-dot' };
}

function parseDetails(details?: string | null, fallback?: Record<string, unknown> | null): Record<string, unknown> {
  if (fallback && Object.keys(fallback).length > 0) return fallback;
  if (!details) return {};
  try {
    const parsed = JSON.parse(details);
    return typeof parsed === 'object' && parsed !== null ? parsed : { raw: details };
  } catch {
    return { raw: details };
  }
}

export function AdminAuditLogsPage() {
  const { pushToast } = useToast();
  const [search, setSearch] = useState('');
  const [timeRangeQuick, setTimeRangeQuick] = useState<'all' | 'today' | '7days' | '30days' | 'quarter'>('all');
  const [actorTypeFilter, setActorTypeFilter] = useState<'ALL' | 'ADMIN' | 'SYSTEM'>('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [objectFilter, setObjectFilter] = useState('ALL');
  const [pageSize, setPageSize] = useState(25);
  const [currentPage, setCurrentPage] = useState(1);
  const [inspectItem, setInspectItem] = useState<AuditLogRowItem | null>(null);

  const rangeInfo = useMemo(() => computeTimeRange(timeRangeQuick), [timeRangeQuick]);

  const { data, isLoading, isError, refetch } = useAdminAuditLogs({
    action: actionFilter === 'ALL' ? undefined : actionFilter,
    objectType: objectFilter === 'ALL' ? undefined : objectFilter,
    actorType: actorTypeFilter === 'ALL' ? undefined : actorTypeFilter,
    q: search.trim() || undefined,
    from: rangeInfo.from,
    to: rangeInfo.to,
    page: currentPage,
    pageSize,
  });

  const allLogs: AuditLogRowItem[] = useMemo(() => {
    if (!data?.items || data.items.length === 0) {
      return [];
    }
    return data.items.map((log) => {
      const meta = resolveActionMeta(log.action);
      const actorName =
        log.actorName ||
        (log.actorType === 'ADMIN'
          ? log.actorUserId
            ? `Admin (${log.actorUserId.slice(0, 8)})`
            : 'Quản trị viên'
          : 'Hệ thống');

      return {
        id: log.id,
        occurredAt: new Date(log.occurredAt).toLocaleString('vi-VN'),
        actorType: log.actorType,
        actorName,
        actorRole: log.actorType,
        actorInitials: log.actorType === 'ADMIN' ? 'AD' : 'SY',
        actorIp: log.ipAddress || undefined,
        actionCode: log.action,
        actionLabel: meta.label,
        actionBadgeType: meta.badgeType,
        targetName: log.objectLabel || log.objectId,
        targetSub: `${log.objectType} • ${log.objectId}`,
        targetType: log.objectType,
        reason: log.reason || log.note || '-',
        metadata: parseDetails(log.details, log.metadata),
      };
    });
  }, [data]);

  const filteredLogs = useMemo(() => {
    return allLogs.filter((item) => {
      if (actorTypeFilter !== 'ALL' && item.actorType.toUpperCase() !== actorTypeFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.id.toLowerCase().includes(q) ||
          item.targetName.toLowerCase().includes(q) ||
          item.targetSub.toLowerCase().includes(q) ||
          item.actorName.toLowerCase().includes(q) ||
          item.reason.toLowerCase().includes(q) ||
          item.actionCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allLogs, actorTypeFilter, search]);

  const totalCount = data?.meta?.total ?? data?.totalCount ?? filteredLogs.length;
  const totalPages = Math.max(1, data?.meta?.totalPages ?? Math.ceil(totalCount / pageSize));

  const handleResetFilters = () => {
    setSearch('');
    setTimeRangeQuick('all');
    setActorTypeFilter('ALL');
    setActionFilter('ALL');
    setObjectFilter('ALL');
    setCurrentPage(1);
  };

  const handleCopyId = (value: string) => {
    navigator.clipboard?.writeText(value);
    pushToast({
      title: 'Đã sao chép mã bản ghi',
      description: 'Mã bản ghi kiểm toán đã được lưu vào clipboard.',
      tone: 'success',
    });
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8" data-testid="admin-audit-logs-page">
      <span className="sr-only">Nhật ký kiểm toán hệ thống (Audit Logs)</span>

      {/* Header */}
      <div className="flex items-center gap-2.5">
        <span className="w-1 h-5 bg-[#f97316] rounded-full" />
        <h1 className="text-base sm:text-lg font-bold uppercase tracking-wider text-white">
          NHẬT KÝ HỆ THỐNG
        </h1>
      </div>

      {/* Filter Card */}
      <div className="bg-[#18181f] border border-[#252530] rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
            <input
              type="text"
              placeholder="Tìm theo mã log, đối tượng, hành động hoặc lý do..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-[#111116] border border-[#2c2d38] rounded-xl pl-10 pr-4 py-2.5 text-xs sm:text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#f97316] transition-colors"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 bg-[#111116] border border-[#2c2d38] rounded-xl px-3.5 py-2.5 text-xs text-zinc-200">
              <Calendar className="w-4 h-4 text-zinc-400" />
              <span className="font-mono">{rangeInfo.label}</span>
            </div>

            <div className="flex items-center bg-[#111116] border border-[#2c2d38] rounded-xl p-1 gap-1">
              {(
                [
                  ['all', 'Tất cả'],
                  ['today', 'Hôm nay'],
                  ['7days', '7 Ngày'],
                  ['30days', '30 Ngày'],
                  ['quarter', '90 Ngày'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setTimeRangeQuick(key);
                    setCurrentPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    timeRangeQuick === key
                      ? 'bg-[#ea580c] text-white shadow-sm font-semibold'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-[#20202a]">
          <div className="flex flex-wrap items-center gap-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-zinc-400">Tác nhân:</span>
              <div className="relative">
                <select
                  value={actorTypeFilter}
                  onChange={(e) => {
                    setActorTypeFilter(e.target.value as 'ALL' | 'ADMIN' | 'SYSTEM');
                    setCurrentPage(1);
                  }}
                  className="appearance-none bg-[#111116] border border-[#2c2d38] hover:border-zinc-500 rounded-lg pl-3 pr-8 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#f97316] cursor-pointer"
                >
                  <option value="ALL">Tất cả tác nhân</option>
                  <option value="ADMIN">Quản trị viên (ADMIN)</option>
                  <option value="SYSTEM">Hệ thống (SYSTEM)</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-zinc-400">Hành động:</span>
              <div className="relative">
                <select
                  value={actionFilter}
                  onChange={(e) => {
                    setActionFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="appearance-none bg-[#111116] border border-[#2c2d38] hover:border-zinc-500 rounded-lg pl-3 pr-8 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#f97316] cursor-pointer"
                >
                  <option value="ALL">Tất cả hành động</option>
                  <option value="ACCOUNT_LOCKED_TEMPORARY">Khóa tài khoản tạm thời</option>
                  <option value="ACCOUNT_LOCKED_PERMANENT">Khóa tài khoản vĩnh viễn</option>
                  <option value="ACCOUNT_UNLOCKED">Mở khóa tài khoản</option>
                  <option value="ADMIN_ROLE_GRANTED">Cấp quyền Admin</option>
                  <option value="ADMIN_ROLE_REVOKED">Thu hồi quyền Admin</option>
                  <option value="REPORT_ACCEPTED">Chấp nhận báo cáo</option>
                  <option value="REPORT_REJECTED">Từ chối báo cáo</option>
                  <option value="COURSE_HIDDEN">Tạm ẩn khóa học</option>
                  <option value="COURSE_RESTORED">Khôi phục khóa học</option>
                  <option value="COURSE_PERMANENTLY_DELETED">Xóa vĩnh viễn khóa học</option>
                  <option value="COMMENT_DELETED">Xóa bình luận</option>
                  <option value="COURSE_PUBLISH_APPROVED">Duyệt xuất bản khóa học</option>
                  <option value="COURSE_PUBLISH_REJECTED">Từ chối xuất bản khóa học</option>
                  <option value="COURSE_UNPUBLISHED">Gỡ xuất bản khóa học</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-zinc-400">Loại đối tượng:</span>
              <div className="relative">
                <select
                  value={objectFilter}
                  onChange={(e) => {
                    setObjectFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="appearance-none bg-[#111116] border border-[#2c2d38] hover:border-zinc-500 rounded-lg pl-3 pr-8 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#f97316] cursor-pointer"
                >
                  <option value="ALL">Tất cả đối tượng</option>
                  <option value="USER">Tài khoản (User)</option>
                  <option value="COURSE">Khóa học (Course)</option>
                  <option value="COMMENT">Bình luận (Comment)</option>
                  <option value="REPORT">Báo cáo (Report)</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleResetFilters}
            className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors py-1 px-2 rounded-lg hover:bg-[#20202a]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>
      </div>

      {/* Main Table */}
      <div className="bg-[#18181f] border border-[#252530] rounded-2xl overflow-hidden shadow-xl">
        {isError ? (
          <div className="p-8 text-center text-xs text-rose-400 space-y-3">
            <p>Không thể tải nhật ký hệ thống từ máy chủ.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1.5 rounded-lg bg-[#24242e] text-white border border-zinc-700"
            >
              Thử lại
            </button>
          </div>
        ) : isLoading ? (
          <div className="p-8 text-center text-xs text-zinc-400">Đang tải nhật ký hệ thống...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#252530] bg-[#141419] text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  <th className="py-4 px-4 sm:px-5">THỜI GIAN & MÃ LOG</th>
                  <th className="py-4 px-4 sm:px-5">NGƯỜI THỰC HIỆN</th>
                  <th className="py-4 px-4 sm:px-5">HÀNH ĐỘNG</th>
                  <th className="py-4 px-4 sm:px-5">ĐỐI TƯỢNG TÁC ĐỘNG</th>
                  <th className="py-4 px-4 sm:px-5">CĂN CỨ & LÝ DO</th>
                  <th className="py-4 px-4 sm:px-5 text-center">CHI TIẾT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#20202a]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-zinc-400">
                      Không có bản ghi nhật ký nào phù hợp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#1f1f28]/60 transition-colors">
                      <td className="py-4 px-4 sm:px-5 align-top whitespace-nowrap">
                        <p className="font-mono text-zinc-200 text-xs">{log.occurredAt}</p>
                        <div className="flex items-center gap-1 mt-1 text-amber-500 font-mono text-[11px]">
                          <Lock className="w-3 h-3 text-amber-500 inline-block flex-shrink-0" />
                          <span>{log.id.slice(0, 12)}</span>
                        </div>
                      </td>

                      <td className="py-4 px-4 sm:px-5 align-top">
                        <div className="flex items-start gap-2.5">
                          <div className="w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0 bg-[#272833] text-zinc-300">
                            {log.actorInitials}
                          </div>
                          <div>
                            <div className="font-semibold text-zinc-100 text-xs leading-snug">
                              {log.actorName}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <span className="bg-[#242630] border border-[#30323e] text-zinc-400 text-[10px] px-1.5 py-0.5 rounded font-medium">
                                {log.actorRole}
                              </span>
                              {log.actorIp && (
                                <span className="text-[11px] font-mono text-zinc-500">{log.actorIp}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-4 px-4 sm:px-5 align-top whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                            log.actionBadgeType === 'red-dot'
                              ? 'bg-[#2b1619] border-[#522127] text-[#f87171]'
                              : log.actionBadgeType === 'amber-dot'
                                ? 'bg-[#2d2212] border-[#593d18] text-[#fbbf24]'
                                : log.actionBadgeType === 'green-dot'
                                  ? 'bg-[#132c22] border-[#1b4d37] text-[#34d399]'
                                  : log.actionBadgeType === 'solid-red'
                                    ? 'bg-[#3a1518] border-[#6b2126] text-[#fca5a5]'
                                    : 'bg-[#13233a] border-[#1e3a63] text-[#60a5fa]'
                          }`}
                        >
                          <span>{log.actionLabel}</span>
                          <span className="sr-only">{log.actionCode}</span>
                        </span>
                      </td>

                      <td className="py-4 px-4 sm:px-5 align-top">
                        <div className="text-zinc-100 font-medium text-xs">{log.targetName}</div>
                        <div className="text-[11px] text-zinc-400 mt-1 font-mono">{log.targetSub}</div>
                      </td>

                      <td className="py-4 px-4 sm:px-5 align-top text-zinc-300 text-xs max-w-xs">
                        <p className="line-clamp-2" title={log.reason}>
                          {log.reason}
                        </p>
                      </td>

                      <td className="py-4 px-4 sm:px-5 align-top text-center">
                        <button
                          type="button"
                          onClick={() => setInspectItem(log)}
                          title="Xem chi tiết nhật ký"
                          aria-label={`Xem chi tiết ${log.id}`}
                          className="p-1.5 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800 transition-colors inline-flex items-center justify-center"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Bar: Records count & Pagination */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border-t border-[#252530] bg-[#141419] text-xs">
          <div className="flex items-center gap-3 text-zinc-400">
            <span>Số bản ghi:</span>
            <div className="relative">
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setCurrentPage(1);
                }}
                className="appearance-none bg-[#18181f] border border-[#2c2d38] hover:border-zinc-500 rounded-lg pl-3 pr-8 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#f97316] cursor-pointer"
              >
                <option value={25}>25 / trang</option>
                <option value={50}>50 / trang</option>
              </select>
              <ChevronDown className="w-3 h-3 text-zinc-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
            <span className="text-zinc-600">|</span>
            <span className="text-zinc-400">
              Hiển thị <strong className="text-zinc-200">{filteredLogs.length}</strong> trong tổng số{' '}
              <strong className="text-zinc-200">{totalCount}</strong> bản ghi
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              className="px-3 py-1.5 rounded-lg border border-[#2c2d38] bg-[#18181f] text-zinc-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed text-xs"
            >
              &lt; Trước
            </button>
            <span className="px-2 text-xs text-zinc-300">
              Trang {currentPage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              className="px-3 py-1.5 rounded-lg border border-[#2c2d38] bg-[#18181f] text-zinc-400 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed text-xs"
            >
              Sau &gt;
            </button>
          </div>
        </div>
      </div>

      {/* Inspect Log Modal */}
      {inspectItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <div className="bg-[#18181f] border border-[#2d2e3b] rounded-2xl max-w-2xl w-full p-6 space-y-5 shadow-2xl text-zinc-200">
            <div className="flex items-start justify-between gap-4 border-b border-[#262734] pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-500">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white">Chi tiết bản ghi Audit Log</h3>
                  <p className="text-xs text-zinc-400 mt-0.5">Ghi nhận lúc {inspectItem.occurredAt}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs">
              <ShieldCheck className="w-4 h-4 flex-shrink-0" />
              <span>Bản ghi kiểm toán bất biến (append-only) được lưu trực tiếp trong cơ sở dữ liệu.</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div className="bg-[#121217] border border-[#262734] p-3 rounded-xl space-y-1">
                <span className="text-[11px] text-zinc-400 font-medium">Tác nhân thực hiện:</span>
                <p className="font-semibold text-white">
                  {inspectItem.actorName} ({inspectItem.actorRole})
                </p>
                {inspectItem.actorIp && (
                  <p className="text-[11px] font-mono text-zinc-400">IP: {inspectItem.actorIp}</p>
                )}
              </div>

              <div className="bg-[#121217] border border-[#262734] p-3 rounded-xl space-y-1">
                <span className="text-[11px] text-zinc-400 font-medium">Hành động & Phân loại:</span>
                <p className="font-semibold text-white">{inspectItem.actionLabel}</p>
                <p className="text-[11px] font-mono text-amber-400">{inspectItem.actionCode}</p>
              </div>

              <div className="bg-[#121217] border border-[#262734] p-3 rounded-xl space-y-1 sm:col-span-2">
                <span className="text-[11px] text-zinc-400 font-medium">Đối tượng tác động:</span>
                <p className="font-semibold text-white">{inspectItem.targetName}</p>
                <p className="text-[11px] font-mono text-zinc-400">{inspectItem.targetSub}</p>
              </div>

              <div className="bg-[#121217] border border-[#262734] p-3 rounded-xl space-y-1 sm:col-span-2">
                <span className="text-[11px] text-zinc-400 font-medium">Căn cứ & Lý do:</span>
                <p className="text-zinc-200 leading-relaxed">{inspectItem.reason}</p>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] text-zinc-400 font-medium">
                <span>ID BẢN GHI KIỂM TOÁN:</span>
                <button
                  type="button"
                  onClick={() => handleCopyId(inspectItem.id)}
                  className="flex items-center gap-1 text-[#f97316] hover:underline"
                >
                  <Copy className="w-3 h-3" />
                  <span>Sao chép ID</span>
                </button>
              </div>
              <div className="bg-[#121217] border border-[#262734] rounded-xl p-2.5 font-mono text-xs text-amber-400/90 break-all select-all">
                {inspectItem.id}
              </div>
            </div>

            {inspectItem.metadata && Object.keys(inspectItem.metadata).length > 0 && (
              <div className="space-y-1.5">
                <span className="text-[11px] text-zinc-400 font-medium uppercase tracking-wider">
                  Chi tiết đính kèm (JSON):
                </span>
                <pre className="bg-[#121217] border border-[#262734] rounded-xl p-3 text-[11px] font-mono text-zinc-300 overflow-x-auto max-h-36">
                  {JSON.stringify(inspectItem.metadata, null, 2)}
                </pre>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t border-[#262734]">
              <button
                type="button"
                onClick={() => setInspectItem(null)}
                className="px-5 py-2 rounded-xl bg-[#272833] hover:bg-[#323342] text-white text-xs font-semibold"
              >
                Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
