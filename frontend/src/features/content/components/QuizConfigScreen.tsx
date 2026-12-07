import { useState, useRef, useId } from 'react';
import {
  ArrowLeft,
  SlidersHorizontal,
  HelpCircle,
  Award,
  Save,
} from 'lucide-react';
import { Button, useToast } from '@/shared/ui';
import type { BlockDto, QuizConfig } from '../api/contentApi';
import { QuizInfoTab } from './quiz/QuizInfoTab';
import { QuizQuestionsTab } from './quiz/QuizQuestionsTab';
import { QuizOutcomesExceptionsTab } from './quiz/QuizOutcomesExceptionsTab';

export type QuizConfigTabKey = 'info' | 'questions' | 'outcomes_exceptions';

interface QuizConfigScreenProps {
  courseId: string;
  chapterId?: string;
  blockId: string;
  initialTitle?: string | null;
  initialBody?: string | null;
  initialConfig?: QuizConfig | null;
  currentChapterBlocks?: BlockDto[];
  isBlockSavedInDb?: boolean;
  isSavingChapter?: boolean;
  onBackToEditor: () => void;
  onApplyToBlock: (updates: {
    title?: string | null;
    body?: string | null;
    quizConfig: QuizConfig;
  }) => void;
  onPersistChapter?: (overrideUpdates?: {
    blockId: string;
    title: string | null;
    body: string | null;
    quizConfig: QuizConfig;
  }) => Promise<boolean>;
}

function buildDefaultConfig(raw?: QuizConfig | null): QuizConfig {
  return {
    openAt: raw?.openAt ?? null,
    closeAt: raw?.closeAt ?? null,
    timeLimitMinutes: raw?.timeLimitMinutes ?? 45,
    maxAttempts: raw?.maxAttempts === undefined ? 2 : raw.maxAttempts,
    passScore: raw?.passScore ?? 70,
    resultDisplay: raw?.resultDisplay || 'AFTER_SUBMIT',
    shuffleQuestions: raw?.shuffleQuestions ?? true,
    shuffleOptions: raw?.shuffleOptions ?? true,
    password: raw?.password ?? null,
    hasPassword: raw?.hasPassword ?? false,
    allowReview: raw?.allowReview ?? true,
    clearPassword: raw?.clearPassword ?? false,
    questions: raw?.questions ? [...raw.questions] : [],
    randomRules: raw?.randomRules ? [...raw.randomRules] : [],
    prerequisites: raw?.prerequisites ? [...raw.prerequisites] : [],
  };
}

