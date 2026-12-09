import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, queryKeys, unwrapApi } from '@/shared/api';
import type {
  AuditLogDto,
  CourseReviewQueueItemDto,
  CreateReportRequest,
  DirectSanctionRequest,
  LiftSanctionRequest,
  ModerationDashboardDto,
  PagedListResponse,
  ReportDto,
  ReportTargetContentDto,
  ResolveReportRequest,
  SanctionDto,
} from '../types';

export const moderationQueryKeys = {
  all: ['moderation'] as const,
  reports: (params?: Record<string, unknown>) => ['moderation', 'reports', params ?? {}] as const,
  reportDetail: (id: string) => ['moderation', 'report', id] as const,
  targetContent: (id: string) => ['moderation', 'targetContent', id] as const,
  courseReports: (courseId: string) => ['moderation', 'courseReports', courseId] as const,
  sanctions: (params?: Record<string, unknown>) => ['moderation', 'sanctions', params ?? {}] as const,
  auditLogs: (params?: Record<string, unknown>) => ['moderation', 'auditLogs', params ?? {}] as const,
  courseReviews: (params?: Record<string, unknown>) => ['moderation', 'courseReviews', params ?? {}] as const,
  dashboard: () => ['moderation', 'dashboard'] as const,
};

export function useCreateReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateReportRequest): Promise<ReportDto> => {
      return unwrapApi(
        (apiClient as any).POST('/reports', {
          body: payload,
        }),
      );
    },
    onSuccess: (_, variables) => {
      if (variables.targetType === 'COURSE') {
        queryClient.invalidateQueries({
          queryKey: moderationQueryKeys.courseReports(variables.targetId),
        });
      }
      queryClient.invalidateQueries({ queryKey: moderationQueryKeys.all });
    },
  });
}

export function useCourseReports(courseId: string) {
  return useQuery({
    queryKey: moderationQueryKeys.courseReports(courseId),
    queryFn: async (): Promise<ReportDto[]> => {
      const res = await unwrapApi<ReportDto[] | PagedListResponse<ReportDto>>(
        (apiClient as any).GET('/courses/{courseId}/reports', {
          params: { path: { courseId } },
        }),
      );
      if (Array.isArray(res)) return res;
      return Array.isArray(res?.items) ? res.items : [];
    },
    enabled: Boolean(courseId),
  });
}

export function useAdminReports(params?: {
  status?: string;
  targetType?: string;
  source?: string;
  page?: number;
  pageSize?: number;
}) {
  return useQuery({
    queryKey: moderationQueryKeys.reports(params),
    queryFn: async (): Promise<PagedListResponse<ReportDto>> => {
      return unwrapApi(
        (apiClient as any).GET('/admin/reports', {
          params: { query: params },
        }),
      );
    },
  });
}

export function useAdminReport(id: string) {
  return useQuery({
    queryKey: moderationQueryKeys.reportDetail(id),
    queryFn: async (): Promise<ReportDto> => {
      return unwrapApi(
        (apiClient as any).GET('/admin/reports/{id}', {
          params: { path: { id } },
        }),
      );
    },
    enabled: Boolean(id),
  });
}

export function useReportTargetContent(id: string) {
  return useQuery({
    queryKey: moderationQueryKeys.targetContent(id),
    queryFn: async (): Promise<ReportTargetContentDto> => {
      return unwrapApi(
        (apiClient as any).GET('/admin/reports/{id}/target-content', {
          params: { path: { id } },
        }),
      );
    },
    enabled: Boolean(id),
    retry: false,
  });
}

export function useResolveReport(reportId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: ResolveReportRequest): Promise<ReportDto> => {
      return unwrapApi(
        (apiClient as any).POST('/admin/reports/{id}/resolve', {
          params: { path: { id: reportId } },
          body: payload,
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: moderationQueryKeys.all });
    },
  });
}

export function useResolveReportById() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ reportId, payload }: { reportId: string; payload: ResolveReportRequest }): Promise<ReportDto> => {
      return unwrapApi(
        (apiClient as any).POST('/admin/reports/{id}/resolve', {
          params: { path: { id: reportId } },
          body: payload,
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: moderationQueryKeys.all });
    },
  });
}

