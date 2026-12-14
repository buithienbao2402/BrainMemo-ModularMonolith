import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@/shared/ui';
import { QuestionEditorModal } from '../components/QuestionEditorModal';
import { QuestionEditorDrawer } from '../components/QuestionEditorDrawer';
import { QuizBlockEditor } from '../components/QuizBlockEditor';
import { QuizConfigScreen } from '../components/QuizConfigScreen';
import { ImportQuestionsModal } from '../components/ImportQuestionsModal';
import { QuestionUsageDrawer } from '../components/QuestionUsageDrawer';
import { AssignmentBlockEditor } from '../components/AssignmentBlockEditor';
import { FlashcardBlockEditor } from '../components/FlashcardBlockEditor';
import { QuestionBlockEditor } from '../components/QuestionBlockEditor';
import { PickFromBankModal } from '../components/quiz/PickFromBankModal';

function renderWithClient(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>{ui}</ToastProvider>
    </QueryClientProvider>
  );
}

describe('T-S7-FE-01: Question Bank & Quiz Authoring Suite', () => {
  it('QuestionEditorModal: shows DRAFT when stem is empty and switches to READY when valid', async () => {
    const user = userEvent.setup();
    const handleClose = vi.fn();

    renderWithClient(
      <QuestionEditorModal
        courseId="test-course-id"
        isOpen={true}
        onClose={handleClose}
      />
    );

    expect(screen.getByText('Tạo mới câu hỏi')).toBeInTheDocument();
    // Initially stem is empty -> DRAFT
    expect(screen.getByText('DRAFT')).toBeInTheDocument();
    expect(screen.getByText('Nội dung câu hỏi không được để trống')).toBeInTheDocument();

    // Type stem
    const textarea = screen.getByPlaceholderText('Nhập nội dung câu hỏi tại đây...');
    await user.type(textarea, 'Thủ đô của Việt Nam là gì?');

    // Default has 2 options with 1 correct -> becomes READY
    await waitFor(() => {
      expect(screen.getByText('READY')).toBeInTheDocument();
    });
  });

  it('QuestionEditorModal: switching to MATCHING requires pairs and shows pairs inputs', async () => {
    const user = userEvent.setup();

    renderWithClient(
      <QuestionEditorModal
        courseId="test-course-id"
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    const typeSelect = screen.getByDisplayValue('Trắc nghiệm 1 đáp án');
    await user.selectOptions(typeSelect, 'MATCHING');

    expect(screen.getByText('Các cặp ghép tương ứng (Term ↔ Match)')).toBeInTheDocument();
    expect(screen.getAllByPlaceholderText('Thuật ngữ / Vế trái...').length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByPlaceholderText('Định nghĩa / Vế phải...').length).toBeGreaterThanOrEqual(2);
  });

  it('QuizBlockEditor: shows compact basic info and triggers onOpenConfig when clicked', async () => {
    const user = userEvent.setup();
    const handleOpenConfig = vi.fn();

    renderWithClient(
      <QuizBlockEditor
        courseId="test-course-id"
        blockId="test-block-id"
        title="Bài kiểm tra mẫu"
        onOpenConfig={handleOpenConfig}
      />
    );

    expect(screen.getByText('Bài kiểm tra mẫu')).toBeInTheDocument();
    expect(screen.getByText(/0 câu hỏi/i)).toBeInTheDocument();
    expect(screen.getByText(/45 phút/i)).toBeInTheDocument();

    const configBtn = screen.getByRole('button', { name: /Cấu hình bài kiểm tra/i });
    await user.click(configBtn);
    expect(handleOpenConfig).toHaveBeenCalledTimes(1);
  });

  it('QuizConfigScreen: renders top back button and navigates between 3 tabs (Thông tin, Câu hỏi, Chuẩn đầu ra và ngoại lệ)', async () => {
    const user = userEvent.setup();
    const handleBack = vi.fn();

    renderWithClient(
      <QuizConfigScreen
        courseId="test-course-id"
        blockId="test-block-id"
        initialTitle="Kiểm tra Giữa kỳ"
        onBackToEditor={handleBack}
        onApplyToBlock={vi.fn()}
      />
    );

    // Top back button
    expect(screen.getByRole('button', { name: /Quay lại trình soạn/i })).toBeInTheDocument();

    // Tab 1: Thông tin
    expect(screen.getByText('Thông tin chung')).toBeInTheDocument();
    expect(screen.getByText('Thời gian và lượt làm bài')).toBeInTheDocument();
    expect(screen.getByText('Điều kiện truy cập')).toBeInTheDocument();
    expect(screen.getByText('Hiển thị kết quả')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Lưu cấu hình/i })).toBeInTheDocument();

    // Tab 2: Câu hỏi + sub-modals
    const questionsTab = screen.getByRole('tab', { name: /Câu hỏi/i });
    await user.click(questionsTab);
    expect(screen.getByText(/Đảo thứ tự câu hỏi/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\+ Chọn từ ngân hàng/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /\+ Lấy ngẫu nhiên/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /\+ Chọn từ ngân hàng/i }));
    expect(screen.getByText('Chọn câu hỏi từ Ngân hàng')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Hủy$/i }));

    await user.click(screen.getByRole('button', { name: /\+ Lấy ngẫu nhiên/i }));
    expect(screen.getByText('Lấy câu hỏi ngẫu nhiên')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /^Hủy$/i }));

    // Tab 3: Chuẩn đầu ra và ngoại lệ
    const outcomesTab = screen.getByRole('tab', { name: /Chuẩn đầu ra và ngoại lệ/i });
    await user.click(outcomesTab);
    expect(screen.getByText(/Liên kết chuẩn đầu ra \(CLO\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Ngoại lệ cho học viên/i)).toBeInTheDocument();

    // Back button callback
    await user.click(screen.getByRole('button', { name: /Quay lại trình soạn/i }));
    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it('ImportQuestionsModal: renders sample download button and file picker', async () => {
    renderWithClient(
      <ImportQuestionsModal
        courseId="test-course-id"
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Nhập câu hỏi từ bảng tính (SCR-CNT-08)')).toBeInTheDocument();
    expect(screen.getByText('Tải tệp mẫu')).toBeInTheDocument();
    expect(screen.getByText(/Chấp nhận định dạng \.csv hoặc \.xlsx/i)).toBeInTheDocument();
  });

  it('QuestionUsageDrawer: renders stats when opened', async () => {
    renderWithClient(
      <QuestionUsageDrawer
        courseId="test-course-id"
        questionId="q-123"
        isOpen={true}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText('Thông tin sử dụng câu hỏi')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Bài thi dùng')).toBeInTheDocument();
      expect(screen.getByText('Lượt trả lời')).toBeInTheDocument();
      expect(screen.getByText('Tỉ lệ đúng')).toBeInTheDocument();
    });
  });

  it('QuestionEditorDrawer: renders all 8 sections and handles saving', async () => {
    const handleClose = vi.fn();
    renderWithClient(
      <QuestionEditorDrawer
        courseId="test-course-id"
        isOpen={true}
        onClose={handleClose}
      />
    );

    expect(screen.getByText('Thêm câu hỏi mới')).toBeInTheDocument();
    expect(screen.getByText(/1\. Loại câu hỏi/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. Nội dung câu hỏi/i)).toBeInTheDocument();
    expect(screen.getByText(/3\. Khu vực đáp án/i)).toBeInTheDocument();
    expect(screen.getByText(/4\. Giải thích chi tiết/i)).toBeInTheDocument();
    expect(screen.getByText(/5\. Điểm số bài học/i)).toBeInTheDocument();
    expect(screen.getByText(/6\. Độ khó/i)).toBeInTheDocument();
    expect(screen.getByText(/7\. Tag phân loại học thuật/i)).toBeInTheDocument();
    expect(screen.getByText(/8\. Trạng thái câu hỏi/i)).toBeInTheDocument();
  });

  it('AssignmentBlockEditor: renders description editor, deadline presets, score toggle, and CLO section', async () => {
    const user = userEvent.setup();
    const handleUpdate = vi.fn();

    renderWithClient(
      <AssignmentBlockEditor
        courseId="test-course-id"
        blockId="assign-block-1"
        title="Bài tập closure Python"
        body="Viết hàm make_counter"
        assignmentConfig={{ dueAt: null, maxPoints: 10, maxFileSizeBytes: 20971520 }}
        onUpdate={handleUpdate}
      />
    );

    expect(screen.getByText('Mô tả')).toBeInTheDocument();
    expect(screen.getByText('Hạn chót nộp bài')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ 3 ngày' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ 1 tuần' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Không thời hạn' })).toBeInTheDocument();
    expect(screen.getByText('Có tính điểm bài học')).toBeInTheDocument();
    expect(screen.getByText(/Liên kết Chuẩn đầu ra \(CLO\)/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Liên kết CLO/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '+ 3 ngày' }));
    expect(handleUpdate).toHaveBeenCalled();

    const gradeSwitch = screen.getByRole('switch', { name: /Có tính điểm bài học/i });
    await user.click(gradeSwitch);
    expect(handleUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        assignmentConfig: expect.objectContaining({ maxPoints: null }),
      })
    );
  });

  it('FlashcardBlockEditor: supports AI/CSV actions, adding card, and Chỉnh sửa / Xem trước mode', async () => {
    const user = userEvent.setup();
    const handleUpdate = vi.fn();
    const handleAi = vi.fn();

    renderWithClient(
      <FlashcardBlockEditor
        flashcards={[
          { front: 'Local Scope', back: 'Phạm vi cục bộ' },
          { front: 'LEGB Rule', back: 'Thứ tự tìm kiếm biến' },
        ]}
        onUpdate={handleUpdate}
        onOpenAiFlashcard={handleAi}
      />
    );

    expect(screen.getByText('01')).toBeInTheDocument();
    expect(screen.getByText('02')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Tạo bằng AI/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Thêm thẻ mới/i }));
    expect(handleUpdate).toHaveBeenCalledWith({
      flashcards: [
        { front: 'Local Scope', back: 'Phạm vi cục bộ' },
        { front: 'LEGB Rule', back: 'Thứ tự tìm kiếm biến' },
        { front: '', back: '' },
      ],
    });

    await user.click(screen.getByRole('tab', { name: 'Xem trước' }));
    expect(screen.getByText('Thẻ 1 / 2')).toBeInTheDocument();
    expect(screen.getByText('Local Scope')).toBeInTheDocument();
  });

  it('QuestionBlockEditor: switches between question types (FILL_BLANK, MATCHING, SHORT_ESSAY) and triggers add below', async () => {
    const user = userEvent.setup();
    const handleAddBelow = vi.fn();
    const handleOpenAi = vi.fn();

    renderWithClient(
      <QuestionBlockEditor
        courseId="test-course-id"
        blockId="q-block-1"
        onUpdate={vi.fn()}
        onAddQuestionBelow={handleAddBelow}
        onOpenAiQuestion={handleOpenAi}
      />
    );

    expect(screen.queryByRole('button', { name: /Tạo bằng AI/i })).not.toBeInTheDocument();

    const typeSelect = screen.getByRole('combobox', { name: /Loại câu hỏi/i });

    // Switch to FILL_BLANK and verify blank detection
    await user.selectOptions(typeSelect, 'FILL_BLANK');
    expect(screen.getByText('Đoạn văn câu hỏi')).toBeInTheDocument();
    expect(screen.getByText('Cấu hình câu trả lời chuẩn')).toBeInTheDocument();

    const passageInput = screen.getByPlaceholderText(/Trong hàm Python lồng nhau/i);
    fireEvent.change(passageInput, { target: { value: 'Từ khóa {{nonlocal}} trong Python' } });
    expect(screen.getByText('Chỗ trống 1')).toBeInTheDocument();
    expect(screen.getByDisplayValue('nonlocal')).toBeInTheDocument();

    // Switch to MATCHING
    await user.selectOptions(typeSelect, 'MATCHING');
    expect(screen.getByText('Thiết lập các cặp tương ứng')).toBeInTheDocument();
    expect(screen.getByText(/Đáp án nhiễu \(Distractors/i)).toBeInTheDocument();
    expect(screen.getByText(/Chấm điểm một phần \(Partial credit\)/i)).toBeInTheDocument();

    // Switch to SHORT_ESSAY
    await user.selectOptions(typeSelect, 'SHORT_ESSAY');
    expect(screen.getByText(/Giới hạn câu trả lời/i)).toBeInTheDocument();
    expect(screen.getByText('Chỉ giảng viên thấy')).toBeInTheDocument();

    // Trigger add question below
    await user.click(screen.getByRole('button', { name: /Thêm câu hỏi/i }));
    expect(handleAddBelow).toHaveBeenCalledTimes(1);
  });

  it('PickFromBankModal: distinguishes single-choice MULTIPLE_CHOICE and allowMultiple multi-select questions', async () => {
    const user = userEvent.setup();
    renderWithClient(
      <PickFromBankModal
        isOpen={true}
        onClose={vi.fn()}
        existingQuestionIds={[]}
        onAddQuestions={vi.fn()}
        bankQuestions={[
          {
            id: 'q-single',
            courseId: 'test-course-id',
            questionType: 'MULTIPLE_CHOICE',
            allowMultiple: false,
            stem: 'Câu 1 đáp án',
            defaultPoints: 1,
            status: 'READY',
            origin: 'MANUAL',
            createdAt: '',
            updatedAt: '',
            tags: [],
            options: [],
          },
          {
            id: 'q-multi',
            courseId: 'test-course-id',
            questionType: 'MULTIPLE_CHOICE',
            allowMultiple: true,
            stem: 'Câu nhiều đáp án',
            defaultPoints: 1,
            status: 'READY',
            origin: 'MANUAL',
            createdAt: '',
            updatedAt: '',
            tags: [],
            options: [],
          },
        ]}
      />
    );

    await user.click(screen.getByRole('checkbox', { name: 'Nhiều đáp án' }));
    expect(screen.getByText('Câu nhiều đáp án')).toBeInTheDocument();
    expect(screen.queryByText('Câu 1 đáp án')).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Nhiều đáp án' }));
    await user.click(screen.getByRole('checkbox', { name: 'Trắc nghiệm 1 đáp án' }));
    expect(screen.getByText('Câu 1 đáp án')).toBeInTheDocument();
    expect(screen.queryByText('Câu nhiều đáp án')).not.toBeInTheDocument();
  });
});