export function QuizConfigScreen({
  courseId,
  chapterId,
  blockId,
  initialTitle,
  initialBody,
  initialConfig,
  currentChapterBlocks = [],
  isBlockSavedInDb = true,
  isSavingChapter = false,
  onBackToEditor,
  onApplyToBlock,
  onPersistChapter,
}: QuizConfigScreenProps) {
  const { pushToast } = useToast();
  const baseId = useId();

  const [activeTab, setActiveTab] = useState<QuizConfigTabKey>('info');
  const [draftTitle, setDraftTitle] = useState<string>(initialTitle || '');
  const [draftBody, setDraftBody] = useState<string>(initialBody || '');
  const [draftConfig, setDraftConfig] = useState<QuizConfig>(() =>
    buildDefaultConfig(initialConfig)
  );

  // Snapshot baseline for "Hủy thay đổi"
  const [baseline, setBaseline] = useState(() => ({
    title: initialTitle || '',
    body: initialBody || '',
    config: buildDefaultConfig(initialConfig),
  }));

  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const hasUnsavedChanges =
    draftTitle !== baseline.title ||
    draftBody !== baseline.body ||
    JSON.stringify(draftConfig) !== JSON.stringify(baseline.config);

  const totalQuestionCount =
    (draftConfig.questions?.length ?? 0) +
    (draftConfig.randomRules?.reduce((s, r) => s + (r.pickCount || 0), 0) ?? 0);

  const syncToBlock = (nextTitle: string, nextBody: string, nextConfig: QuizConfig) => {
    onApplyToBlock({
      title: nextTitle,
      body: nextBody,
      quizConfig: nextConfig,
    });
  };

  const handleTitleChange = (nextTitle: string) => {
    setDraftTitle(nextTitle);
    syncToBlock(nextTitle, draftBody, draftConfig);
  };

  const handleBodyChange = (nextBody: string) => {
    setDraftBody(nextBody);
    syncToBlock(draftTitle, nextBody, draftConfig);
  };

  const handleConfigChange = (updater: (prev: QuizConfig) => QuizConfig) => {
    setDraftConfig((prev) => {
      const next = updater(prev);
      syncToBlock(draftTitle, draftBody, next);
      return next;
    });
  };

  const handleResetChanges = () => {
    const restoredConfig = buildDefaultConfig(baseline.config);
    setDraftTitle(baseline.title);
    setDraftBody(baseline.body);
    setDraftConfig(restoredConfig);
    syncToBlock(baseline.title, baseline.body, restoredConfig);
    pushToast({
      title: 'Đã khôi phục cấu hình trước đó',
      tone: 'default',
    });
  };

  const handleSaveConfig = async () => {
    const cleanTitle = draftTitle.trim() || 'Bài kiểm tra';
    setDraftTitle(cleanTitle);
    syncToBlock(cleanTitle, draftBody, draftConfig);

    if (onPersistChapter) {
      const ok = await onPersistChapter({
        blockId,
        title: cleanTitle,
        body: draftBody || null,
        quizConfig: draftConfig,
      });
      if (ok) {
        setBaseline({
          title: cleanTitle,
          body: draftBody,
          config: buildDefaultConfig(draftConfig),
        });
      }
      return;
    }

    setBaseline({
      title: cleanTitle,
      body: draftBody,
      config: buildDefaultConfig(draftConfig),
    });
    pushToast({
      title: 'Đã lưu cấu hình bài kiểm tra',
      tone: 'success',
    });
  };

  const handleSaveChapterForTab3 = async (): Promise<boolean> => {
    if (!onPersistChapter) return true;
    const cleanTitle = draftTitle.trim() || 'Bài kiểm tra';
    setDraftTitle(cleanTitle);
    return onPersistChapter({
      blockId,
      title: cleanTitle,
      body: draftBody || null,
      quizConfig: draftConfig,
    });
  };

  const tabs: Array<{
    key: QuizConfigTabKey;
    label: string;
    icon: typeof SlidersHorizontal;
    badge?: number;
  }> = [
    { key: 'info', label: 'Thông tin', icon: SlidersHorizontal },
    { key: 'questions', label: 'Câu hỏi', icon: HelpCircle, badge: totalQuestionCount },
    { key: 'outcomes_exceptions', label: 'Chuẩn đầu ra và ngoại lệ', icon: Award },
  ];

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') {
      nextIdx = (idx + 1) % tabs.length;
    } else if (e.key === 'ArrowLeft') {
      nextIdx = (idx - 1 + tabs.length) % tabs.length;
    } else if (e.key === 'Home') {
      nextIdx = 0;
    } else if (e.key === 'End') {
      nextIdx = tabs.length - 1;
    } else {
      return;
    }

    e.preventDefault();
    const targetTab = tabs[nextIdx];
    if (targetTab) {
      setActiveTab(targetTab.key);
      tabRefs.current[nextIdx]?.focus();
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* TOP BAR + SHARED TAB NAVIGATION */}
      <header className="sticky top-0 z-30 border-b border-border/80 bg-card/95 backdrop-blur-md">
        {/* Top Row: Quay lại trình soạn */}
        <div className="max-w-5xl mx-auto px-4 sm:px-8 h-12 flex items-center justify-between gap-3 border-b border-border/50">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBackToEditor}
              className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Quay lại trình soạn</span>
            </button>

            <div className="h-4 w-px bg-border/70 shrink-0" />

            <span className="text-xs font-semibold text-foreground truncate">
              {draftTitle.trim() || 'Cấu hình bài kiểm tra'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onPersistChapter && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={isSavingChapter}
                onClick={handleSaveConfig}
                className="h-8 px-3 text-xs gap-1.5"
              >
                <Save className="h-3.5 w-3.5 text-[#ff7a1a]" />
                {isSavingChapter ? 'Đang lưu...' : 'Lưu nháp'}
              </Button>
            )}
          </div>
        </div>

        {/* Second Row: Shared Tab Bar */}
        <div className="max-w-5xl mx-auto px-4 sm:px-8">
          <div
            role="tablist"
            aria-label="Điều hướng cấu hình bài kiểm tra"
            className="flex items-center gap-1 overflow-x-auto no-scrollbar"
          >
            {tabs.map((tab, idx) => {
              const Icon = tab.icon;
              const isSelected = activeTab === tab.key;
              const tabId = `${baseId}-tab-${tab.key}`;
              return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  id={tabId}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => setActiveTab(tab.key)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={`relative flex-none inline-flex items-center gap-2 px-4 py-3 text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    isSelected
                      ? 'text-foreground after:content-[""] after:absolute after:inset-x-0 after:bottom-0 after:border-b-2 after:border-[#ff7a1a]'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${
                      isSelected ? 'text-[#ff7a1a]' : 'text-muted-foreground'
                    }`}
                  />
                  <span>{tab.label}</span>
                  {tab.badge !== undefined && (
                    <span
                      className={`inline-flex items-center justify-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        isSelected
                          ? 'bg-[#ff7a1a]/20 text-[#ff7a1a]'
                          : 'bg-muted text-muted-foreground'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* TAB PANELS BODY */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-8 py-6 sm:py-8">
        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-info`}
          hidden={activeTab !== 'info'}
        >
          {activeTab === 'info' && (
            <QuizInfoTab
              courseId={courseId}
              currentChapterId={chapterId}
              currentChapterBlocks={currentChapterBlocks}
              title={draftTitle}
              body={draftBody}
              config={draftConfig}
              hasUnsavedChanges={hasUnsavedChanges}
              isSaving={isSavingChapter}
              onChangeTitle={handleTitleChange}
              onChangeBody={handleBodyChange}
              onChangeConfig={handleConfigChange}
              onResetChanges={handleResetChanges}
              onSaveConfig={handleSaveConfig}
            />
          )}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-questions`}
          hidden={activeTab !== 'questions'}
        >
          {activeTab === 'questions' && (
            <QuizQuestionsTab
              courseId={courseId}
              config={draftConfig}
              onChangeConfig={handleConfigChange}
            />
          )}
        </div>

        <div
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-outcomes_exceptions`}
          hidden={activeTab !== 'outcomes_exceptions'}
        >
          {activeTab === 'outcomes_exceptions' && (
            <QuizOutcomesExceptionsTab
              courseId={courseId}
              blockId={blockId}
              baseMaxAttempts={draftConfig.maxAttempts}
              isBlockSavedInDb={isBlockSavedInDb}
              onSaveChapterFirst={handleSaveChapterForTab3}
            />
          )}
        </div>
      </main>
    </div>
  );
}
