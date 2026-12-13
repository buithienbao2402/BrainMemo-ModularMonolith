import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  apiClient,
  queryKeys,
  unwrapApi,
  type components,
} from '@/shared/api';

export type CourseDto = components['schemas']['CourseDto'];
export type CourseUpsertRequest = components['schemas']['CourseUpsertRequest'];
export type CourseCard = components['schemas']['CourseCard'];
export type EnrollmentDto = components['schemas']['EnrollmentDto'];
export type PageMeta = components['schemas']['PageMeta'];

export interface ListCoursesResponse {
  items?: CourseCard[];
  meta?: PageMeta;
}

export type MyCoursesRelation = 'OWNED' | 'ENROLLED_ACTIVE';

/**
 * Fetch a single course by ID (FR-CRS-02).
 */
export function useCourseQuery(courseId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.courses.detail(courseId),
    queryFn: async (): Promise<CourseDto> => {
      return unwrapApi(
        apiClient.GET('/courses/{courseId}', {
          params: {
            path: { courseId },
          },
        })
      );
    },
    enabled: Boolean(courseId) && (options?.enabled ?? true),
  });
}

/**
 * Create a new course (FR-CRS-01).
 * Requires verified email.
 */
export function useCreateCourseMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: CourseUpsertRequest): Promise<CourseDto> => {
      return unwrapApi(apiClient.POST('/courses', { body }));
    },
    onSuccess: (newCourse) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all });
      if (newCourse.id) {
        queryClient.setQueryData(queryKeys.courses.detail(newCourse.id), newCourse);
      }
    },
  });
}

/**
 * Update an existing course (FR-CRS-03, 05, 06).
 */
export function useUpdateCourseMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: CourseUpsertRequest): Promise<CourseDto> => {
      return unwrapApi(
        apiClient.PATCH('/courses/{courseId}', {
          params: {
            path: { courseId },
          },
          body,
        })
      );
    },
    onSuccess: (updatedCourse) => {
      queryClient.setQueryData(queryKeys.courses.detail(courseId), updatedCourse);
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all });
    },
  });
}

/**
 * Soft delete a course (FR-CRS-04).
 */
export function useDeleteCourseMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (courseId: string): Promise<void> => {
      return unwrapApi(
        apiClient.DELETE('/courses/{courseId}', {
          params: {
            path: { courseId },
          },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all });
    },
  });
}

/**
 * Fetch courses created by or enrolled by the current user (FR-PRF-05, FR-CRS-03).
 */
export function useMyCoursesQuery(params: {
  relation: MyCoursesRelation;
  page?: number;
  pageSize?: number;
}) {
  const { relation, page = 1, pageSize = 12 } = params;

  return useQuery({
    queryKey: queryKeys.courses.myCourses({ relation, page, pageSize }),
    queryFn: async (): Promise<ListCoursesResponse> => {
      return unwrapApi(
        apiClient.GET('/me/courses', {
          params: {
            query: {
              relation,
              page,
              pageSize,
            },
          },
        })
      );
    },
  });
}

/**
 * Fetch pending course invitations for current user.
 */
export function useMyInvitationsQuery() {
  return useQuery({
    queryKey: queryKeys.courses.myInvitations(),
    queryFn: async (): Promise<CourseCard[]> => {
      return unwrapApi(apiClient.GET('/me/invitations'));
    },
  });
}

/**
 * Enroll in a course (FR-CRS-08, 10).
 * PUBLIC -> ACTIVE; PRIVATE -> PENDING_APPROVAL
 */
export function useEnrollMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<EnrollmentDto> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/enrollments', {
          params: {
            path: { courseId },
          },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.detail(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.myCourses() });
    },
  });
}

/**
 * Leave a course (FR-CRS-11).
 */
export function useLeaveCourseMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<void> => {
      return unwrapApi(
        apiClient.DELETE('/courses/{courseId}/enrollments/me', {
          params: {
            path: { courseId },
          },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.detail(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.myCourses() });
    },
  });
}

/**
 * Accept an invitation to join a course.
 */
