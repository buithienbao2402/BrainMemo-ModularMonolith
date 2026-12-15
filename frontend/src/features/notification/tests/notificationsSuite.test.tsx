import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { describe, it, expect, beforeEach } from 'vitest';
import { setAccessToken } from '@/shared/api';
import '@/shared/i18n';
import { AppProviders } from '@/app/providers';
import { createAppQueryClient } from '@/app/queryClient';
import { appRoutes } from '@/app/router';
import { setMockPersonaCookie } from '../../../../mocks/handlers';
import { formatNotificationContent } from '../api/notificationApi';

function renderAppAt(initialPath: string) {
  const queryClient = createAppQueryClient({ disableRetry: true });
  const router = createMemoryRouter(appRoutes, {
    initialEntries: [initialPath],
  });

  return render(
    <AppProviders queryClient={queryClient}>
      <RouterProvider router={router} />
    </AppProviders>
  );
}

describe('SCR-NTF-01: Notification Suite', () => {
  beforeEach(() => {
    setMockPersonaCookie('user');
    setAccessToken('mock-access-token-user');
  });

  it('renders notifications list with tabs and header', async () => {
    renderAppAt('/notifications');

    await waitFor(() => {
      expect(screen.getByRole('heading', { level: 1, name: /^Thông báo$/i })).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: /^Tất cả$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Chưa đọc$/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đánh dấu tất cả đã đọc/i })).toBeInTheDocument();

    await waitFor(() => {
      const items = screen.getAllByTestId('notification-item');
      expect(items.length).toBeGreaterThan(0);
    });
  });

  it('allows filtering by unread notifications', async () => {
    const user = userEvent.setup();
    renderAppAt('/notifications');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Chưa đọc$/i })).toBeInTheDocument();
    });

    await user.click(screen.getByRole('button', { name: /^Chưa đọc$/i }));

    await waitFor(() => {
      const items = screen.getAllByTestId('notification-item');
      expect(items.length).toBeGreaterThan(0);
    });
  });

  it('allows marking single notification as read', async () => {
    const user = userEvent.setup();
    renderAppAt('/notifications');

    await waitFor(() => {
      const markButtons = screen.getAllByRole('button', { name: /Đánh dấu đã đọc/i });
      expect(markButtons.length).toBeGreaterThan(0);
    });

    const firstMarkButton = screen.getAllByRole('button', { name: /Đánh dấu đã đọc/i })[0]!;
    await user.click(firstMarkButton);
  });

  it('allows marking all notifications as read', async () => {
    const user = userEvent.setup();
    renderAppAt('/notifications');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Đánh dấu tất cả đã đọc/i })).toBeInTheDocument();
    });

    const markAllBtn = screen.getByRole('button', { name: /Đánh dấu tất cả đã đọc/i });
    await user.click(markAllBtn);
  });

  it('allows deleting a notification', async () => {
    const user = userEvent.setup();
    renderAppAt('/notifications');

    await waitFor(() => {
      const deleteButtons = screen.getAllByRole('button', { name: /Xóa thông báo/i });
      expect(deleteButtons.length).toBeGreaterThan(0);
    });

    const firstDeleteBtn = screen.getAllByRole('button', { name: /Xóa thông báo/i })[0]!;
    await user.click(firstDeleteBtn);
  });

  it('formats sanction and moderation report notifications clearly for comment and course targets', () => {
    const commentDeleted = formatNotificationContent({
      id: 'n1',
      type: 'SANCTION',
      payload: {
        subtype: 'COMMENT_DELETE',
        objectLabel: 'Bình luận spam',
        reason: 'Quảng cáo trái phép',
      },
      title: null,
      body: null,
      readAt: null,
      createdAt: '2026-12-07T05:00:00Z',
    });
    expect(commentDeleted.title).toContain('Bình luận của bạn');
    expect(commentDeleted.title).toContain('đã bị xóa');
    expect(commentDeleted.body).toContain('Quảng cáo trái phép');

    const courseHidden = formatNotificationContent({
      id: 'n2',
      type: 'SANCTION',
      payload: {
        subtype: 'COURSE_HIDE',
        objectLabel: 'React Pro',
        reason: 'Vi phạm bản quyền',
      },
      title: null,
      body: null,
      readAt: null,
      createdAt: '2026-12-07T05:00:00Z',
    });
    expect(courseHidden.title).toContain('Khóa học "React Pro" đã bị tạm ẩn');
    expect(courseHidden.body).toContain('Vi phạm bản quyền');

    const courseRestored = formatNotificationContent({
      id: 'n3',
      type: 'SANCTION',
      payload: {
        subtype: 'SANCTION_LIFTED',
        sanctionType: 'COURSE_HIDE',
        reason: 'Đã cập nhật nội dung',
      },
      title: null,
      body: null,
      readAt: null,
      createdAt: '2026-12-07T05:00:00Z',
    });
    expect(courseRestored.title).toContain('được khôi phục hiển thị');
    expect(courseRestored.body).toContain('Đã cập nhật nội dung');

    const newChapter = formatNotificationContent({
      id: 'n4',
      type: 'NEW_CHAPTER',
      payload: {
        courseId: 'c1',
        courseName: 'Lập trình C# nâng cao',
        chapterTitle: 'Bài 2: LINQ & Async',
        versionNo: 2,
      },
      title: null,
      body: null,
      readAt: null,
      createdAt: '2026-12-15T00:00:00Z',
    });
    expect(newChapter.title).toContain('Lập trình C# nâng cao');
    expect(newChapter.body).toContain('Bài 2: LINQ & Async');

    const enrollmentUpdated = formatNotificationContent({
      id: 'n5',
      type: 'ENROLLMENT',
      payload: {
        courseId: 'c1',
        courseName: 'Lập trình C# nâng cao',
        action: 'APPROVED',
      },
      title: null,
      body: null,
      readAt: null,
      createdAt: '2026-12-15T00:00:00Z',
    });
    expect(enrollmentUpdated.title).toContain('Lập trình C# nâng cao');
  });
});
