import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrapApi } from '@/shared/api';
import type {
  AdminLockUserRequest,
  AdminUnlockUserRequest,
  AdminUserListResponse,
  CreateAnnouncementRequest,
} from '../types';

export const adminQueryKeys = {
  all: ['admin'] as const,
  users: (params?: Record<string, unknown>) => ['admin', 'users', params ?? {}] as const,
  announcements: () => ['admin', 'announcements'] as const,
};

export function useAdminUsers(params?: {
  search?: string;
  status?: string;
  role?: string;
  page?: number;
  pageSize?: number;
}) {
  return useQuery({
    queryKey: adminQueryKeys.users(params),
    queryFn: async (): Promise<AdminUserListResponse> => {
      return unwrapApi(
        (apiClient as any).GET('/admin/users', {
          params: {
            query: {
              q: params?.search,
              status: params?.status,
              role: params?.role,
              page: params?.page,
              pageSize: params?.pageSize,
            },
          },
        }),
      );
    },
  });
}

export function useGrantAdmin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string): Promise<void> => {
      return unwrapApi(
        (apiClient as any).PUT('/admin/users/{userId}/admin-role', {
          params: { path: { userId } },
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
  });
}

export function useRevokeAdmin() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (userId: string): Promise<void> => {
      return unwrapApi(
        (apiClient as any).DELETE('/admin/users/{userId}/admin-role', {
          params: { path: { userId } },
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
  });
}

export function useLockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, ...payload }: AdminLockUserRequest & { userId: string }): Promise<void> => {
      return unwrapApi(
        (apiClient as any).PUT('/admin/users/{userId}/lock', {
          params: { path: { userId } },
          body: payload,
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
  });
}

export function useUnlockUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, ...payload }: AdminUnlockUserRequest & { userId: string }): Promise<void> => {
      return unwrapApi(
        (apiClient as any).PUT('/admin/users/{userId}/unlock', {
          params: { path: { userId } },
          body: payload,
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.all });
      queryClient.invalidateQueries({ queryKey: ['moderation'] });
    },
  });
}

export function useCreateAnnouncement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (payload: CreateAnnouncementRequest): Promise<{ id: string }> => {
      return unwrapApi(
        (apiClient as any).POST('/admin/announcements', {
          body: payload,
        }),
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.announcements() });
    },
  });
}