export function useAcceptInvitationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (courseId: string): Promise<EnrollmentDto> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/invitations/accept', {
          params: {
            path: { courseId },
          },
        })
      );
    },
    onSuccess: (_, courseId) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.detail(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.myInvitations() });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.myCourses() });
    },
  });
}

/**
 * Nominate a course (FR-CRS-15).
 */
export function useNominateCourseMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<void> => {
      return unwrapApi(
        apiClient.PUT('/courses/{courseId}/nomination', {
          params: {
            path: { courseId },
          },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.detail(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.nominationsSummary(courseId) });
    },
  });
}

export interface NominationSummaryDto {
  nominationCount: number;
  hasNominated: boolean;
}

/**
 * Get nomination count and user status for a course (FR-CRS-15, 16).
 */
export function useNominationSummaryQuery(courseId: string) {
  return useQuery({
    queryKey: queryKeys.courses.nominationsSummary(courseId),
    queryFn: async (): Promise<NominationSummaryDto> => {
      return unwrapApi(
        apiClient.GET('/courses/{courseId}/nominations/summary' as any, {
          params: { path: { courseId } },
        })
      );
    },
    enabled: !!courseId,
  });
}

/**
 * Withdraw nomination for a course (FR-CRS-16).
 */
export function useWithdrawNominationMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<void> => {
      return unwrapApi(
        apiClient.DELETE('/courses/{courseId}/nomination', {
          params: {
            path: { courseId },
          },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.detail(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.nominationsSummary(courseId) });
    },
  });
}

export interface CourseOverviewStats {
  activeLearners: number;
  activeLearnersChangeWeekly: number;
  completedLearners: number;
  completionRatePercent: number;
  completionTargetPercent: number;
  totalChapters: number;
  publishedChapters: number;
  draftChapters: number;
  totalComments: number;
  newCommentsCount: number;
  avgResponseTimeHours: number;
  totalRatings: number;
  averageRating: number;
  fiveStarPercentage: number;
  totalRecommendations: number;
  systemRank: number;
}

export interface CourseRankingData {
  timeRange: 'THIS_WEEK' | 'THIS_MONTH' | 'ALL_TIME';
  byStudents: {
    rank: number;
    totalCourses: number;
    percentileTop: number;
    classSize: number;
  };
  byRecommendations: {
    rank: number;
    totalCourses: number;
    isTop3: boolean;
    totalRecommendations: number;
  };
  byRatings: {
    rank: number;
    totalCourses: number;
    percentileTop: number;
    ratingsCount: number;
    averageRating: number;
  };
}

export interface PendingSubmissionItem {
  id: string;
  studentName: string;
  studentInitials: string;
  avatarBgColor?: string;
  assignmentTitle: string;
  timeAgo: string;
}

export interface EnrollmentRequestItem {
  id: string;
  studentName: string;
  studentInitials: string;
  avatarBgColor?: string;
  studentRoleOrSchool: string;
  timeAgo: string;
}

export interface CourseReportItem {
  id: string;
  targetType: 'Khóa học' | 'Bình luận' | 'Bài học';
  excerpt: string;
  reason: string;
  reportedDate: string;
  status: 'Chờ xử lý' | 'Đã chấp nhận' | 'Đã từ chối';
}

export interface CourseOverviewData {
  course: CourseDto;
  stats: CourseOverviewStats;
  ranking: CourseRankingData;
  pendingSubmissions: PendingSubmissionItem[];
  pendingRequests: EnrollmentRequestItem[];
  reports: CourseReportItem[];
}

/**
 * Fetch course overview dashboard data for instructor (SCR-CRS-Overview).
 */
