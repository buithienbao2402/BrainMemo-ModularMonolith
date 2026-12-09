import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearAccessToken, setAccessToken } from '@/shared/api';
import '@/shared/i18n';
import { AppProviders } from '@/app/providers';
import { createAppQueryClient } from '@/app/queryClient';
import { setMockPersonaCookie } from '../../../../mocks/handlers';
import { AiGenerateModal } from '../components/AiGenerateModal';
import { AdminSystemSettingsPage } from '../pages/AdminSystemSettingsPage';

afterEach(() => {
  clearAccessToken();
  document.cookie = 'bm_mock_persona=; max-age=0; path=/';
  window.localStorage.clear();
  window.sessionStorage.clear();
});

describe('S11 AI Features & Quota Management (SCR-AI-01, 02 + SCR-ADM-03)', () => {
  describe('SCR-AI-01 & SCR-AI-02: AiGenerateModal', () => {
    it('renders 2-column AI studio with chapter selector, tabs, and quota pill', async () => {
      setMockPersonaCookie('user');
      setAccessToken('mock-access-token-user');

      const queryClient = createAppQueryClient({ disableRetry: true });
      render(
        <AppProviders queryClient={queryClient}>
          <AiGenerateModal
            isOpen={true}
            onClose={() => {}}
            courseId="course-test-123"
            defaultTab="QUIZ"
            chapters={[
              { id: 'ch-1', title: 'Chương 1: Tổng quan', status: 'PUBLISHED', accessMode: 'PUBLIC', blockCount: 8 },
              { id: 'ch-2', title: 'Chương 2: Scope LEGB', status: 'DRAFT', accessMode: 'PROTECTED', blockCount: 12 },
            ]}
            currentChapterId="ch-1"
          />
        </AppProviders>
      );

      expect(screen.getByText('Tạo nội dung bằng AI')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Câu hỏi trắc nghiệm/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /Flashcard/i })).toBeInTheDocument();
      expect(screen.getByText('Chọn chương làm đầu vào')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('Tìm chương...')).toBeInTheDocument();

      await waitFor(() => {
        expect(screen.getByText(/Còn 18\/20 lượt hôm nay/i)).toBeInTheDocument();
      });

      expect(screen.getByText('1/2 đã chọn')).toBeInTheDocument();
      fireEvent.click(screen.getByText('Chương 2: Scope LEGB'));
      expect(screen.getByText('2/2 đã chọn')).toBeInTheDocument();
    });

    it('submits quiz prompt and displays BrainMemo AI response card with options & explanation', async () => {
      setMockPersonaCookie('user');
      setAccessToken('mock-access-token-user');
      const insertQuestionsSpy = vi.fn();

      const queryClient = createAppQueryClient({ disableRetry: true });
      render(
        <AppProviders queryClient={queryClient}>
          <AiGenerateModal
            isOpen={true}
            onClose={() => {}}
            courseId="course-test-123"
            defaultTab="QUIZ"
            chapters={[
              { id: 'ch-1', title: 'Chương 1: LEGB', status: 'PUBLISHED', accessMode: 'PUBLIC' },
            ]}
            currentChapterId="ch-1"
            onInsertQuestions={insertQuestionsSpy}
          />
        </AppProviders>
      );

      const textarea = screen.getByPlaceholderText(/Mô tả yêu cầu tạo câu hỏi/i);
      fireEvent.change(textarea, { target: { value: 'Tạo câu hỏi về LEGB trong Python' } });
      fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu/i }));

      await waitFor(() => {
        expect(screen.getByText('BrainMemo AI')).toBeInTheDocument();
        expect(screen.getByText(/Trong mô hình LEGB của Python/i)).toBeInTheDocument();
        expect(screen.getByText(/Đã lưu nháp vào Ngân hàng câu hỏi/i)).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Chèn tất cả vào chương/i }));
      expect(insertQuestionsSpy).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ questionId: 'q-mock-1' }),
        ])
      );
    });

    it('switches to Flashcard tab, submits prompt, and inserts flashcards into chapter', async () => {
      setMockPersonaCookie('user');
      setAccessToken('mock-access-token-user');
      const insertedSpy = vi.fn();

      const queryClient = createAppQueryClient({ disableRetry: true });
      render(
        <AppProviders queryClient={queryClient}>
          <AiGenerateModal
            isOpen={true}
            onClose={() => {}}
            courseId="course-test-123"
            defaultTab="FLASHCARD"
            chapters={[
              { id: 'ch-1', title: 'Chương 1: LEGB', status: 'PUBLISHED', accessMode: 'PUBLIC' },
            ]}
            currentChapterId="ch-1"
            onInsertFlashcards={insertedSpy}
          />
        </AppProviders>
      );

      const textarea = screen.getByPlaceholderText(/Mô tả yêu cầu tạo bộ Flashcard/i);
      fireEvent.change(textarea, { target: { value: 'Trích xuất thẻ ghi nhớ LEGB' } });
      fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu/i }));

      await waitFor(() => {
        expect(screen.getByText('Local Scope (L)')).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /Chèn vào chương/i }));
      expect(insertedSpy).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ front: 'Local Scope (L)' }),
        ])
      );
    });
  });

  describe('SCR-ADM-03: AdminSystemSettingsPage', () => {
    it('renders admin AI settings form with quota and provider selection', async () => {
      setMockPersonaCookie('admin');
      setAccessToken('mock-access-token-admin');

      const queryClient = createAppQueryClient({ disableRetry: true });
      render(
        <AppProviders queryClient={queryClient}>
          <AdminSystemSettingsPage />
        </AppProviders>
      );

      // Wait for settings to load
      await waitFor(() => {
        expect(screen.getByText(/Cấu hình hệ thống \(SCR-ADM-03\)/i)).toBeInTheDocument();
      });

      expect(screen.getByText(/Cấu hình Dịch vụ GenAI \(Quiz & Flashcard\)/i)).toBeInTheDocument();
      expect(screen.getByDisplayValue('20')).toBeInTheDocument();
      expect(screen.getByText(/Google Gemini API \(Mặc định\)/i)).toBeInTheDocument();

      // Update quota input and save
      const quotaInput = screen.getByDisplayValue('20');
      fireEvent.change(quotaInput, { target: { value: '35' } });
      expect(screen.getByDisplayValue('35')).toBeInTheDocument();

      const saveBtn = screen.getByRole('button', { name: /Lưu thay đổi/i });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(screen.getByText(/Cập nhật cấu hình hệ thống thành công!/i)).toBeInTheDocument();
      });
    });
  });
});
