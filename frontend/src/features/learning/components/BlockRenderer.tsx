import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  CheckCircle2,
  XCircle,
  Layers,
  FileEdit,
} from 'lucide-react';
import { Button } from '@/shared/ui';
import { renderMarkdownToHtml } from '@/shared/utils/markdown';
import { isRichDocumentJsonString, richJsonToHtml } from '@/features/content/lib/richTextDocument';
import { useResourceDownloadUrlQuery } from '@/features/content/api/contentApi';
import type { LearnBlockDto } from '../api/learningApi';
import { useCompleteBlockMutation, useAnswerPracticeQuestionMutation } from '../api/learningApi';
import { QuizBlockCard } from './QuizBlockCard';
import { AudioPlayerCard } from './AudioPlayerCard';
import { VideoPlayerCard } from './VideoPlayerCard';
import { AttachmentCard } from './AttachmentCard';

interface BlockRendererProps {
  courseId: string;
  block: LearnBlockDto;
  canSaveProgress: boolean;
  blockIndex?: number;
}

export function BlockRenderer({
  courseId,
  block,
  canSaveProgress,
  blockIndex: _blockIndex,
}: BlockRendererProps) {
  const { mutateAsync: completeBlock } = useCompleteBlockMutation(courseId);
  const { mutateAsync: answerPractice, isPending: isAnswering } = useAnswerPracticeQuestionMutation(
    courseId,
    block.id
  );

  // FLASHCARD state
  const flashcards = block.flashcards || [];
  const [currentCardIndex, setCurrentCardIndex] = useState(0);
  const [isCardFlipped, setIsCardFlipped] = useState(false);

  // QUESTION state
  const question = block.question as any;
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>([]);
  const [textAnswer, setTextAnswer] = useState('');
  const [matches, setMatches] = useState<Record<string, string>>({});
  const [answerResult, setAnswerResult] = useState<{
    isCorrect?: boolean | null;
    explanation?: string | null;
    correctAnswer?: string | null;
  } | null>(null);

  const handleFlipCard = () => {
    setIsCardFlipped(!isCardFlipped);
    if (canSaveProgress) {
      completeBlock(block.id).catch(() => {});
    }
  };

  const handleNextCard = () => {
    setIsCardFlipped(false);
    setCurrentCardIndex((prev) => (prev + 1) % (flashcards.length || 1));
    if (canSaveProgress) {
      completeBlock(block.id).catch(() => {});
    }
  };

  const handlePrevCard = () => {
    setIsCardFlipped(false);
    setCurrentCardIndex((prev) => (prev - 1 + flashcards.length) % (flashcards.length || 1));
  };

  const rawQType = (question?.questionType || '').replace(/_/g, '').toUpperCase();
  const qType =
    rawQType === 'SINGLECHOICE' || rawQType === 'MULTIPLESELECT' || rawQType === 'MULTIPLECHOICE'
      ? 'MULTIPLE_CHOICE'
      : rawQType === 'TRUEFALSE'
        ? 'TRUE_FALSE'
        : rawQType === 'FILLBLANK'
          ? 'FILL_BLANK'
          : rawQType === 'SHORTESSAY'
            ? 'SHORT_ESSAY'
            : (question?.questionType || '').toUpperCase();
  const isPracticeReadyToSubmit =
    qType === 'FILL_BLANK' || qType === 'SHORT_ESSAY' || qType === 'ESSAY'
      ? textAnswer.trim().length > 0
      : qType === 'MATCHING'
        ? (question?.options?.length ?? 0) > 0 &&
          (question?.options ?? []).every((o: any) => Boolean(matches[o.id]))
        : selectedOptionIds.length > 0;

  const handleCheckQuestionAnswer = async () => {
    if (!isPracticeReadyToSubmit) return;
    try {
      const res = await answerPractice({
        selectedOptionIds: selectedOptionIds.length > 0 ? selectedOptionIds : undefined,
        textAnswer: textAnswer.trim() ? textAnswer : undefined,
        matches: Object.keys(matches).length > 0 ? matches : undefined,
      });
      setAnswerResult(res);
      if (canSaveProgress && res.isCorrect !== false) {
        completeBlock(block.id).catch(() => {});
      }
    } catch {
      // ignore
    }
  };

  const normalizedType = (block.blockType || '').replace(/_/g, '').toUpperCase();
  const isRichText = normalizedType === 'RICHTEXT' || normalizedType === 'RICH_TEXT';

  const downloadUrlMatch = block.resourceUrl?.match(/\/courses\/([^/]+)\/resources\/([^/]+)\/download-url(?:\?|$)/);
  const isDownloadUrlEndpoint = Boolean(downloadUrlMatch);
  const resourceCourseId = downloadUrlMatch?.[1] || '';
  const resourceId = downloadUrlMatch?.[2] || '';
  const { data: resolvedDownloadData } = useResourceDownloadUrlQuery(resourceCourseId, resourceId, {
    enabled: isDownloadUrlEndpoint,
  });
  const resolvedResourceUrl = isDownloadUrlEndpoint
    ? (resolvedDownloadData?.url || undefined)
    : (block.resourceUrl || undefined);

  const renderedHtml = isRichText && block.body
    ? (isRichDocumentJsonString(block.body) ? richJsonToHtml(block.body) : block.body)
    : '';

  return (
    <section className="space-y-4 my-6">
      {/* Seamless Section Heading if title is provided */}
      {block.title && (
        <div className="flex items-center gap-2.5 pt-4 pb-1 text-base sm:text-lg md:text-xl font-bold text-foreground">
          <div className="h-5 w-5 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-4 w-4 fill-emerald-500/20 text-emerald-500" />
          </div>
          <h3 className="tracking-tight">
            {block.title}
          </h3>
        </div>
      )}

      {/* Block Content - Flowing continuously without boxed borders */}
      {/* 1. RICH_TEXT */}
      {isRichText && renderedHtml && (
        <div
          className="prose dark:prose-invert max-w-none text-foreground text-sm sm:text-base leading-relaxed space-y-4"
          dangerouslySetInnerHTML={{ __html: renderedHtml }}
        />
      )}

      {/* 2. MARKDOWN */}
      {normalizedType === 'MARKDOWN' && block.body && (
        <div
          className="prose dark:prose-invert max-w-none text-foreground/90 leading-relaxed text-sm sm:text-base"
          dangerouslySetInnerHTML={{ __html: renderMarkdownToHtml(block.body) }}
        />
      )}

      {/* 3. IMAGE */}
      {normalizedType === 'IMAGE' && block.resourceUrl && (
        <div className="space-y-2.5 my-6">
          <div className="rounded-2xl overflow-hidden border border-border/70 bg-black/5 dark:bg-black/30 shadow-xs">
            {resolvedResourceUrl ? (
              <img
                src={resolvedResourceUrl}
                alt={block.title || 'Hình ảnh bài học'}
                className="rounded-2xl max-h-[480px] w-auto mx-auto object-contain transition-transform hover:scale-[1.01]"
              />
            ) : (
              <div className="h-48 w-full animate-pulse bg-muted/40" />
            )}
          </div>
          {block.body && (
            <p className="text-xs text-center text-muted-foreground italic font-medium">
              {block.body}
            </p>
          )}
        </div>
      )}

      {/* 4. VIDEO (VideoPlayerCard) */}
      {normalizedType === 'VIDEO' && (
        <div className="my-6">
          <VideoPlayerCard
            videoUrl={resolvedResourceUrl}
            title={block.title}
            caption={block.body}
          />
        </div>
      )}

      {/* 5. AUDIO (AudioPlayerCard) */}
      {normalizedType === 'AUDIO' && (
        <div className="my-6">
          <AudioPlayerCard
            audioUrl={resolvedResourceUrl}
            title={block.title}
            caption={block.body}
          />
        </div>
      )}

      {/* 6. FILE (AttachmentCard) */}
      {normalizedType === 'FILE' && (
        <div className="my-4">
          <AttachmentCard
            fileName={block.title || 'bai-tap-mau-closure.zip'}
            fileSize="2.4 MB"
            downloadUrl={resolvedResourceUrl}
          />
        </div>
      )}

      {/* 7. FLASHCARD INTERACTIVE 3D FLIP */}
      {normalizedType === 'FLASHCARD' && flashcards.length > 0 && (
        <div className="space-y-4 my-8 not-prose">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5 font-medium">
              <Layers className="h-4 w-4 text-primary" />
              Thẻ ghi nhớ ({currentCardIndex + 1}/{flashcards.length})
            </span>
            <span className="text-[11px]">Nhấn thẻ để lật mặt</span>
          </div>

          {/* 3D Flip Card Container */}
          <div
            className="relative w-full h-64 sm:h-72 cursor-pointer select-none"
            style={{ perspective: '1000px' }}
            onClick={handleFlipCard}
          >
            <div
              className="relative w-full h-full rounded-2xl transition-transform duration-500 shadow-md"
              style={{
                transformStyle: 'preserve-3d',
                transform: isCardFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)',
              }}
            >
              {/* Front Side */}
              <div
                className="absolute inset-0 w-full h-full rounded-2xl bg-gradient-to-br from-card to-muted/40 border-2 border-primary/30 p-6 flex flex-col justify-between"
                style={{ backfaceVisibility: 'hidden' }}
              >
                <span className="text-xs font-bold uppercase tracking-wider text-primary">
                  Mặt trước (Câu hỏi / Khái niệm)
                </span>
                <div className="text-center my-auto px-4">
                  <p className="text-base sm:text-lg font-bold text-foreground">
                    {flashcards[currentCardIndex]?.frontText ||
                      (flashcards[currentCardIndex] as any)?.front ||
                      'Khái niệm'}
                  </p>
                </div>
                <div className="flex items-center justify-center text-xs text-muted-foreground gap-1.5 font-medium">
                  <RotateCcw className="h-3.5 w-3.5 text-primary" />
                  <span>Lật thẻ để xem đáp án</span>
                </div>
              </div>

              {/* Back Side */}
              <div
                className="absolute inset-0 w-full h-full rounded-2xl bg-gradient-to-br from-primary/10 via-card to-card border-2 border-primary/50 p-6 flex flex-col justify-between"
                style={{
                  backfaceVisibility: 'hidden',
                  transform: 'rotateY(180deg)',
                }}
              >
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Mặt sau (Giải thích / Ý nghĩa)
                </span>
                <div className="text-center my-auto px-4">
                  <p className="text-sm sm:text-base font-medium text-foreground leading-relaxed">
                    {flashcards[currentCardIndex]?.backText ||
                      (flashcards[currentCardIndex] as any)?.back ||
                      'Giải nghĩa'}
                  </p>
                </div>
                <div className="flex items-center justify-center text-xs text-muted-foreground gap-1.5 font-medium">
                  <RotateCcw className="h-3.5 w-3.5 text-primary" />
                  <span>Bấm để quay lại câu hỏi</span>
                </div>
              </div>
            </div>
          </div>

          {/* Flashcard Controls */}
          <div className="flex items-center justify-between pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handlePrevCard}
              disabled={flashcards.length <= 1}
              className="h-8 px-3 text-xs"
            >
              <ChevronLeft className="h-4 w-4 mr-1" />
              Thẻ trước
            </Button>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleFlipCard}
              className="h-8 px-3 text-xs text-primary font-medium"
            >
              <RotateCcw className="h-3.5 w-3.5 mr-1.5" />
              Lật thẻ
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleNextCard}
              disabled={flashcards.length <= 1}
              className="h-8 px-3 text-xs"
            >
              Thẻ sau
              <ChevronRight className="h-4 w-4 ml-1" />
            </Button>
          </div>
        </div>
      )}

      {/* 8. PRACTICE QUESTION */}
      {normalizedType === 'QUESTION' && question && (
        <div className="space-y-4 my-8 not-prose bg-muted/20 p-5 sm:p-6 rounded-2xl border border-border/80">
          <div className="flex items-center gap-2 text-xs font-bold text-primary uppercase tracking-wider">
            <HelpCircle className="h-4 w-4" />
            <span>Câu hỏi thực hành</span>
          </div>

          <p className="font-bold text-sm sm:text-base text-foreground leading-snug">
            {qType === 'FILL_BLANK'
              ? String(question.stem || '').replace(/\{\{[^}]+\}\}/g, '______')
              : question.stem}
          </p>

          {/* Options / Answer Inputs by Type */}
          {(qType === 'MULTIPLE_CHOICE' || qType === 'TRUE_FALSE' || !qType) &&
            question.options &&
            question.options.length > 0 && (
              <div className="space-y-2.5 pt-1">
                {question.options.map((opt: any, optIdx: number) => {
                  const isMulti = Boolean(question.allowMultiple);
                  const isSelected = selectedOptionIds.includes(opt.id);
                  const letterPrefix = String.fromCharCode(65 + optIdx);
                  return (
                    <div
                      key={opt.id}
                      onClick={() => {
                        if (isMulti) {
                          setSelectedOptionIds((prev) =>
                            prev.includes(opt.id)
                              ? prev.filter((id) => id !== opt.id)
                              : [...prev, opt.id]
                          );
                        } else {
                          setSelectedOptionIds([opt.id]);
                        }
                      }}
                      className={`flex items-center gap-3 p-3.5 rounded-xl border text-xs sm:text-sm transition-all cursor-pointer select-none ${
                        isSelected
                          ? 'border-primary bg-primary/10 font-semibold text-foreground shadow-xs'
                          : 'border-border/70 hover:bg-muted/40 text-foreground/90'
                      }`}
                    >
                      <div
                        className={`h-5 w-5 ${isMulti ? 'rounded-md' : 'rounded-full'} border flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-muted-foreground/60'
                        }`}
                      >
                        {isSelected && (
                          isMulti ? (
                            <span className="text-[10px] font-bold">✓</span>
                          ) : (
                            <div className="h-2 w-2 rounded-full bg-white" />
                          )
                        )}
                      </div>
                      <span className="font-bold text-muted-foreground mr-1">
                        {letterPrefix}.
                      </span>
                      <span className="flex-1">{opt.content}</span>
                    </div>
                  );
                })}
              </div>
            )}

          {qType === 'FILL_BLANK' && (
            <div className="space-y-2.5 pt-1">
              {(question.options?.length ? question.options : [{ id: 'b-1', blankNo: 1 }]).map(
                (opt: any, bIdx: number) => {
                  const parts = textAnswer.split(';');
                  const val = parts[bIdx] ?? '';
                  return (
                    <div key={opt.id || bIdx} className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-muted-foreground w-20 shrink-0">
                        Chỗ trống {opt.blankNo ?? bIdx + 1}:
                      </span>
                      <input
                        type="text"
                        value={val}
                        onChange={(e) => {
                          const nextParts = [...parts];
                          while (nextParts.length <= bIdx) nextParts.push('');
                          nextParts[bIdx] = e.target.value.replace(/;/g, ' ');
                          setTextAnswer(nextParts.join(';'));
                        }}
                        placeholder="Nhập câu trả lời..."
                        className="flex-1 h-9 rounded-lg border border-border bg-background px-3 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                    </div>
                  );
                }
              )}
            </div>
          )}

          {qType === 'MATCHING' && question.options && (
            <div className="space-y-2.5 pt-1">
              {(() => {
                const rightOptions = Array.from(
                  new Set([
                    ...question.options
                      .map((o: any) => o.matchContent)
                      .filter((v: any) => Boolean(v && String(v).trim())),
                    ...((question.distractors as string[] | undefined) ?? []).filter((v) =>
                      Boolean(v && v.trim())
                    ),
                  ])
                );
                return question.options.map((opt: any, idx: number) => (
                  <div key={opt.id} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                    <div className="rounded-lg border border-border bg-background px-3 py-2 text-xs sm:text-sm font-medium">
                      {idx + 1}. {opt.content}
                    </div>
                    <select
                      value={matches[opt.id] ?? ''}
                      onChange={(e) =>
                        setMatches((prev) => ({ ...prev, [opt.id]: e.target.value }))
                      }
                      className="h-9 rounded-lg border border-border bg-background px-3 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
                    >
                      <option value="">-- Chọn đáp án ghép cặp --</option>
                      {rightOptions.map((r: string, rIdx: number) => (
                        <option key={rIdx} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </div>
                ));
              })()}
            </div>
          )}

          {(qType === 'SHORT_ESSAY' || qType === 'ESSAY') && (
            <div className="pt-1">
              <textarea
                rows={qType === 'ESSAY' ? 4 : 2}
                value={textAnswer}
                onChange={(e) => setTextAnswer(e.target.value)}
                placeholder="Nhập câu trả lời của bạn..."
                className="w-full rounded-xl border border-border bg-background p-3 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          )}

          {/* Check Answer Button & Feedback Callout */}
          <div className="pt-2 space-y-3">
            <Button
              type="button"
              size="sm"
              onClick={handleCheckQuestionAnswer}
              disabled={isAnswering || !isPracticeReadyToSubmit}
              className="bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold px-5 py-2.5 rounded-xl shadow-xs"
            >
              {isAnswering ? 'Đang chấm...' : 'Kiểm tra đáp án'}
            </Button>

            {answerResult && (
              <div
                className={`p-4 rounded-xl border flex items-start gap-3 text-xs sm:text-sm animate-in fade-in-50 duration-200 ${
                  answerResult.isCorrect
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-800 dark:text-emerald-300'
                    : 'bg-rose-500/10 border-rose-500/30 text-rose-800 dark:text-rose-300'
                }`}
              >
                {answerResult.isCorrect ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
                ) : (
                  <XCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                )}
                <div className="space-y-1">
                  <p className="font-bold">
                    {answerResult.isCorrect ? 'Chính xác!' : 'Chưa chính xác'}
                  </p>
                  {answerResult.correctAnswer && (
                    <p className="leading-relaxed">
                      <span className="font-semibold">Đáp án đúng: </span>
                      <span>{answerResult.correctAnswer}</span>
                    </p>
                  )}
                  {answerResult.explanation &&
                    answerResult.explanation.trim() !== answerResult.correctAnswer?.trim() && (
                      <p className="leading-relaxed opacity-95">{answerResult.explanation}</p>
                    )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 9. QUIZ (SCR-LRN-02) */}
      {normalizedType === 'QUIZ' && (
        <div className="not-prose my-6">
          <QuizBlockCard
            courseId={courseId}
            blockId={block.id}
            title={block.title || 'Bài kiểm tra đánh giá'}
            description={block.body}
            timeLimitMinutes={(block.quizSummary as any)?.timeLimitMinutes}
            maxAttempts={(block.quizSummary as any)?.maxAttempts}
            passScorePercent={
              (block.quizSummary as any)?.passScore ??
              (block.quizSummary as any)?.passScorePercent
            }
            hasPassword={(block.quizSummary as any)?.hasPassword}
            questionCount={(block.quizSummary as any)?.questionCount}
            openAt={(block.quizSummary as any)?.openAt}
            closeAt={(block.quizSummary as any)?.closeAt}
          />
        </div>
      )}

      {/* 10. ASSIGNMENT */}
      {normalizedType === 'ASSIGNMENT' && (
        <div className="not-prose my-6 rounded-2xl border border-border bg-card p-5 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
              <FileEdit className="h-4 w-4" />
              <span>Bài tập nộp bài</span>
            </div>
            <h3 className="text-base font-bold text-foreground">
              {block.title || 'Bài tập đánh giá'}
            </h3>
            {block.body && (
              <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">
                {block.body}
              </p>
            )}
          </div>
          <Link
            to={`/courses/${courseId}/assignments/${block.id}`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#ff7a1a] hover:bg-[#e86f17] px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shrink-0 transition-colors"
          >
            <FileEdit className="h-4 w-4" />
            <span>Mở bài tập</span>
          </Link>
        </div>
      )}
    </section>
  );
}