export function useCourseOverviewQuery(
  courseId: string,
  timeRange: 'THIS_WEEK' | 'THIS_MONTH' | 'ALL_TIME' = 'ALL_TIME',
  options?: { enabled?: boolean }
) {
  return useQuery({
    queryKey: queryKeys.courses.overview(courseId, timeRange),
    queryFn: async (): Promise<CourseOverviewData> => {
      try {
        const overview = await unwrapApi(
          apiClient.GET('/courses/{courseId}/overview' as any, {
            params: {
              path: { courseId },
              query: { timeRange },
            },
          } as any)
        ) as CourseOverviewData;

        if ((overview?.ranking?.byStudents?.totalCourses ?? 0) === 0) {
          try {
            const rankingRes = await unwrapApi(
              apiClient.GET('/courses/{courseId}/ranking' as any, {
                params: { path: { courseId } },
              } as any)
            ) as any;

            if (rankingRes) {
              const totalCourses = rankingRes.totalEligibleCourses ?? 0;
              const learnerRank = rankingRes.learnerRank ?? 0;
              const nominationRank = rankingRes.nominationRank ?? 0;
              const reviewRank = rankingRes.reviewRank ?? 0;
              const calcPct = (rank: number, total: number) =>
                rank > 0 && total > 0 ? Math.max(1, Math.round((rank / total) * 100)) : 0;

              overview.stats = {
                ...overview.stats,
                systemRank: learnerRank,
              };
              overview.ranking = {
                timeRange,
                byStudents: {
                  rank: learnerRank,
                  totalCourses,
                  percentileTop: calcPct(learnerRank, totalCourses),
                  classSize: overview.ranking?.byStudents?.classSize ?? rankingRes.learnerCount ?? 0,
                },
                byRecommendations: {
                  rank: nominationRank,
                  totalCourses,
                  isTop3: nominationRank > 0 && nominationRank <= 3,
                  totalRecommendations:
                    overview.ranking?.byRecommendations?.totalRecommendations ??
                    rankingRes.nominationCount ??
                    0,
                },
                byRatings: {
                  rank: reviewRank,
                  totalCourses,
                  percentileTop: calcPct(reviewRank, totalCourses),
                  ratingsCount:
                    overview.ranking?.byRatings?.ratingsCount ?? rankingRes.reviewCount ?? 0,
                  averageRating: overview.ranking?.byRatings?.averageRating ?? 0,
                },
              };
            }
          } catch {
            // Course may not be in discovery read-model yet
          }
        }

        if ((overview?.pendingRequests?.length ?? 0) === 0) {
          try {
            const pendingRes = await unwrapApi(
              (apiClient as any).GET('/courses/{courseId}/enrollment-requests', {
                params: {
                  path: { courseId },
                  query: { decision: 'PENDING', page: 1, pageSize: 10 },
                },
              })
            ) as any;
            if (pendingRes?.items?.length) {
              overview.pendingRequests = pendingRes.items.map((item: any) => ({
                id: item.id,
                studentName: item.user?.displayName || item.user?.email || 'Học viên',
                studentEmail: item.user?.email || '',
                studentInitials: (item.user?.displayName || item.user?.email || 'HV').slice(0, 2).toUpperCase(),
                requestedAt: item.requestedAt
                  ? new Date(item.requestedAt).toLocaleDateString('vi-VN')
                  : '',
              }));
            }
          } catch {
            // Ignore if enrollment requests not accessible
          }
        }

        if ((overview?.reports?.length ?? 0) === 0) {
          try {
            const reportsRes = await unwrapApi(
              apiClient.GET('/courses/{courseId}/reports' as any, {
                params: { path: { courseId } },
              } as any)
            ) as any[];
            if (Array.isArray(reportsRes) && reportsRes.length > 0) {
              overview.reports = reportsRes.map((r: any) => {
                const dateStr = r.createdAt
                  ? new Date(r.createdAt).toLocaleDateString('vi-VN')
                  : '';
                return {
                  id: r.id,
                  targetType: r.targetType === 'COMMENT' ? 'Bình luận' : 'Khóa học',
                  excerpt: r.description || r.reason || '',
                  reason: r.reason || '',
                  status: r.status || 'PENDING',
                  reportedDate: dateStr,
                  createdAt: dateStr,
                };
              });
            }
          } catch {
            // Ignore if reports not accessible
          }
        }

        try {
          const summaryRes = await unwrapApi(
            apiClient.GET('/courses/{courseId}/reviews/summary' as any, {
              params: { path: { courseId } },
            } as any)
          ) as any;
          if (summaryRes) {
            const totalReviews =
              summaryRes.totalReviews ??
              summaryRes.reviewCount ??
              overview.stats?.totalRatings ??
              0;
            const avgRating =
              summaryRes.averageRating ??
              summaryRes.avgRating ??
              overview.stats?.averageRating ??
              0;
            const dist = summaryRes.ratingDistribution ?? {};
            const fiveStarCount = Number(dist['5'] ?? dist[5] ?? 0);
            const fiveStarPct =
              totalReviews > 0 ? Math.round((fiveStarCount / totalReviews) * 100) : 0;

            overview.stats = {
              ...overview.stats,
              totalRatings: totalReviews,
              averageRating: avgRating,
              fiveStarPercentage:
                overview.stats?.fiveStarPercentage && overview.stats.fiveStarPercentage > 0
                  ? overview.stats.fiveStarPercentage
                  : fiveStarPct,
            };
            if (overview.ranking?.byRatings) {
              overview.ranking.byRatings = {
                ...overview.ranking.byRatings,
                ratingsCount: totalReviews,
                averageRating: avgRating,
              };
            }
          }
        } catch {
          // Ignore if review summary is unavailable
        }

        return overview;
      } catch (err) {
        // Fallback for real backend where /overview is not a standalone route,
        // but composed of GET /courses/{courseId} and GET /courses/{courseId}/stats
        const course = await unwrapApi(
          apiClient.GET('/courses/{courseId}', {
            params: { path: { courseId } },
          })
        );

        let stats: any = null;
        try {
          stats = await unwrapApi(
            apiClient.GET('/courses/{courseId}/stats' as any, {
              params: { path: { courseId } },
            } as any)
          );
        } catch {
          // ignore if stats fails (e.g. not owner)
        }

        let rankingRes: any = null;
        try {
          rankingRes = await unwrapApi(
            apiClient.GET('/courses/{courseId}/ranking' as any, {
              params: { path: { courseId } },
            } as any)
          );
        } catch {
          // Course may not be in discovery read-model yet (e.g. draft/private)
        }

        let reviewSummaryRes: any = null;
        try {
          reviewSummaryRes = await unwrapApi(
            apiClient.GET('/courses/{courseId}/reviews/summary' as any, {
              params: { path: { courseId } },
            } as any)
          );
        } catch {
          // Ignore if reviews summary fails
        }

        const totalCourses = rankingRes?.totalEligibleCourses ?? 0;
        const learnerRank = rankingRes?.learnerRank ?? 0;
        const nominationRank = rankingRes?.nominationRank ?? 0;
        const reviewRank = rankingRes?.reviewRank ?? 0;
        const calcPercentileTop = (rank: number, total: number) =>
          rank > 0 && total > 0 ? Math.max(1, Math.round((rank / total) * 100)) : 0;

        const courseObj = course as any;
        const totalRatings =
          reviewSummaryRes?.totalReviews ??
          reviewSummaryRes?.reviewCount ??
          courseObj?.ratingCount ??
          rankingRes?.reviewCount ??
          0;
        const averageRating =
          reviewSummaryRes?.averageRating ??
          reviewSummaryRes?.avgRating ??
          courseObj?.ratingAvg ??
          0;
        const dist = reviewSummaryRes?.ratingDistribution ?? {};
        const fiveStarCount = Number(dist['5'] ?? dist[5] ?? 0);
        const fiveStarPercentage =
          totalRatings > 0 ? Math.round((fiveStarCount / totalRatings) * 100) : 0;

        return {
          course,
          stats: {
            activeLearners: stats?.activeLearners ?? courseObj?.learnerCount ?? 0,
            activeLearnersChangeWeekly: 0,
            completedLearners: stats?.completedLearners ?? 0,
            completionRatePercent: stats?.completionRate ?? 0,
            completionTargetPercent: 0,
            totalChapters: stats?.chapterCount ?? courseObj?.chapterCount ?? 0,
            publishedChapters: stats?.chapterCount ?? courseObj?.chapterCount ?? 0,
            draftChapters: 0,
            totalComments: stats?.commentCount ?? 0,
            newCommentsCount: 0,
            avgResponseTimeHours: 0,
            totalRatings,
            averageRating,
            fiveStarPercentage,
            totalRecommendations: stats?.nominationCount ?? rankingRes?.nominationCount ?? 0,
            systemRank: learnerRank,
          },
          ranking: {
            timeRange,
            byStudents: {
              rank: learnerRank,
              totalCourses,
              percentileTop: calcPercentileTop(learnerRank, totalCourses),
              classSize: stats?.activeLearners ?? rankingRes?.learnerCount ?? courseObj?.learnerCount ?? 0,
            },
            byRecommendations: {
              rank: nominationRank,
              totalCourses,
              isTop3: nominationRank > 0 && nominationRank <= 3,
              totalRecommendations: stats?.nominationCount ?? rankingRes?.nominationCount ?? 0,
            },
            byRatings: {
              rank: reviewRank,
              totalCourses,
              percentileTop: calcPercentileTop(reviewRank, totalCourses),
              ratingsCount: totalRatings,
              averageRating,
            },
          },
          pendingSubmissions: [],
          pendingRequests: [],
          reports: [],
        };
      }
    },
    enabled: Boolean(courseId) && (options?.enabled ?? true),
  });
}

