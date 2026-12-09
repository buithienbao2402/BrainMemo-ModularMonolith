import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  Lock,
  MoreVertical,
  RotateCcw,
  Search,
  Shield,
  ShieldCheck,
  Unlock,
  User,
  X,
} from 'lucide-react';
import {
  useAdminUsers,
  useGrantAdmin,
  useLockUser,
  useRevokeAdmin,
  useUnlockUser,
} from '../api/adminApi';
import { useToast } from '@/shared/ui';

interface UserRowItem {
  id: string;
  name: string;
  email: string;
  code: string;
  initials: string;
  role: 'ADMIN' | 'USER';
  status: 'ACTIVE' | 'LOCKED_TEMP' | 'LOCKED_PERM';
  statusLabel: string;
  statusSub?: string;
  lockReason?: string | null;
  lockedUntil?: string | null;
  joinedDate: string;
  emailVerified?: boolean;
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

interface UserActionPopoverProps {
  user: UserRowItem;
  triggerEl: HTMLButtonElement | null;
  anchorName: string;
  onClose: () => void;
  onOpenRoleModal: () => void;
  onOpenLockModal: () => void;
  onOpenUnlockModal: () => void;
}

function UserActionPopover({
  user,
  triggerEl,
  anchorName,
  onClose,
  onOpenRoleModal,
  onOpenLockModal,
  onOpenUnlockModal,
}: UserActionPopoverProps) {
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const [coords, setCoords] = React.useState<{ top: number; left: number }>({ top: 0, left: 0 });
  const supportsAnchor =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('position-area: block-end') &&
    CSS.supports('anchor-name: --a');
  const hasNativePopover =
    typeof HTMLElement !== 'undefined' && Object.hasOwn(HTMLElement.prototype, 'popover');

  const updateFallbackCoords = React.useCallback(() => {
    if (!triggerEl) return;
    const rect = triggerEl.getBoundingClientRect();
    const panelWidth = panelRef.current?.offsetWidth || 288;
    const panelHeight = panelRef.current?.offsetHeight || 220;
    const viewportW = window.innerWidth || 1280;
    const viewportH = window.innerHeight || 720;

    const spaceBelow = viewportH - rect.bottom;
    const shouldFlipUp = spaceBelow < panelHeight + 12 && rect.top > spaceBelow;
    const rawTop = shouldFlipUp ? rect.top - panelHeight - 6 : rect.bottom + 6;
    const rawLeft = rect.right - panelWidth;

    const clampedTop = Math.max(12, Math.min(rawTop, Math.max(12, viewportH - panelHeight - 12)));
    const clampedLeft = Math.max(12, Math.min(rawLeft, Math.max(12, viewportW - panelWidth - 12)));

    setCoords({ top: clampedTop, left: clampedLeft });
  }, [triggerEl]);

  React.useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el) return;

    updateFallbackCoords();

    if (hasNativePopover && typeof (el as any).showPopover === 'function') {
      try {
        if (!el.matches(':popover-open')) {
          (el as any).showPopover();
        }
      } catch {
        // Fallback silently if environment rejects showPopover
      }
    }

    const handleToggle = (ev: Event) => {
      const toggleEvent = ev as Event & { newState?: string };
      if (toggleEvent.newState === 'closed') {
        onClose();
      }
    };

