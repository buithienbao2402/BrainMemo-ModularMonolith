import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrapApi } from '@/shared/api';
import { queryKeys } from '@/shared/api/queryKeys';

export interface PageMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export type NotificationType =
  | 'ENROLLMENT_INVITE_JOIN'
  | 'ENROLLMENT'
  | 'COMMENT'
  | 'GRADE_FEEDBACK'
  | 'NEW_CHAPTER'
  | 'REPORT_RESULT'
  | 'SANCTION'
  | 'SYSTEM_ANNOUNCEMENT';

export interface NotificationDto {
  id: string;
  type: NotificationType;
  payload?: Record<string, any>;
  title: string | null;
  body: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface ListNotificationsParams {
  unreadOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export interface NotificationListResponse {
  items: NotificationDto[];
  meta: PageMeta;
}

/**
 * Formats a concrete Vietnamese title and body from notification type and payload
 * when the backend does not supply announcement title/body.
 */
export function formatNotificationContent(dto: NotificationDto): { title: string; body: string } {
  const payload = dto.payload ?? {};
  const explicitTitle = dto.title?.trim();
  const explicitBody = dto.body?.trim();

  if (explicitTitle) {
    return {
      title: explicitTitle,
      body: explicitBody || '',
    };
  }

  const courseName = typeof payload.courseName === 'string' ? payload.courseName.trim() : '';

  switch (dto.type) {
    case 'REPORT_RESULT': {
      if (payload.subtype === 'ACCOUNT_VERIFICATION_REQUIRED') {
        return {
          title: 'Cần xác thực tài khoản',
          body: 'Vui lòng kiểm tra email để xác thực tài khoản và sử dụng đầy đủ tính năng.',
        };
      }
      if (payload.subtype === 'ACCOUNT_VERIFIED') {
        return {
          title: 'Xác thực tài khoản thành công',
          body: 'Tài khoản của bạn đã được xác minh email thành công.',
        };
      }
      if (payload.subtype === 'COURSE_APPROVED') {
        return {
          title: courseName
            ? `Khóa học "${courseName}" đã được phê duyệt`
            : 'Khóa học của bạn đã được phê duyệt',
          body: 'Khóa học đã sẵn sàng hiển thị và tiếp nhận học viên.',
        };
      }
      if (payload.subtype === 'COURSE_REJECTED') {
        const reason = typeof payload.rejectionReason === 'string' ? payload.rejectionReason.trim() : '';
        return {
          title: courseName
            ? `Khóa học "${courseName}" chưa được phê duyệt`
            : 'Khóa học của bạn bị từ chối phê duyệt',
          body: reason ? `Lý do: ${reason}` : 'Vui lòng kiểm tra lại nội dung khóa học và gửi duyệt lại.',
        };
      }
      if (payload.subtype === 'REPORT_ACCEPTED') {
        const reason = typeof payload.reason === 'string' ? payload.reason.trim() : '';
        return {
          title: 'Báo cáo vi phạm của bạn đã được chấp nhận',
          body: reason ? `Kết quả xử lý: ${reason}` : 'Cảm ơn bạn đã góp phần giữ gìn cộng đồng BrainMemo.',
        };
      }
      if (payload.subtype === 'REPORT_REJECTED') {
        const reason = typeof payload.reason === 'string' ? payload.reason.trim() : '';
        return {
          title: 'Báo cáo vi phạm của bạn không được chấp nhận',
          body: reason ? `Lý do: ${reason}` : 'Nội dung được báo cáo chưa đủ căn cứ vi phạm.',
        };
      }
      return {
        title: 'Kết quả xử lý báo cáo / kiểm duyệt',
        body: explicitBody || (typeof payload.reason === 'string' ? payload.reason : ''),
      };
    }

    case 'COMMENT': {
      const preview = typeof payload.contentPreview === 'string' ? payload.contentPreview.trim() : '';
      if (payload.subtype === 'COMMENT_REPLY') {
        return {
          title: courseName
            ? `Có phản hồi mới về bình luận của bạn trong khóa học "${courseName}"`
            : 'Có phản hồi mới về bình luận của bạn',
          body: preview ? `"${preview}"` : 'Ai đó vừa trả lời bình luận của bạn.',
        };
      }
      return {
        title: courseName
          ? `Có bình luận mới trong khóa học "${courseName}"`
          : 'Có bình luận mới trong khóa học của bạn',
        body: preview ? `"${preview}"` : 'Có thảo luận mới trong bài học.',
      };
    }

    case 'ENROLLMENT_INVITE_JOIN':
      return {
        title: courseName
          ? `Bạn được mời tham gia khóa học "${courseName}"`
          : 'Bạn nhận được lời mời tham gia khóa học',
        body: 'Nhấn để xem chi tiết và xác nhận lời mời tham gia.',
      };

    case 'ENROLLMENT': {
      const action = typeof payload.action === 'string' ? payload.action.toUpperCase() : '';
      const courseSuffix = courseName ? ` "${courseName}"` : '';
      switch (action) {
        case 'REQUEST_CREATED':
          return {
            title: courseName
              ? `Có yêu cầu tham gia khóa học "${courseName}"`
              : 'Có yêu cầu tham gia khóa học mới',
            body: `Một học viên vừa gửi yêu cầu tham gia khóa học${courseSuffix} của bạn.`,
          };
        case 'APPROVED':
          return {
            title: courseName
              ? `Yêu cầu tham gia khóa học "${courseName}" đã được chấp nhận`
              : 'Yêu cầu tham gia khóa học đã được chấp nhận',
            body: `Bạn đã có thể truy cập và học nội dung khóa học${courseSuffix}.`,
          };
        case 'REJECTED':
          return {
            title: courseName
              ? `Yêu cầu tham gia khóa học "${courseName}" bị từ chối`
              : 'Yêu cầu tham gia khóa học bị từ chối',
            body: `Giảng viên chưa phê duyệt yêu cầu tham gia khóa học${courseSuffix} của bạn.`,
          };
        case 'JOINED':
        case 'ENROLLED':
          return {
            title: courseName
              ? `Có học viên mới tham gia khóa học "${courseName}"`
              : 'Có học viên mới tham gia khóa học',
            body: `Một học viên vừa đăng ký vào khóa học${courseSuffix} của bạn.`,
          };
        case 'LEFT':
          return {
            title: courseName
              ? `Học viên đã rời khỏi khóa học "${courseName}"`
              : 'Học viên đã rời khỏi khóa học',
            body: `Một học viên vừa rời khỏi khóa học${courseSuffix} của bạn.`,
          };
        case 'REMOVED':
          return {
            title: courseName
              ? `Bạn đã bị xóa khỏi khóa học "${courseName}"`
              : 'Bạn đã bị xóa khỏi khóa học',
            body: `Quyền truy cập khóa học${courseSuffix} của bạn đã được cập nhật.`,
          };
        default:
          return {
            title: courseName
              ? `Cập nhật trạng thái ghi danh khóa học "${courseName}"`
              : 'Cập nhật trạng thái ghi danh khóa học',
            body:
              explicitBody ||
              (courseName
                ? `Trạng thái ghi danh của bạn tại khóa học "${courseName}" vừa được cập nhật.`
                : ''),
          };
      }
    }

    case 'NEW_CHAPTER': {
      const versionNo = payload.versionNo ? ` (Phiên bản ${payload.versionNo})` : '';
      const chapterTitle =
        typeof payload.chapterTitle === 'string' ? payload.chapterTitle.trim() : '';
      return {
        title: courseName
          ? `Khóa học "${courseName}" có chương học mới${versionNo}`
          : `Chương học mới đã được phát hành${versionNo}`,
        body: chapterTitle
          ? `Chương "${chapterTitle}"${courseName ? ` trong khóa học "${courseName}"` : ''} vừa được phát hành.`
          : courseName
          ? `Khóa học "${courseName}" vừa cập nhật nội dung mới.`
          : 'Khóa học bạn đang theo dõi vừa cập nhật nội dung mới.',
      };
    }

    case 'GRADE_FEEDBACK':
      return {
        title: courseName
          ? `Bài làm trong khóa học "${courseName}" đã được chấm điểm`
          : 'Bài làm của bạn đã được chấm điểm',
        body:
          (typeof payload.feedback === 'string' && payload.feedback.trim()) ||
          'Nhấn để xem kết quả và nhận xét từ giảng viên.',
      };

    case 'SANCTION': {
      const subtype = String(payload.subtype || payload.sanctionType || '').toUpperCase();
      const sanctionType = String(payload.sanctionType || subtype).toUpperCase();
      const reason =
        (typeof payload.reason === 'string' && payload.reason.trim()) ||
        (typeof payload.lockReason === 'string' && payload.lockReason.trim()) ||
        '';
      const label = typeof payload.objectLabel === 'string' ? payload.objectLabel.trim() : '';

      if (subtype === 'SANCTION_LIFTED') {
        const targetLabel = label || courseName;
        if (sanctionType === 'COURSE_HIDE') {
          return {
            title: targetLabel
              ? `Khóa học "${targetLabel}" đã được khôi phục hiển thị`
              : 'Khóa học của bạn đã được khôi phục hiển thị',
            body: reason ? `Lý do: ${reason}` : 'Chế tài tạm ẩn khóa học đã được quản trị viên gỡ bỏ.',
          };
        }
        if (sanctionType === 'COMMENT_DELETE') {
          return {
            title: 'Bình luận của bạn đã được khôi phục',
            body: reason ? `Lý do: ${reason}` : 'Bình luận của bạn đã được hiển thị trở lại.',
          };
        }
        return {
          title: 'Chế tài kỷ luật đã được gỡ bỏ',
          body: reason ? `Lý do: ${reason}` : 'Trạng thái của bạn đã được khôi phục bình thường.',
        };
      }

      if (subtype === 'COMMENT_DELETE') {
        const excerpt = label ? ` ("${label}")` : '';
        return {
          title: `Bình luận của bạn${excerpt} đã bị xóa do vi phạm`,
          body: reason ? `Lý do: ${reason}` : 'Quản trị viên đã áp dụng chế tài xóa bình luận của bạn.',
        };
      }

      if (subtype === 'COURSE_HIDE') {
        return {
          title: label
            ? `Khóa học "${label}" đã bị tạm ẩn do vi phạm`
            : 'Khóa học của bạn đã bị tạm ẩn do vi phạm',
          body: reason ? `Lý do: ${reason}` : 'Quản trị viên đã tạm ẩn khóa học khỏi hệ thống.',
        };
      }

      if (subtype === 'COURSE_PERMANENT_DELETE') {
        return {
          title: label
            ? `Khóa học "${label}" đã bị xóa vĩnh viễn do vi phạm`
            : 'Khóa học của bạn đã bị xóa vĩnh viễn do vi phạm',
          body: reason ? `Lý do: ${reason}` : 'Quản trị viên đã xóa vĩnh viễn khóa học vi phạm nghiêm trọng.',
        };
      }

      return {
        title: 'Thông báo xử lý vi phạm tài khoản',
        body: reason || 'Tài khoản của bạn vừa có cập nhật về trạng thái xử lý vi phạm.',
      };
    }

    case 'SYSTEM_ANNOUNCEMENT':
    default:
      return {
        title: 'Thông báo từ hệ thống',
        body: explicitBody || '',
      };
  }
}

/**
 * List paginated notifications (SCR-NTF-01).
 */
export function useNotificationsQuery(params: ListNotificationsParams = {}) {
  const { unreadOnly = false, page = 1, pageSize = 10 } = params;

  return useQuery({
    queryKey: queryKeys.notifications.list({ unreadOnly, page, pageSize }),
    queryFn: async (): Promise<NotificationListResponse> => {
      const res = await unwrapApi(
        apiClient.GET('/notifications', {
          params: {
            query: {
              unreadOnly,
              page,
              pageSize,
            },
          },
        })
      );
      return (res as any) || { items: [], meta: { page, pageSize, totalItems: 0, totalPages: 1 } };
    },
  });
}

/**
 * Get count of unread notifications.
 */
export function useUnreadCountQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.notifications.unreadCount(),
    queryFn: async (): Promise<{ count: number }> => {
      const res = await unwrapApi(apiClient.GET('/notifications/unread-count'));
      return { count: (res as any)?.count ?? 0 };
    },
    enabled,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });
}

/**
 * Mark a single notification as read (FR-NTF-05).
 */
export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      return unwrapApi(
        apiClient.POST('/notifications/{id}/read', {
          params: { path: { id } },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

/**
 * Mark all notifications as read.
 */
export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (): Promise<void> => {
      return unwrapApi(apiClient.POST('/notifications/read-all'));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}

/**
 * Soft delete a notification (FR-NTF-06).
 */
export function useDeleteNotificationMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string): Promise<void> => {
      return unwrapApi(
        apiClient.DELETE('/notifications/{id}', {
          params: { path: { id } },
        })
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    },
  });
}