/**
 * List pending enrollment requests for a course owner (FR-CRS-13).
 */
export function usePendingEnrollmentRequestsQuery(courseId: string, enabled = true) {
  return useQuery({
    queryKey: ['courses', courseId, 'enrollment-requests', 'PENDING'],
    queryFn: async (): Promise<{
      items?: Array<{
        id: string;
        user?: { displayName?: string; email?: string | null };
        requestedAt?: string;
      }>;
    }> => {
      return unwrapApi(
        (apiClient as any).GET('/courses/{courseId}/enrollment-requests', {
          params: {
            path: { courseId },
            query: { decision: 'PENDING', page: 1, pageSize: 20 },
          },
        })
      );
    },
    enabled: enabled && Boolean(courseId),
  });
}

/**
 * Approve student enrollment request.
 */
export function useApproveEnrollmentRequestMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (requestId: string): Promise<void> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/enrollment-requests/{requestId}/decision', {
          params: {
            path: { courseId, requestId },
          },
          body: { decision: 'ACCEPTED' },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.overview(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.students(courseId) });
      queryClient.invalidateQueries({ queryKey: ['courses', courseId, 'enrollment-requests'] });
    },
  });
}

/**
 * Reject student enrollment request.
 */
export function useRejectEnrollmentRequestMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (requestId: string): Promise<void> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/enrollment-requests/{requestId}/decision', {
          params: {
            path: { courseId, requestId },
          },
          body: { decision: 'REJECTED' },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.overview(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.students(courseId) });
      queryClient.invalidateQueries({ queryKey: ['courses', courseId, 'enrollment-requests'] });
    },
  });
}