    const handleEscape = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        onClose();
      }
    };

    const handleOutsideClick = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (el.contains(target) || (triggerEl && triggerEl.contains(target))) {
        return;
      }
      onClose();
    };

    el.addEventListener('toggle', handleToggle);
    window.addEventListener('resize', updateFallbackCoords);
    window.addEventListener('scroll', updateFallbackCoords, true);

    if (!hasNativePopover) {
      document.addEventListener('keydown', handleEscape);
      document.addEventListener('mousedown', handleOutsideClick);
    }

    return () => {
      el.removeEventListener('toggle', handleToggle);
      window.removeEventListener('resize', updateFallbackCoords);
      window.removeEventListener('scroll', updateFallbackCoords, true);
      if (!hasNativePopover) {
        document.removeEventListener('keydown', handleEscape);
        document.removeEventListener('mousedown', handleOutsideClick);
      }
      if (hasNativePopover && typeof (el as any).hidePopover === 'function') {
        try {
          if (el.matches(':popover-open')) {
            (el as any).hidePopover();
          }
        } catch {
          // Ignore already closed
        }
      }
    };
  }, [hasNativePopover, onClose, triggerEl, updateFallbackCoords]);

  return (
    <div
      ref={panelRef}
      {...(hasNativePopover ? ({ popover: 'auto' } as any) : {})}
      data-anchored={hasNativePopover && supportsAnchor ? 'true' : undefined}
      data-fallback-coords={!supportsAnchor || !hasNativePopover ? 'true' : undefined}
      style={{
        ...(hasNativePopover && supportsAnchor ? ({ positionAnchor: anchorName } as React.CSSProperties) : {}),
        top: `${coords.top}px`,
        left: `${coords.left}px`,
      }}
      className="admin-action-popover z-50 w-72 rounded-xl border border-[#2b2b36] bg-[#1a1a24] p-3 text-left shadow-2xl space-y-2.5 text-zinc-200"
    >
      <div className="flex items-center justify-between border-b border-zinc-800 pb-2 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
        <span>Thao tác tài khoản</span>
        <button
          type="button"
          onClick={onClose}
          className="text-zinc-500 hover:text-white"
          aria-label="Đóng menu thao tác"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {user.role === 'ADMIN' && (
        <div className="rounded-lg bg-[#271f16] border border-[#ea580c]/30 p-2 text-[11px] text-[#fdba74] flex items-start gap-1.5">
          <AlertTriangle className="w-3.5 h-3.5 text-[#f97316] shrink-0 mt-0.5" />
          <span>Không thể thu hồi role của Admin cuối cùng</span>
        </div>
      )}

      <div className="space-y-1 pt-0.5">
        <button
          type="button"
          onClick={onOpenRoleModal}
          className="w-full flex items-center justify-between p-2 rounded-lg text-xs text-zinc-300 hover:bg-[#242432] transition-colors"
        >
          <div className="flex items-center gap-2">
            <Shield className="w-3.5 h-3.5 text-zinc-400" />
            <span>{user.role === 'ADMIN' ? 'Thu hồi role Admin' : 'Cấp quyền Admin'}</span>
          </div>
        </button>

        {user.status === 'ACTIVE' ? (
          <button
            type="button"
            onClick={onOpenLockModal}
            className="w-full flex items-center gap-2 p-2 rounded-lg text-xs text-rose-400 hover:bg-[#242432] transition-colors"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Khóa tài khoản</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onOpenUnlockModal}
            className="w-full flex items-center gap-2 p-2 rounded-lg text-xs text-emerald-400 hover:bg-[#242432] transition-colors"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span>Mở khóa tài khoản</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function AdminUsersPage() {
  const { pushToast } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get('status')?.toUpperCase() || 'ALL';

  const [search, setSearch] = React.useState('');
  const [roleFilter, setRoleFilter] = React.useState<'ALL' | 'USER' | 'ADMIN'>('ALL');
  const [statusFilter, setStatusFilter] = React.useState<string>(initialStatus);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(25);
  const [menuOpenUserId, setMenuOpenUserId] = React.useState<string | null>(null);
  const triggerRefs = React.useRef<Record<string, HTMLButtonElement | null>>({});
  const wasOpenBeforePointerDownRef = React.useRef<string | null>(null);

  // Action modal states (null = closed)
  const [roleModalUser, setRoleModalUser] = React.useState<UserRowItem | null>(null);
  const [lockModalUser, setLockModalUser] = React.useState<UserRowItem | null>(null);
  const [unlockModalUser, setUnlockModalUser] = React.useState<UserRowItem | null>(null);
  const [lockType, setLockType] = React.useState<'TEMPORARY' | 'PERMANENT'>('TEMPORARY');
  const [lockDays, setLockDays] = React.useState<number>(3);
  const [lockReason, setLockReason] = React.useState('');
  const [unlockReason, setUnlockReason] = React.useState('');

  React.useEffect(() => {
    const paramStatus = searchParams.get('status')?.toUpperCase();
    if (paramStatus && paramStatus !== statusFilter) {
      setStatusFilter(paramStatus);
      setPage(1);
    }
  }, [searchParams]);

  const { data, isLoading, isError, refetch } = useAdminUsers({
    search: search.trim() || undefined,
    status: statusFilter === 'ALL' ? undefined : statusFilter,
    role: roleFilter === 'ALL' ? undefined : roleFilter,
    page,
    pageSize,
  });

  const { mutateAsync: grantAdmin, isPending: isGranting } = useGrantAdmin();
  const { mutateAsync: revokeAdmin, isPending: isRevoking } = useRevokeAdmin();
  const { mutateAsync: lockUser, isPending: isLocking } = useLockUser();
  const { mutateAsync: unlockUser, isPending: isUnlocking } = useUnlockUser();

  const userList: UserRowItem[] = React.useMemo(() => {
    if (!data?.items || data.items.length === 0) {
      return [];
    }
    return data.items.map((u) => {
      const isAdmin =
        Boolean(u.isAdmin) ||
        Boolean(u.roles?.some((r) => r.toUpperCase() === 'ADMIN'));

      const accountStatus = (u.accountStatus || '').toUpperCase().replace(/_/g, '');
      const lockTypeNorm = (u.lockType || '').toUpperCase();

      let status: UserRowItem['status'] = 'ACTIVE';
      let statusLabel = 'Hoạt động';
      let statusSub: string | undefined;

      if (accountStatus === 'LOCKEDPERMANENT' || lockTypeNorm === 'PERMANENT') {
        status = 'LOCKED_PERM';
        statusLabel = 'Bị khóa vĩnh viễn';
        statusSub = u.lockReason ? `Lý do: ${u.lockReason}` : undefined;
      } else if (
        accountStatus === 'LOCKEDTEMPORARY' ||
        lockTypeNorm === 'TEMPORARY' ||
        u.isLocked
      ) {
        status = 'LOCKED_TEMP';
        statusLabel = 'Bị khóa có thời hạn';
        statusSub = u.lockedUntil
          ? `Hết hạn: ${formatDateVi(u.lockedUntil)}`
          : u.lockReason
            ? `Lý do: ${u.lockReason}`
            : undefined;
      }

      const displayName = u.displayName || u.email.split('@')[0] || u.email;
      return {
        id: u.id,
        name: displayName,
        email: u.email,
        code: u.id.substring(0, 8).toUpperCase(),
        initials: displayName.substring(0, 2).toUpperCase(),
        role: isAdmin ? 'ADMIN' : 'USER',
        status,
        statusLabel,
        statusSub,
        lockReason: u.lockReason ?? null,
        lockedUntil: u.lockedUntil ?? null,
        joinedDate: formatDateVi(u.createdAt),
        emailVerified: u.emailVerified,
      };
    });
  }, [data]);

  const filteredUsers = React.useMemo(() => {
    return userList.filter((u) => {
      if (roleFilter !== 'ALL' && u.role !== roleFilter) return false;
      if (statusFilter === 'ACTIVE' && u.status !== 'ACTIVE') return false;
      if (statusFilter === 'LOCKED' && u.status === 'ACTIVE') return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          u.id.toLowerCase().includes(q) ||
          u.name.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.code.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [userList, roleFilter, statusFilter, search]);

  const totalCount = data?.meta?.total ?? data?.totalCount ?? filteredUsers.length;
  const totalPages = Math.max(1, data?.meta?.totalPages ?? Math.ceil(totalCount / pageSize));
  const adminRoleCount = data?.totalAdmins ?? userList.filter((u) => u.role === 'ADMIN').length;
  const regularRoleCount = data?.totalRegularUsers ?? userList.filter((u) => u.role !== 'ADMIN').length;

  const handleStatusChange = (nextStatus: string) => {
    setStatusFilter(nextStatus);
    setPage(1);
    const nextParams = new URLSearchParams(searchParams);
    if (nextStatus === 'ALL') {
      nextParams.delete('status');
    } else {
      nextParams.set('status', nextStatus);
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleConfirmRoleChange = async () => {
    if (!roleModalUser) return;
    try {
      if (roleModalUser.role === 'ADMIN') {
        await revokeAdmin(roleModalUser.id);
        pushToast({
          title: 'Đã thu hồi quyền Admin',
          description: `Đã thu hồi vai trò Quản trị viên của ${roleModalUser.email}.`,
          tone: 'success',
        });
      } else {
        await grantAdmin(roleModalUser.id);
        pushToast({
          title: 'Cấp quyền thành công',
          description: `Đã cấp vai trò Quản trị viên cho ${roleModalUser.email}.`,
          tone: 'success',
        });
      }
      setRoleModalUser(null);
    } catch (err: any) {
      pushToast({
        title: 'Không thể cập nhật quyền',
        description: err?.detail || err?.message || 'Vui lòng kiểm tra lại (không thể thu hồi Admin cuối cùng).',
        tone: 'error',
      });
    }
  };

  const handleConfirmLock = async () => {
    if (!lockModalUser) return;
    const reason = lockReason.trim();
    if (!reason) {
      pushToast({
        title: 'Thiếu lý do khóa',
        description: 'Vui lòng nhập lý do khóa tài khoản.',
        tone: 'error',
      });
      return;
    }

    try {
      const until =
        lockType === 'TEMPORARY'
          ? new Date(Date.now() + Math.max(1, lockDays) * 86_400_000).toISOString()
          : undefined;

      await lockUser({
        userId: lockModalUser.id,
        type: lockType,
        until,
        reason,
      });

      pushToast({
        title: 'Đã khóa tài khoản',
        description: `Tài khoản ${lockModalUser.email} đã bị khóa.`,
        tone: 'success',
      });
      setLockModalUser(null);
      setLockReason('');
    } catch (err: any) {
      void refetch();
      pushToast({
        title: 'Không thể khóa tài khoản',
        description: err?.detail || err?.message || 'Không thể tự khóa chính mình hoặc tài khoản đã bị khóa.',
        tone: 'error',
      });
    }
  };

  const handleConfirmUnlock = async () => {
    if (!unlockModalUser) return;
    try {
      await unlockUser({
        userId: unlockModalUser.id,
        reason: unlockReason.trim() || 'Mở khóa bởi quản trị viên',
      });
      pushToast({
        title: 'Đã mở khóa tài khoản',
        description: `Tài khoản ${unlockModalUser.email} đã hoạt động trở lại.`,
        tone: 'success',
      });
      setUnlockModalUser(null);
      setUnlockReason('');
    } catch (err: any) {
      void refetch();
      pushToast({
        title: 'Không thể mở khóa',
        description: err?.detail || err?.message || 'Thao tác mở khóa thất bại.',
        tone: 'error',
      });
    }
  };

  return (
    <div className="space-y-6 max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8" data-testid="admin-users-page">
      <span className="sr-only">Quản trị tài khoản & phân quyền người dùng</span>

      {/* Header */}
      <div className="flex items-center gap-2.5">
        <span className="w-1 h-5 bg-[#f97316] rounded-full" />
        <h1 className="text-base sm:text-lg font-bold uppercase tracking-wider text-white">
          Quản lý tài khoản
        </h1>
      </div>

      {/* Filters Bar */}
      <div className="rounded-2xl border border-[#23232e] bg-[#16161d] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="relative flex-1 min-w-[280px]">
            <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-2.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm theo email hoặc ID người dùng..."
              className="w-full bg-[#181820] border border-zinc-800 rounded-lg pl-9 pr-8 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-zinc-700"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setPage(1);
                }}
                className="absolute right-2.5 top-2.5 text-zinc-500 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setRoleFilter('ALL');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                roleFilter === 'ALL'
                  ? 'bg-[#24242e] text-white border border-zinc-700 shadow-sm'
                  : 'bg-[#181820] text-zinc-400 border border-zinc-800 hover:text-zinc-200'
              }`}
            >
              Tất cả vai trò
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleFilter('USER');
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                roleFilter === 'USER'
                  ? 'bg-[#24242e] text-white border border-zinc-700 shadow-sm'
                  : 'bg-[#181820] text-zinc-400 border border-zinc-800 hover:text-zinc-200'
              }`}
            >
              Người dùng ({regularRoleCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setRoleFilter('ADMIN');
                setPage(1);
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                roleFilter === 'ADMIN'
                  ? 'bg-[#382613] text-[#fdba74] border border-[#ea580c]/50'
                  : 'bg-[#181820] text-zinc-400 border border-zinc-800 hover:text-zinc-200'
              }`}
            >
              <Shield className="w-3 h-3 text-[#f97316]" />
              Admin ({adminRoleCount})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-400">
              Trạng thái:
            </span>
            <div className="relative">
              <select
                value={statusFilter}
                onChange={(e) => handleStatusChange(e.target.value)}
                className="appearance-none bg-[#181820] text-zinc-300 border border-zinc-800 rounded-lg pl-3 pr-8 py-1.5 text-xs font-medium focus:outline-none"
              >
                <option value="ALL">● Tất cả trạng thái</option>
                <option value="ACTIVE">● Hoạt động</option>
                <option value="LOCKED">● Bị khóa</option>
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-zinc-400 absolute right-2.5 top-2.5 pointer-events-none" />
            </div>

            <button
              type="button"
              onClick={() => {
                setSearch('');
                setRoleFilter('ALL');
                handleStatusChange('ALL');
              }}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 ml-2"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Đặt lại bộ lọc</span>
            </button>
          </div>
        </div>
      </div>

      {/* Users Data Table */}
      <div className="rounded-2xl border border-[#23232e] bg-[#16161d] overflow-hidden">
        {isError ? (
          <div className="p-8 text-center text-xs text-rose-400 space-y-3">
            <p>Không thể tải danh sách tài khoản từ máy chủ.</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="px-3 py-1.5 rounded-lg bg-[#24242e] text-white border border-zinc-700"
            >
              Thử lại
            </button>
          </div>
        ) : isLoading ? (
          <div className="p-8 text-center text-xs text-zinc-400">Đang tải danh sách tài khoản...</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="border-b border-[#23232e] text-[11px] font-bold uppercase tracking-wider text-zinc-400 bg-[#14141a]">
                  <th className="py-3 px-4">Người dùng</th>
                  <th className="py-3 px-4 whitespace-nowrap">Vai trò (Role)</th>
                  <th className="py-3 px-4 whitespace-nowrap">Trạng thái</th>
                  <th className="py-3 px-4 whitespace-nowrap">Xác minh email</th>
                  <th className="py-3 px-4 whitespace-nowrap">Ngày tham gia</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#23232e] text-xs">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-zinc-400">
                      Không có tài khoản nào phù hợp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isMenuOpen = menuOpenUserId === u.id;
                    return (
                      <tr key={u.id} className="transition-colors relative hover:bg-zinc-800/20">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-amber-500/20 to-orange-500/20 border border-orange-500/30 text-orange-400 font-bold text-xs flex items-center justify-center shrink-0">
                              {u.initials}
                            </div>
                            <div>
                              <div className="font-semibold text-white text-xs">{u.name}</div>
                              <div className="text-[11px] text-zinc-400">{u.email}</div>
                              <div className="text-[10px] text-zinc-500 font-mono">ID: {u.id}</div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {u.role === 'ADMIN' ? (
                            <span className="inline-flex items-center gap-1.5 bg-[#382613] text-[#fdba74] border border-[#ea580c]/50 rounded-full px-2.5 py-0.5 text-[11px] font-semibold">
                              <Shield className="w-3 h-3 text-[#f97316]" />
                              Admin
                              <span className="sr-only">ADMIN</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 bg-[#202028] text-zinc-300 border border-zinc-700 rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                              <User className="w-3 h-3 text-zinc-400" />
                              Người dùng
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {u.status === 'ACTIVE' && (
                            <span className="inline-flex items-center gap-1.5 bg-[#182338] text-[#60a5fa] border border-[#2563eb]/40 rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#3b82f6]" />
                              Hoạt động
                            </span>
                          )}
                          {u.status === 'LOCKED_TEMP' && (
                            <div>
                              <span className="inline-flex items-center gap-1.5 bg-[#382813] text-[#fbbf24] border border-[#d97706]/40 rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#f59e0b]" />
                                {u.statusLabel}
                              </span>
                              {u.statusSub && (
                                <div className="text-[10px] text-zinc-500 mt-0.5 pl-3">{u.statusSub}</div>
                              )}
                            </div>
                          )}
                          {u.status === 'LOCKED_PERM' && (
                            <div>
                              <span className="inline-flex items-center gap-1.5 bg-[#38161b] text-[#f87171] border border-[#dc2626]/40 rounded-full px-2.5 py-0.5 text-[11px] font-medium">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#ef4444]" />
                                {u.statusLabel}
                              </span>
                              {u.statusSub && (
                                <div className="text-[10px] text-zinc-500 mt-0.5 pl-3">{u.statusSub}</div>
                              )}
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-zinc-400 text-xs">
                          {u.emailVerified === false ? 'Chưa xác minh' : 'Đã xác minh'}
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap text-zinc-400 text-xs">
                          {u.joinedDate}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {(() => {
                            const safeAnchorName = `--user-action-btn-${u.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
                            return (
                              <>
                                <button
                                  ref={(el) => {
                                    triggerRefs.current[u.id] = el;
                                  }}
                                  type="button"
                                  style={
                                    typeof CSS !== 'undefined' &&
                                    typeof CSS.supports === 'function' &&
                                    CSS.supports('anchor-name: --a')
                                      ? ({ anchorName: safeAnchorName } as React.CSSProperties)
                                      : undefined
                                  }
                                  onPointerDown={() => {
                                    wasOpenBeforePointerDownRef.current = isMenuOpen ? u.id : null;
                                  }}
                                  onClick={() => {
                                    if (wasOpenBeforePointerDownRef.current === u.id) {
                                      wasOpenBeforePointerDownRef.current = null;
                                      setMenuOpenUserId(null);
                                      return;
                                    }
                                    wasOpenBeforePointerDownRef.current = null;
                                    setMenuOpenUserId(isMenuOpen ? null : u.id);
                                  }}
                                  className="text-zinc-400 hover:text-white p-1 rounded hover:bg-zinc-800 transition-colors"
                                  aria-label="Thao tác người dùng"
                                  aria-expanded={isMenuOpen}
                                >
                                  <MoreVertical className="w-4 h-4" />
                                </button>

                                {isMenuOpen && (
                                  <UserActionPopover
                                    user={u}
                                    triggerEl={triggerRefs.current[u.id] ?? null}
                                    anchorName={safeAnchorName}
                                    onClose={() => setMenuOpenUserId(null)}
                                    onOpenRoleModal={() => {
                                      setRoleModalUser(u);
                                      setMenuOpenUserId(null);
                                    }}
                                    onOpenLockModal={() => {
                                      setLockModalUser(u);
                                      setLockType('TEMPORARY');
                                      setLockDays(3);
                                      setLockReason('');
                                      setMenuOpenUserId(null);
                                    }}
                                    onOpenUnlockModal={() => {
                                      setUnlockModalUser(u);
                                      setUnlockReason('');
                                      setMenuOpenUserId(null);
                                    }}
                                  />
                                )}
                              </>
                            );
                          })()}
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
            Hiển thị <span className="font-semibold text-white">{filteredUsers.length}</span> trên{' '}
            <span className="font-semibold text-white">{totalCount}</span> tài khoản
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
                <option value={100}>100 / trang</option>
              </select>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-2 py-1 rounded border border-zinc-800 bg-[#181820] text-zinc-400 hover:text-white disabled:opacity-40 text-xs"
                disabled={page <= 1}
              >
                &lt; Trước
              </button>
              <span className="px-2 text-xs text-zinc-300">
                Trang {page} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-2 py-1 rounded border border-zinc-800 bg-[#181820] text-zinc-400 hover:text-white disabled:opacity-40 text-xs"
                disabled={page >= totalPages}
              >
                Sau &gt;
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Role Modal */}
      {roleModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="rounded-2xl border border-orange-500/40 bg-[#181820] p-6 space-y-4 shadow-2xl max-w-md w-full">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#382613] border border-[#ea580c]/50 text-[#f97316] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#f97316]">
                  Xác nhận phân quyền hệ thống
                </div>
                <h2 className="text-base font-bold text-white">
                  {roleModalUser.role === 'ADMIN'
                    ? 'Thu hồi quyền Quản trị viên'
                    : 'Cấp quyền Quản trị viên (Admin)'}
                </h2>
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              Bạn có chắc chắn muốn{' '}
              {roleModalUser.role === 'ADMIN' ? 'thu hồi vai trò Admin của' : 'cấp vai trò Admin cho'}{' '}
              <span className="font-semibold text-[#f97316]">{roleModalUser.email}</span>?
            </p>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setRoleModalUser(null)}
                className="px-4 py-2 rounded-lg border border-zinc-700 bg-[#22222b] text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={isGranting || isRevoking}
                onClick={handleConfirmRoleChange}
                className="px-5 py-2 rounded-lg bg-[#f97316] hover:bg-[#ea580c] text-white text-xs font-bold disabled:opacity-50"
              >
                {isGranting || isRevoking ? 'Đang xử lý...' : 'Xác nhận'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Lock Modal */}
      {lockModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="rounded-2xl border border-rose-500/30 bg-[#181820] p-6 space-y-4 shadow-2xl max-w-md w-full">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#38161b] border border-[#dc2626]/40 text-[#f87171] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#f87171]">
                  Hạn chế quyền truy cập
                </div>
                <h2 className="text-base font-bold text-white">Khóa tài khoản người dùng</h2>
              </div>
            </div>

            <p className="text-xs text-zinc-300 leading-relaxed">
              Tài khoản của <span className="font-bold text-white">{lockModalUser.email}</span> sẽ bị vô hiệu hóa đăng nhập.
            </p>

            <div className="space-y-2">
              <div className="text-[11px] font-medium text-zinc-400">Thời gian áp dụng:</div>
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setLockType('TEMPORARY')}
                  className={`p-2.5 rounded-lg border flex items-center justify-between text-xs ${
                    lockType === 'TEMPORARY'
                      ? 'border-[#ea580c]/50 bg-[#251710] text-white'
                      : 'border-zinc-800 bg-[#13131a] text-zinc-400'
                  }`}
                >
                  <span>Có thời hạn</span>
                  {lockType === 'TEMPORARY' && <Check className="w-3.5 h-3.5 text-[#f97316]" />}
                </button>
                <button
                  type="button"
                  onClick={() => setLockType('PERMANENT')}
                  className={`p-2.5 rounded-lg border flex items-center justify-between text-xs ${
                    lockType === 'PERMANENT'
                      ? 'border-[#dc2626]/50 bg-[#38161b] text-white'
                      : 'border-zinc-800 bg-[#13131a] text-zinc-400'
                  }`}
                >
                  <span>Khóa vĩnh viễn</span>
                  {lockType === 'PERMANENT' && <Check className="w-3.5 h-3.5 text-[#f87171]" />}
                </button>
              </div>
              {lockType === 'TEMPORARY' && (
                <div className="flex items-center gap-2 pt-1">
                  <span className="text-xs text-zinc-400">Số ngày khóa:</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={lockDays}
                    onChange={(e) => setLockDays(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 bg-[#13131a] border border-zinc-700 rounded px-2 py-1 text-xs text-white"
                  />
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-400">Lý do khóa *</label>
              <textarea
                rows={3}
                value={lockReason}
                onChange={(e) => setLockReason(e.target.value)}
                placeholder="Nhập lý do khóa tài khoản..."
                className="w-full bg-[#13131a] border border-zinc-700 rounded-lg p-2.5 text-xs text-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setLockModalUser(null)}
                className="px-4 py-2 rounded-lg border border-zinc-700 bg-[#22222b] text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={isLocking}
                onClick={handleConfirmLock}
                className="px-5 py-2 rounded-lg bg-[#dc2626] hover:bg-[#b91c1c] text-white text-xs font-bold disabled:opacity-50"
              >
                {isLocking ? 'Đang khóa...' : 'Thi hành lệnh khóa'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unlock Modal */}
      {unlockModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="rounded-2xl border border-emerald-500/30 bg-[#181820] p-6 space-y-4 shadow-2xl max-w-md w-full">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                <Unlock className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  Khôi phục quyền truy cập
                </div>
                <h2 className="text-base font-bold text-white">Mở khóa tài khoản</h2>
              </div>
            </div>

            <p className="text-xs text-zinc-300">
              Mở khóa tài khoản cho <span className="font-bold text-white">{unlockModalUser.email}</span>.
            </p>

            {(unlockModalUser.lockReason || unlockModalUser.lockedUntil) && (
              <div className="rounded-lg border border-zinc-800 bg-[#13131a] p-3 text-xs space-y-1">
                <div className="text-zinc-400">
                  Trạng thái hiện tại: <span className="text-amber-400 font-medium">{unlockModalUser.statusLabel}</span>
                </div>
                {unlockModalUser.lockReason && (
                  <div className="text-zinc-300">
                    Lý do khóa: <span className="text-zinc-100">{unlockModalUser.lockReason}</span>
                  </div>
                )}
                {unlockModalUser.lockedUntil && (
                  <div className="text-zinc-400">
                    Hết hạn: <span className="text-zinc-200">{formatDateVi(unlockModalUser.lockedUntil)}</span>
                  </div>
                )}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-[11px] font-medium text-zinc-400">Lý do mở khóa</label>
              <textarea
                rows={3}
                value={unlockReason}
                onChange={(e) => setUnlockReason(e.target.value)}
                placeholder="Mở khóa bởi quản trị viên..."
                className="w-full bg-[#13131a] border border-zinc-700 rounded-lg p-2.5 text-xs text-white focus:outline-none"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setUnlockModalUser(null)}
                className="px-4 py-2 rounded-lg border border-zinc-700 bg-[#22222b] text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                Đóng
              </button>
              <button
                type="button"
                disabled={isUnlocking}
                onClick={handleConfirmUnlock}
                className="px-5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold disabled:opacity-50"
              >
                {isUnlocking ? 'Đang mở khóa...' : 'Xác nhận mở khóa'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
