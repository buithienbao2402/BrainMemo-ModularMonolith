import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import { useAdminReports, useResolveReportById } from '../api/moderationApi';
import { useToast } from '@/shared/ui';

interface ReportRowItem {
  id: string;
  code: string;
  source: 'USER' | 'AI';
  sourceScore?: string;
  targetType: 'COURSE' | 'COMMENT' | 'REVIEW' | 'ATTACHMENT';
  targetLabel: string;
  violationCode: string;
  title: string;
  ownerName: string;
  ownerSub: string;
  ownerInitials: string;
  createdAtText: string;
  status: 'PENDING' | 'RESOLVED_ACCEPTED' | 'RESOLVED_REJECTED';
}

function formatDateVi(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function normalizeStatus(status?: string): ReportRowItem['status'] {
  const s = (status || '').toUpperCase();
  if (s === 'ACCEPTED' || s === 'RESOLVED_ACCEPTED') return 'RESOLVED_ACCEPTED';
  if (s === 'REJECTED' || s === 'RESOLVED_REJECTED') return 'RESOLVED_REJECTED';
  return 'PENDING';
}

export function AdminReportsPage() {
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [activeSource, setActiveSource] = React.useState<'ALL' | 'USER' | 'AI'>(
    (searchParams.get('source')?.toUpperCase() as 'ALL' | 'USER' | 'AI') || 'ALL',
  );
  const [activeTargetType, setActiveTargetType] = React.useState<string>(
    searchParams.get('targetType')?.toUpperCase() || 'ALL',
  );
  const [activeStatus, setActiveStatus] = React.useState<
    'PENDING' | 'RESOLVED_ACCEPTED' | 'RESOLVED_REJECTED'
  >(
    normalizeStatus(searchParams.get('status') || 'PENDING'),
  );
  const [search, setSearch] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  const [selectedIds, setSelectedIds] = React.useState<string[]>([]);

  const { data, isLoading, isError, refetch } = useAdminReports({
    status: activeStatus,
    source: activeSource === 'ALL' ? undefined : activeSource,
    targetType: activeTargetType === 'ALL' ? undefined : activeTargetType,
    page,
    pageSize,
  });

  const { mutateAsync: resolveReportById, isPending: isBatchResolving } = useResolveReportById();

  const allItems: ReportRowItem[] = React.useMemo(() => {
    if (!data?.items || data.items.length === 0) {
      return [];
    }
    return data.items.map((r) => {
      const isAi = r.source === 'AI' || r.source === 'AI_FINDING';
      const ownerName =
        r.targetOwner?.displayName ||
        r.targetOwner?.email ||
        r.reporter?.displayName ||
        r.reporterName ||
        'Chưa rõ';
      const ownerSub = r.targetOwner?.email || r.reporter?.email || r.reporterEmail || '';
      const violationCode = r.reasonCode || r.reason || 'VIOLATION';
      const title = r.description || r.targetSnapshot || violationCode;

      return {
        id: r.id,
        code: r.reportNumber || r.id.substring(0, 8).toUpperCase(),
        source: isAi ? 'AI' : 'USER',
        sourceScore: r.aiScore != null ? Number(r.aiScore).toFixed(2) : undefined,
        targetType: (r.targetType?.toUpperCase() as ReportRowItem['targetType']) || 'COURSE',
        targetLabel:
          r.targetType?.toUpperCase() === 'COMMENT'
            ? 'Bình luận'
            : r.targetType?.toUpperCase() === 'REVIEW'
              ? 'Đánh giá'
              : 'Khóa học',
        violationCode,
        title,
        ownerName,
        ownerSub,
        ownerInitials: ownerName.substring(0, 2).toUpperCase(),
        createdAtText: formatDateVi(r.createdAt),
        status: normalizeStatus(r.status),
      };
    });
  }, [data]);

  const filteredItems = React.useMemo(() => {
    return allItems.filter((item) => {
      if (activeSource !== 'ALL' && item.source !== activeSource) return false;
      if (activeTargetType !== 'ALL' && item.targetType !== activeTargetType) return false;
      if (activeStatus && item.status !== activeStatus) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.code.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          item.title.toLowerCase().includes(q) ||
          item.ownerName.toLowerCase().includes(q) ||
          item.violationCode.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allItems, activeSource, activeTargetType, activeStatus, search]);

  const totalCount = data?.meta?.total ?? data?.totalCount ?? filteredItems.length;
  const totalPages = Math.max(1, data?.meta?.totalPages ?? Math.ceil(totalCount / pageSize));

  const updateUrlParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'ALL') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredItems.length && filteredItems.length > 0) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredItems.map((item) => item.id));
    }
  };

  const handleBatchResolve = async (decision: 'ACCEPTED' | 'REJECTED') => {
    if (selectedIds.length === 0) return;
    const reason =
      decision === 'ACCEPTED'
        ? 'Xác nhận vi phạm hàng loạt bởi quản trị viên'
        : 'Bác bỏ hàng loạt báo cáo không đủ căn cứ';

    try {
      await Promise.all(
        selectedIds.map((reportId) =>
          resolveReportById({
            reportId,
            payload: { decision, reason },
          }),
        ),
      );
      pushToast({
        title: 'Xử lý hàng loạt thành công',
        description: `Đã ${decision === 'ACCEPTED' ? 'chấp thuận' : 'bác bỏ'} ${selectedIds.length} báo cáo.`,
        tone: 'success',
      });
      setSelectedIds([]);
    } catch (err: any) {
      pushToast({
        title: 'Xử lý hàng loạt thất bại',
        description: err?.message || 'Một số báo cáo không thể xử lý. Vui lòng thử lại.',
        tone: 'error',
      });
    }
  };

  return (
    <div className="space-y-5 max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8" data-testid="admin-reports-page">
      <h1 className="sr-only">Hàng đợi kiểm duyệt báo cáo vi phạm</h1>
      <span className="sr-only">Nội dung đạo văn từ khóa học khác</span>

      {/* Main Filter Panel */}
      <div className="rounded-2xl border border-[#23232e] bg-[#16161d] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* NGUỒN */}
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Nguồn:
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActiveSource('ALL');
                  setPage(1);
                  updateUrlParam('source', null);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  activeSource === 'ALL'
                    ? 'bg-[#24242e] text-white border border-zinc-700 shadow-sm'
                    : 'bg-[#181820] text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                }`}
              >
                Tất cả
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSource('USER');
                  setPage(1);
                  updateUrlParam('source', 'USER');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                  activeSource === 'USER'
                    ? 'bg-[#182338] text-[#60a5fa] border border-[#2563eb]/50'
                    : 'bg-[#181820] text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                }`}
              >
                <User className="w-3 h-3" />
                Người dùng
              </button>
            </div>
          </div>

          {/* ĐỐI TƯỢNG */}
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Đối tượng:
            </span>
            <div className="relative">
              <select
                value={activeTargetType}
                onChange={(e) => {
                  const val = e.target.value;
                  setActiveTargetType(val);
                  setPage(1);
                  updateUrlParam('targetType', val);
                }}
                className="appearance-none bg-[#181820] text-zinc-300 border border-zinc-800 rounded-lg pl-3 pr-8 py-1.5 text-xs font-medium focus:outline-none focus:border-zinc-700"
              >
                <option value="ALL">Tất cả đối tượng</option>
                <option value="COURSE">Khóa học</option>
                <option value="COMMENT">Bình luận</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {/* TRẠNG THÁI */}
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Trạng thái:
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActiveStatus('PENDING');
                  setSelectedIds([]);
                  setPage(1);
                  updateUrlParam('status', 'PENDING');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  activeStatus === 'PENDING'
                    ? 'bg-[#382613] text-[#fdba74] border border-[#ea580c]/50'
                    : 'bg-[#181820] text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#f97316]" />
                Chờ xử lý
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveStatus('RESOLVED_ACCEPTED');
                  setSelectedIds([]);
                  setPage(1);
                  updateUrlParam('status', 'ACCEPTED');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  activeStatus === 'RESOLVED_ACCEPTED'
                    ? 'bg-[#14261d] text-[#6ee7b7] border border-[#10b981]/50'
                    : 'bg-[#181820] text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
                Đã chấp nhận
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveStatus('RESOLVED_REJECTED');
                  setSelectedIds([]);
                  setPage(1);
                  updateUrlParam('status', 'REJECTED');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  activeStatus === 'RESOLVED_REJECTED'
                    ? 'bg-[#24242e] text-zinc-200 border border-zinc-700'
                    : 'bg-[#181820] text-zinc-400 border border-zinc-800 hover:text-zinc-200'
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                Đã từ chối
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Search & Reset */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[#23232e]">
          <div className="relative flex-1 min-w-[280px]">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo mã báo cáo, đối tượng, từ khóa nội dung..."
              className="w-full bg-[#181820] border border-zinc-800 rounded-lg pl-9 pr-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-700"
            />
          </div>

          <button
            type="button"
            onClick={() => {
              setSearch('');
              setActiveSource('ALL');
              setActiveTargetType('ALL');
              setActiveStatus('PENDING');
              setSelectedIds([]);
              setPage(1);
              setSearchParams({}, { replace: true });
            }}
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 px-3 py-2 rounded-lg border border-zinc-800 bg-[#181820]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại bộ lọc</span>
          </button>
        </div>
      </div>

      {/* Batch Actions Bar (only for PENDING items) */}
      {selectedIds.length > 0 && activeStatus === 'PENDING' && (
        <div className="rounded-xl border border-orange-500/30 bg-[#251711] px-4 py-2.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="w-4 h-4 rounded bg-[#f97316] text-white flex items-center justify-center text-xs">
              <Check className="w-3 h-3 stroke-[3]" />
            </span>
            <span className="text-xs font-semibold text-zinc-200">
              Đã chọn <span className="text-white font-bold">{selectedIds.length}</span> trên {filteredItems.length} báo cáo hiển thị
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              disabled={isBatchResolving}
              onClick={() => handleBatchResolve('ACCEPTED')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-[#10b981]/50 bg-[#14261d] text-[#34d399] text-xs font-semibold hover:bg-[#1a3327] disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              Chấp thuận {selectedIds.length} mục
            </button>
            <button
              type="button"
              disabled={isBatchResolving}
              onClick={() => handleBatchResolve('REJECTED')}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border border-[#f87171]/50 bg-[#2b171c] text-[#f87171] text-xs font-semibold hover:bg-[#3b1c24] disabled:opacity-50"
            >
              <X className="w-3.5 h-3.5" />
              Bác bỏ {selectedIds.length} mục
            </button>
          </div>
        </div>
      )}

      {/* Data Table */}
      <div className="rounded-2xl border border-[#23232e] bg-[#16161d] overflow-hidden">
        {isError ? (
          <div className="p-8 text-center text-xs text-rose-400 space-y-3">
            <p>Không thể tải danh sách báo cáo từ máy chủ.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1.5 rounded-lg bg-[#24242e] text-white border border-zinc-700"
            >
              Thử lại
            </button>
          </div>
        ) : isLoading ? (
          <div className="p-8 text-center text-xs text-zinc-400">Đang tải danh sách báo cáo...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[960px]">
              <thead>
                <tr className="border-b border-[#23232e] text-[11px] font-bold uppercase tracking-wider text-zinc-400 bg-[#14141a]">
                  <th className="py-3 px-4 w-10">
                    {activeStatus === 'PENDING' && (
                      <input
                        type="checkbox"
                        checked={selectedIds.length === filteredItems.length && filteredItems.length > 0}
                        onChange={toggleSelectAll}
                        className="rounded bg-[#22222b] border-zinc-700 text-[#f97316] focus:ring-0 cursor-pointer"
                      />
                    )}
                  </th>
                  <th className="py-3 px-3">Nguồn</th>
                  <th className="py-3 px-3">Đối tượng</th>
                  <th className="py-3 px-4 min-w-[320px]">Nội dung & Vi phạm</th>
                  <th className="py-3 px-4">Chủ sở hữu / Người báo cáo</th>
                  <th className="py-3 px-3 whitespace-nowrap">Thời gian</th>
                  <th className="py-3 px-3 whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23232e] text-xs">
                {filteredItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-zinc-400">
                      Không có báo cáo nào phù hợp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredItems.map((item) => {
                    const isSelected = selectedIds.includes(item.id);
                    return (
                      <tr
                        key={item.id}
                        className={`transition-colors ${
                          isSelected ? 'bg-orange-950/10' : 'hover:bg-zinc-800/20'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          {activeStatus === 'PENDING' && (
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleSelect(item.id)}
                              className="rounded bg-[#22222b] border-zinc-700 text-[#f97316] focus:ring-0 cursor-pointer"
                            />
                          )}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {item.source === 'AI' ? (
                            <span className="inline-flex items-center gap-1 bg-[#371f3f] text-[#e879f9] border border-[#c026d3]/40 px-2.5 py-0.5 rounded-full font-medium text-[11px]">
                              <Sparkles className="w-3 h-3 text-[#d946ef]" />
                              AI{item.sourceScore ? ` • ${item.sourceScore}` : ''}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-[#182338] text-[#60a5fa] border border-[#2563eb]/40 px-2.5 py-0.5 rounded-full font-medium text-[11px]">
                              <User className="w-3 h-3 text-[#3b82f6]" />
                              Người dùng
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className="bg-[#24242e] text-zinc-300 border border-zinc-700/60 px-2.5 py-0.5 rounded font-medium text-[11px]">
                            {item.targetLabel}
                          </span>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2 flex-wrap mb-1">
                            <span className="bg-[#202028] text-zinc-400 border border-zinc-700/50 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium">
                              #{item.code}
                            </span>
                            <span className="bg-[#38161b] text-[#f87171] border border-[#dc2626]/40 px-2 py-0.5 rounded text-[10px] font-semibold tracking-wider">
                              {item.violationCode}
                            </span>
                          </div>
                          <p className="text-zinc-200 text-xs leading-relaxed line-clamp-2">{item.title}</p>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            <div className="w-6 h-6 rounded-full bg-[#272733] text-zinc-300 text-[10px] flex items-center justify-center font-bold">
                              {item.ownerInitials}
                            </div>
                            <div>
                              <div className="text-zinc-200 font-medium text-xs">{item.ownerName}</div>
                              {item.ownerSub && (
                                <div className="text-zinc-500 text-[10px]">{item.ownerSub}</div>
                              )}
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap text-zinc-400 text-xs">
                          {item.createdAtText}
                        </td>

                        <td className="py-3.5 px-3 whitespace-nowrap">
                          {item.status === 'PENDING' && (
                            <span className="inline-flex items-center gap-1.5 bg-[#382613] text-[#fdba74] border border-[#ea580c]/40 px-2.5 py-0.5 rounded-full text-[11px] font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#f97316]" />
                              Chờ xử lý
                            </span>
                          )}
                          {item.status === 'RESOLVED_ACCEPTED' && (
                            <span className="inline-flex items-center gap-1.5 bg-[#14261d] text-[#6ee7b7] border border-[#10b981]/40 px-2.5 py-0.5 rounded-full text-[11px] font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#10b981]" />
                              Đã chấp nhận
                            </span>
                          )}
                          {item.status === 'RESOLVED_REJECTED' && (
                            <span className="inline-flex items-center gap-1.5 bg-[#24242e] text-zinc-400 border border-zinc-700 px-2.5 py-0.5 rounded-full text-[11px] font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-zinc-400" />
                              Đã từ chối
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <Link
                            to={`/admin/reports/${item.id}`}
                            className={
                              item.status === 'PENDING'
                                ? 'bg-[#f97316] hover:bg-[#ea580c] text-white font-semibold text-xs px-3.5 py-1 rounded-md transition-colors shadow-sm'
                                : 'bg-[#24242e] hover:bg-[#2c2c36] text-zinc-200 border border-zinc-700/60 font-medium text-xs px-3 py-1 rounded-md transition-colors'
                            }
                          >
                            {item.status === 'PENDING' ? 'Xem' : 'Chi tiết'}
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* Footer Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 border-t border-[#23232e] text-xs text-zinc-400">
          <div>
            Hiển thị <span className="font-semibold text-white">{filteredItems.length}</span> trong tổng số{' '}
            <span className="font-semibold text-white">{totalCount}</span> báo cáo
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span>Số dòng:</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="bg-[#181820] text-zinc-300 border border-zinc-800 rounded px-2 py-1 text-xs focus:outline-none"
              >
                <option value={25}>25 / trang</option>
                <option value={50}>50 / trang</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="w-7 h-7 rounded border border-zinc-800 bg-[#181820] flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-40"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-xs text-zinc-300">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="w-7 h-7 rounded border border-zinc-800 bg-[#181820] flex items-center justify-center text-zinc-400 hover:text-white disabled:opacity-40"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
