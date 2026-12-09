export type AiSourceKind = 'PASTED_TEXT' | 'CHAPTER';
export type AiJobType = 'QUIZ' | 'FLASHCARD';
export type AiJobStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED';

export interface AiGeneratedQuestionOption {
  position: number;
  content: string;
  matchContent?: string | null;
  blankNo?: number | null;
  isCorrect: boolean;
}

export interface AiGeneratedQuestionItem {
  questionId?: string | null;
  itemNo: number;
  questionType: string;
  stem: string;
  explanation?: string | null;
  referenceAnswer?: string | null;
  defaultPoints: number;
  tags?: string[];
  options: AiGeneratedQuestionOption[];
}

export interface AiGeneratedFlashcardItem {
  front: string;
  back: string;
}

export interface AiJobRequest {
  sourceKind: AiSourceKind;
  sourceText?: string;
  sourceChapterId?: string;
  sourceChapterIds?: string[];
  count?: number;
  difficulty?: string;
  typeFilter?: string[];
}

export interface AiJobDto {
  id: string;
  jobType: AiJobType;
  status: AiJobStatus;
  resultCount?: number | null;
  resultJson?: string | null;
  modelName?: string | null;
  durationMs?: number | null;
  errorMessage?: string | null;
  createdAt: string;
  completedAt?: string | null;
}

export interface AiQuotaDto {
  used: number;
  limit: number;
  remaining: number;
}

export interface SystemSettingsDto {
  aiDailyQuota: number;
  aiLlmProvider: 'GEMINI' | 'OPENAI' | 'ANTHROPIC';
}