function normalizeSanctionType(raw?: string | null): string {
  const value = (raw ?? '').trim().toUpperCase();
  switch (value) {
    case 'COMMENTDELETE':
    case 'COMMENT_DELETE':
      return 'COMMENT_DELETE';
    case 'COURSEHIDE':
    case 'COURSE_HIDE':
      return 'COURSE_HIDE';
    case 'ACCOUNTLOCKTEMPORARY':
    case 'ACCOUNT_LOCK_TEMPORARY':
      return 'ACCOUNT_LOCK_TEMPORARY';
    case 'ACCOUNTLOCKPERMANENT':
    case 'ACCOUNT_LOCK_PERMANENT':
      return 'ACCOUNT_LOCK_PERMANENT';
    case 'COURSEPERMANENTDELETE':
    case 'COURSE_PERMANENT_DELETE':
      return 'COURSE_PERMANENT_DELETE';
    default:
      return value || 'COMMENT_DELETE';
  }
}

function normalizeSanctionStatus(raw: Record<string, unknown>): 'ACTIVE' | 'LIFTED' | 'EXPIRED' {
  const statusRaw = typeof raw.status === 'string' ? raw.status.trim().toUpperCase() : '';
  if (statusRaw === 'ACTIVE' || statusRaw === 'LIFTED' || statusRaw === 'EXPIRED') {
    return statusRaw;
  }
  if (raw.liftedAt) {
    return 'LIFTED';
  }
  if (typeof raw.expiresAt === 'string') {
    const expMs = Date.parse(raw.expiresAt);
    if (!Number.isNaN(expMs) && expMs <= Date.now()) {
      return 'EXPIRED';
    }
  }
  return raw.isActive === false ? 'LIFTED' : 'ACTIVE';
}

function normalizeSanctionDto(raw: Record<string, unknown>): SanctionDto {
  const normalizedType = normalizeSanctionType(
    (typeof raw.type === 'string' ? raw.type : undefined) ??
      (typeof raw.sanctionType === 'string' ? raw.sanctionType : undefined),
  );
  const rawTargetType = typeof raw.targetType === 'string' ? raw.targetType.trim().toUpperCase() : 'USER';

  return {
    id: String(raw.id ?? ''),
    reportId: typeof raw.reportId === 'string' ? raw.reportId : null,
    type: normalizedType,
    sanctionType: normalizedType,
    targetType: rawTargetType,
    targetId: String(raw.targetId ?? ''),
    subjectUserId: typeof raw.subjectUserId === 'string' ? raw.subjectUserId : null,
    reason: typeof raw.reason === 'string' ? raw.reason : '',
    durationHours: typeof raw.durationHours === 'number' ? raw.durationHours : null,
    expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : null,
    status: normalizeSanctionStatus(raw),
    isActive: typeof raw.isActive === 'boolean' ? raw.isActive : normalizeSanctionStatus(raw) === 'ACTIVE',
    appliedByUserId: typeof raw.appliedByUserId === 'string' ? raw.appliedByUserId : '',
    appliedAt: typeof raw.appliedAt === 'string' ? raw.appliedAt : '',
    liftedAt: typeof raw.liftedAt === 'string' ? raw.liftedAt : null,
    liftedByUserId: typeof raw.liftedByUserId === 'string' ? raw.liftedByUserId : null,
    liftReason: typeof raw.liftReason === 'string' ? raw.liftReason : null,
    liftKind: typeof raw.liftKind === 'string' ? raw.liftKind : null,
  };
}

export function useAdminSanctions(params?: {
  activeOnly?: boolean;
  targetType?: string;
  page?: number;
  pageSize?: number;
}) {
  return useQuery({
    queryKey: moderationQueryKeys.sanctions(params),
    queryFn: async (): Promise<PagedListResponse<SanctionDto>> => {
      const query: Record<string, unknown> = {
        page: params?.page,
        pageSize: params?.pageSize,
      };
      if (params?.activeOnly) {
        query.active = true;
      }
      if (params?.targetType) {
        query.targetType = params.targetType === 'ACCOUNT' ? 'USER' : params.targetType;
      }

      const rawRes = await unwrapApi<PagedListResponse<Record<string, unknown>>>(
        (apiClient as any).GET('/admin/sanctions', {
          params: { query },
        }),
      );
      const items = (rawRes?.items ?? []).map(normalizeSanctionDto);
      return {
        items,
        totalCount: rawRes?.totalCount ?? rawRes?.meta?.total ?? items.length,
        page: rawRes?.page ?? rawRes?.meta?.page ?? params?.page ?? 1,
        pageSize: rawRes?.pageSize ?? rawRes?.meta?.pageSize ?? params?.pageSize ?? 15,
        totalPages: rawRes?.totalPages ?? rawRes?.meta?.totalPages ?? 1,
        meta: rawRes?.meta,
      };
    },
  });
}

