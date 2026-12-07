export type ReportSource = 'USER';
export type ReportTargetType = 'COURSE' | 'COMMENT';
export type ReportStatus = 'PENDING' | 'RESOLVED_ACCEPTED' | 'RESOLVED_REJECTED';
export type EvidenceKind = 'TEXT_EXCERPT' | 'IMAGE_URL' | 'LINK';

export type SanctionType =
  | 'COURSE_HIDE'
  | 'COMMENT_DELETE'
  | 'ACCOUNT_LOCK_TEMPORARY'
  | 'ACCOUNT_LOCK_PERMANENT'
  | 'COURSE_PERMANENT_DELETE';

export type SanctionTargetType = 'COURSE' | 'COMMENT' | 'ACCOUNT' | 'USER';
export type SanctionStatus = 'ACTIVE' | 'LIFTED' | 'EXPIRED';
export type LiftKind = 'MANUAL' | 'AUTO_EXPIRED';

export type AuditActorType = 'ADMIN' | 'SYSTEM';
export type AuditAction =
  | 'REPORT_CREATE'
  | 'REPORT_RESOLVE'
  | 'SANCTION_APPLY'
  | 'SANCTION_LIFT'
  | 'COURSE_HIDE'
  | 'COMMENT_DELETE'
  | 'ACCOUNT_LOCK'
  | 'ACCOUNT_UNLOCK';

export type AuditObjectType = 'REPORT' | 'SANCTION' | 'COURSE' | 'COMMENT' | 'USER_ACCOUNT';

export interface ModerationUserRefDto {
  id: string;
  email?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
}

export interface ReportEvidenceDto {
  id: string;
  kind: EvidenceKind | string;
  content?: string | null;
  uploadKey?: string | null;
  url?: string | null;
}

export interface ReportDto {
  id: string;
  reportNumber?: string;
  source: ReportSource | 'AI' | 'AI_FINDING' | string;
  reporter?: ModerationUserRefDto | null;
  targetType: ReportTargetType | string;
  targetId: string;
  targetCourseId?: string;
  targetOwner?: ModerationUserRefDto | null;
  reasonCode?: string;
  reason?: string;
  description?: string | null;
  targetSnapshot?: string | null;
  status: ReportStatus | 'ACCEPTED' | 'REJECTED' | string;
  reporterUserId?: string | null;
  reporterName?: string | null;
  reporterEmail?: string | null;
  resolutionReason?: string | null;
  resolutionNote?: string | null;
  resolverUserId?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  evidence?: ReportEvidenceDto[];
  evidences?: ReportEvidenceDto[];
  aiScore?: number | null;
}

export interface ReportTargetContentDto {
  targetType: string;
  targetId: string;
  contentSnapshot: string;
  metadata?: Record<string, unknown> | null;
}

export interface SanctionDto {
  id: string;
  reportId?: string | null;
  type: SanctionType | string;
  sanctionType?: SanctionType | string;
  targetType: SanctionTargetType | string;
  targetId: string;
  subjectUserId?: string | null;
  reason: string;
  durationHours?: number | null;
  expiresAt?: string | null;
  status: SanctionStatus;
  isActive?: boolean;
  appliedByUserId: string;
  appliedAt: string;
  liftedAt?: string | null;
  liftedByUserId?: string | null;
  liftReason?: string | null;
  liftKind?: LiftKind | string | null;
}

export interface AuditLogDto {
  id: string;
  occurredAt: string;
  actorType: AuditActorType | string;
  actorUserId?: string | null;
  actorName?: string | null;
  action: AuditAction | string;
  objectType: AuditObjectType | string;
  objectId: string;
  objectLabel?: string | null;
  ipAddress?: string | null;
  reason?: string | null;
  note?: string | null;
  details?: string | null;
  metadata?: Record<string, unknown> | null;
  reportId?: string | null;
  sanctionId?: string | null;
}

export interface ModerationDashboardDto {
  pendingReportsCount?: number;
  pendingReports?: number;
  pendingAiFlagsCount?: number;
  pendingCourseReviewsCount?: number;
  pendingCourseReviews?: number;
  activeSanctionsCount?: number;
  lockedUsersCount?: number;
  lockedUsers?: Array<{
    id?: string;
    targetId?: string;
    subjectUserId?: string;
    email?: string | null;
    displayName?: string | null;
    type?: string;
    reason?: string | null;
    appliedAt?: string | null;
    expiresAt?: string | null;
  }>;
  hiddenCoursesCount?: number;
  hiddenCourses?: Array<{
    id?: string;
    targetId?: string;
    subjectUserId?: string;
    type?: string;
    reason?: string;
    appliedAt?: string;
    expiresAt?: string | null;
  }>;
  recentAuditLogs?: AuditLogDto[];
}

export interface CourseReviewQueueItemDto {
  courseId: string;
  name: string;
  description?: string | null;
  accessMode: string;
  publishStatus: 'PENDING_APPROVAL' | 'PUBLISHED' | 'REJECTED';
  owner: {
    id: string;
    displayName: string;
    avatarUrl?: string | null;
  };
  submittedForReviewAt?: string | null;
  rejectionReason?: string | null;
}

export interface PagedListResponse<T> {
  items: T[];
  totalCount?: number;
  page?: number;
  pageSize?: number;
  totalPages?: number;
  meta?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface CreateReportRequest {
  targetType: ReportTargetType;
  targetId: string;
  reasonCode: string;
  description?: string;
  evidenceUrls?: string[];
}

export interface SanctionRequestItem {
  sanctionType: SanctionType;
  targetId: string;
  reason: string;
  expiresAt?: string | null;
  confirm?: boolean;
}

export interface ResolveReportRequest {
  decision: 'ACCEPTED' | 'REJECTED';
  reason: string;
  sanctions?: SanctionRequestItem[];
  confirmPermanentDelete?: boolean;
}

export interface DirectSanctionRequest {
  type: SanctionType;
  targetType: SanctionTargetType;
  targetId: string;
  reason: string;
  durationDays?: number;
  durationHours?: number;
}

export interface LiftSanctionRequest {
  reason: string;
}