export interface ListEnrollmentsResponse {
  items?: EnrollmentDto[];
  meta?: PageMeta;
}

/**
 * List enrollments for a course with optional status filter (FR-CRS-12).
 */
export function useEnrollmentsQuery(
  courseId: string,
  params?: { status?: string; page?: number; pageSize?: number }
) {
  const { status, page = 1, pageSize = 20 } = params ?? {};

  return useQuery({
    queryKey: queryKeys.courses.students(courseId, status),
    queryFn: async (): Promise<ListEnrollmentsResponse> => {
      return unwrapApi(
        apiClient.GET('/courses/{courseId}/enrollments', {
          params: {
            path: { courseId },
            query: {
              ...(status ? { status: status as any } : {}),
              page,
              pageSize,
            },
          },
        })
      );
    },
    enabled: Boolean(courseId),
  });
}

/**
 * Invite a learner by email (FR-CRS-09).
 */
export function useInviteLearnerMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (email: string): Promise<EnrollmentDto> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/invitations', {
          params: {
            path: { courseId },
          },
          body: { email },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.students(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.overview(courseId) });
    },
  });
}

/**
 * Decide (accept / reject) an enrollment request for private course (FR-CRS-10).
 */
export function useDecideEnrollmentRequestMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      requestId,
      decision,
    }: {
      requestId: string;
      decision: 'ACCEPTED' | 'REJECTED';
    }): Promise<void> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/enrollment-requests/{requestId}/decision', {
          params: {
            path: { courseId, requestId },
          },
          body: { decision },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.students(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.overview(courseId) });
    },
  });
}