export function useApplySanction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: DirectSanctionRequest): Promise<SanctionDto> => {
      const expiresAt =
        payload.durationDays && payload.durationDays > 0
          ? new Date(Date.now() + payload.durationDays * 86_400_000).toISOString()
          : payload.durationHours && payload.durationHours > 0
            ? new Date(Date.now() + payload.durationHours * 3_600_000).toISOString()
            : null;

      return unwrapApi(
        (apiClient as any).POST('/admin/sanctions', {
          body: {
            sanctionType: payload.type,
            type: payload.type,
            targetType: payload.targetType,
            targetId: payload.targetId,
            reason: payload.reason,
            expiresAt,
            durationDays: payload.durationDays,
            confirm: payload.type === 'COURSE_PERMANENT_DELETE' ? true : undefined,
          },
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: moderationQueryKeys.all });
    },
  });
}

export function useLiftSanction(sanctionId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: LiftSanctionRequest): Promise<SanctionDto> => {
      return unwrapApi(
        (apiClient as any).POST('/admin/sanctions/{id}/lift', {
          params: { path: { id: sanctionId } },
          body: payload,
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: moderationQueryKeys.all });
    },
  });
}

export function useAdminAuditLogs(params?: {
  action?: string;
  objectType?: string;
  actorUserId?: string;
  actorType?: string;
  q?: string;
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
}) {
  return useQuery({
    queryKey: moderationQueryKeys.auditLogs(params),
    queryFn: async (): Promise<PagedListResponse<AuditLogDto>> => {
      return unwrapApi(
        (apiClient as any).GET('/admin/audit-logs', {
          params: { query: params },
        }),
      );
    },
  });
}

export function useModerationDashboard() {
  return useQuery({
    queryKey: moderationQueryKeys.dashboard(),
    queryFn: async (): Promise<ModerationDashboardDto> => {
      return unwrapApi((apiClient as any).GET('/admin/dashboard'));
    },
  });
}

export function useAdminCourseReviewQueue(params?: {
  status?: string;
  page?: number;
  pageSize?: number;
}) {
  return useQuery({
    queryKey: moderationQueryKeys.courseReviews(params),
    queryFn: async (): Promise<PagedListResponse<CourseReviewQueueItemDto>> => {
      return unwrapApi(
        (apiClient as any).GET('/admin/courses/review-queue', {
          params: { query: params },
        }),
      );
    },
  });
}

function invalidateCoursePublishQueries(queryClient: ReturnType<typeof useQueryClient>) {
  queryClient.invalidateQueries({ queryKey: moderationQueryKeys.all });
  queryClient.invalidateQueries({ queryKey: queryKeys.discovery.all });
  queryClient.invalidateQueries({ queryKey: queryKeys.courses.all });
}

export function useApproveCoursePublish() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (courseId: string): Promise<void> => {
      return unwrapApi(
        (apiClient as any).POST('/admin/courses/{courseId}/approve', {
          params: { path: { courseId } },
        }),
      );
    },
    onSuccess: () => {
      invalidateCoursePublishQueries(queryClient);
    },
  });
}

export function useRejectCoursePublish() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ courseId, reason }: { courseId: string; reason: string }): Promise<void> => {
      return unwrapApi(
        (apiClient as any).POST('/admin/courses/{courseId}/reject', {
          params: { path: { courseId } },
          body: { reason },
        }),
      );
    },
    onSuccess: () => {
      invalidateCoursePublishQueries(queryClient);
    },
  });
}

export function useUnpublishCoursePublish() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (courseId: string): Promise<void> => {
      return unwrapApi(
        (apiClient as any).POST('/admin/courses/{courseId}/unpublish', {
          params: { path: { courseId } },
        }),
      );
    },
    onSuccess: () => {
      invalidateCoursePublishQueries(queryClient);
    },
  });
}
