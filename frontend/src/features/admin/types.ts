export interface AdminUserSummary {
  id: string;
  email: string;
  displayName?: string | null;
  avatarUrl?: string | null;
  // Backend AdminUserDto fields
  accountStatus?: string;
  lockedAt?: string | null;
  lockedUntil?: string | null;
  lockReason?: string | null;
  isAdmin?: boolean;
  emailVerified?: boolean;
  // Legacy / MSW mock fields
  roles?: string[];
  isLocked?: boolean;
  lockType?: string | null;
  createdAt: string;
}

export interface AdminUserListResponse extends Record<string, unknown> {
  items: AdminUserSummary[];
  meta?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  totalCount?: number;
  totalPages?: number;
  totalAdmins?: number | null;
  totalRegularUsers?: number | null;
}

export interface AdminLockUserRequest {
  userId?: string;
  reason: string;
  type: 'TEMPORARY' | 'PERMANENT';
  until?: string;
}

export interface AdminUnlockUserRequest {
  userId?: string;
  reason: string;
}

export interface CreateAnnouncementRequest {
  title: string;
  body: string;
}

export interface AnnouncementDto {
  id: string;
  title: string;
  body: string;
  createdAt: string;
}