/**
 * Remove a learner from a course (FR-CRS-13).
 */
export function useRemoveLearnerMutation(courseId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (userId: string): Promise<void> => {
      return unwrapApi(
        apiClient.DELETE('/courses/{courseId}/enrollments/{userId}', {
          params: {
            path: { courseId, userId },
          },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.students(courseId) });
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.overview(courseId) });
    },
  });
}

export interface ChapterAccessDto {
  accessMode: 'PUBLIC' | 'PROTECTED';
  passcode?: string;
  passcodeVersion?: number;
}

/**
 * Get chapter access configuration (FR-CRS-07).
 */
export function useChapterAccessQuery(courseId: string, chapterId: string) {
  return useQuery({
    queryKey: queryKeys.content.chapterAccess(courseId, chapterId),
    queryFn: async (): Promise<ChapterAccessDto> => {
      const res = await unwrapApi(
        apiClient.GET('/courses/{courseId}/chapters/{chapterId}/access', {
          params: {
            path: { courseId, chapterId },
          },
        })
      );
      return res as unknown as ChapterAccessDto;
    },
    enabled: Boolean(courseId && chapterId),
  });
}

/**
 * Configure chapter access mode and passcode (FR-CRS-07).
 */
export function useSetChapterAccessMutation(courseId: string, chapterId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (body: {
      accessMode: 'PUBLIC' | 'PROTECTED';
      passcode?: string;
    }): Promise<void> => {
      return unwrapApi(
        apiClient.PUT('/courses/{courseId}/chapters/{chapterId}/access', {
          params: {
            path: { courseId, chapterId },
          },
          body: {
            accessMode: body.accessMode,
            passcode: body.passcode || '',
          },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.content.chapterAccess(courseId, chapterId),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.content.chapters(courseId),
      });
    },
  });
}

/**
 * Unlock a protected chapter using passcode (FR-CRS-07).
 */
export function useUnlockChapterMutation(courseId: string, chapterId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (passcode: string): Promise<void> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/chapters/{chapterId}/unlock', {
          params: {
            path: { courseId, chapterId },
          },
          body: { passcode },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.learning.chapter(courseId, chapterId),
      });
    },
  });
}

/**
 * Submit course for Admin publish approval (FR-CRS-17).
 */
export function useSubmitCourseReviewMutation(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<CourseDto> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/submit-review', {
          params: { path: { courseId } },
        })
      );
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.courses.detail(courseId), updated);
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all });
    },
  });
}

/**
 * Cancel pending publish review (FR-CRS-18).
 */
export function useCancelCourseReviewMutation(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<CourseDto> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/cancel-review', {
          params: { path: { courseId } },
        })
      );
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.courses.detail(courseId), updated);
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all });
    },
  });
}

/**
 * Unpublish a published course back to DRAFT (FR-CRS-19).
 */
export function useUnpublishCourseMutation(courseId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<CourseDto> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/unpublish', {
          params: { path: { courseId } },
        })
      );
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.courses.detail(courseId), updated);
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all });
    },
  });
}

export function useUnpublishAnyCourseMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (courseId: string): Promise<CourseDto> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/unpublish', {
          params: { path: { courseId } },
        })
      );
    },
    onSuccess: (updated, courseId) => {
      queryClient.setQueryData(queryKeys.courses.detail(courseId), updated);
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all });
    },
  });
}

export function useSubmitAnyCourseReviewMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (courseId: string): Promise<CourseDto> => {
      return unwrapApi(
        apiClient.POST('/courses/{courseId}/submit-review', {
          params: { path: { courseId } },
        })
      );
    },
    onSuccess: (updated, courseId) => {
      queryClient.setQueryData(queryKeys.courses.detail(courseId), updated);
      queryClient.invalidateQueries({ queryKey: queryKeys.courses.all });
    },
  });
}




