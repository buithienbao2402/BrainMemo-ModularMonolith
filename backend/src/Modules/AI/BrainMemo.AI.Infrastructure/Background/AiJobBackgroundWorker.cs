using System.Diagnostics;
using System.Text;
using System.Text.Json;
using BrainMemo.AI.Application.Abstractions;
using BrainMemo.AI.Domain.Entities;
using BrainMemo.AI.Domain.Enums;
using BrainMemo.AI.Infrastructure.Persistence;
using BrainMemo.BuildingBlocks.Abstractions.Ai;
using BrainMemo.BuildingBlocks.Abstractions.Settings;
using BrainMemo.Content.Contracts;
using BrainMemo.Content.Contracts.Dtos;
using BrainMemo.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace BrainMemo.AI.Infrastructure.Background;

public sealed class AiJobBackgroundWorker(
    IAiJobQueue jobQueue,
    IServiceScopeFactory scopeFactory,
    ILogger<AiJobBackgroundWorker> logger) : BackgroundService
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private static readonly JsonSerializerOptions CamelJsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
    };

    private sealed class GenerationParamsPayload
    {
        public int? Count { get; set; }
        public string? Difficulty { get; set; }
        public List<string>? TypeFilter { get; set; }
        public List<Guid>? SourceChapterIds { get; set; }
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        while (!stoppingToken.IsCancellationRequested)
        {
            try
            {
                Guid jobId = await jobQueue.DequeueAsync(stoppingToken);
                await ProcessJobAsync(jobId, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Unexpected error processing background AI job");
            }
        }
    }

    private async Task ProcessJobAsync(Guid jobId, CancellationToken ct)
    {
        using IServiceScope scope = scopeFactory.CreateScope();
        AiDbContext dbContext = scope.ServiceProvider.GetRequiredService<AiDbContext>();
        ILlmClient llmClient = scope.ServiceProvider.GetRequiredService<ILlmClient>();
        IContentContract contentContract = scope.ServiceProvider.GetRequiredService<IContentContract>();

        AiGenerationJob? job = await dbContext.Jobs.FirstOrDefaultAsync(j => j.Id == jobId, ct);
        if (job is null)
        {
            logger.LogWarning("AI Job {JobId} not found in database", jobId);
            return;
        }

        job.MarkRunning();
        await dbContext.SaveChangesAsync(ct);

        Stopwatch sw = Stopwatch.StartNew();
        try
        {
            GenerationParamsPayload? parsedParams = null;
            if (!string.IsNullOrWhiteSpace(job.GenerationParams))
            {
                try
                {
                    parsedParams = JsonSerializer.Deserialize<GenerationParamsPayload>(job.GenerationParams, JsonOpts);
                }
                catch
                {
                    // ignore malformed params
                }
            }

            List<Guid> chapterIds = parsedParams?.SourceChapterIds is { Count: > 0 }
                ? parsedParams.SourceChapterIds.Distinct().ToList()
                : (job.SourceChapterId.HasValue ? [job.SourceChapterId.Value] : []);

            StringBuilder contextBuilder = new();
            foreach (Guid chapId in chapterIds)
            {
                Result<string> chapterTextResult = contentContract.GetChapterTextForAi(chapId, job.UserId);
                if (chapterTextResult.IsSuccess && !string.IsNullOrWhiteSpace(chapterTextResult.Value))
                {
                    contextBuilder.AppendLine(chapterTextResult.Value);
                    contextBuilder.AppendLine();
                }
                else if (chapterIds.Count == 1 && string.IsNullOrWhiteSpace(job.SourceText))
                {
                    job.MarkFailed(chapterTextResult.Error.Message);
                    await dbContext.SaveChangesAsync(ct);
                    return;
                }
            }

            if (!string.IsNullOrWhiteSpace(job.SourceText))
            {
                if (contextBuilder.Length > 0)
                {
                    contextBuilder.AppendLine("--- YÊU CẦU BỔ SUNG TỪ GIẢNG VIÊN ---");
                }
                contextBuilder.AppendLine(job.SourceText.Trim());
            }

            string inputText = contextBuilder.ToString().Trim();
            if (string.IsNullOrWhiteSpace(inputText))
            {
                job.MarkFailed("Nội dung đầu vào trống.");
                await dbContext.SaveChangesAsync(ct);
                return;
            }

            IAiRepository aiRepository = scope.ServiceProvider.GetRequiredService<IAiRepository>();
            SystemSetting? providerSetting = await aiRepository.GetSettingAsync(SystemSettingKeys.AiLlmProvider, ct);
            string providerKey = (providerSetting?.Value ?? "GEMINI").Trim('"').ToUpperInvariant();
            string modelName = providerKey switch
            {
                "OPENAI" => "GPT-4o",
                "ANTHROPIC" => "Claude 3.5 Sonnet",
                _ => "Gemini 3.5 Flash-Lite",
            };

            string systemPrompt;
            string userPrompt;
            int targetCount = Math.Clamp(parsedParams?.Count ?? 5, 1, 30);
            string targetDifficulty = parsedParams?.Difficulty ?? "MEDIUM";

            if (job.JobType == AiJobType.Quiz)
            {
                string requestedType = parsedParams?.TypeFilter?.FirstOrDefault() ?? "MULTIPLE_CHOICE";
                systemPrompt = "Bạn là chuyên gia khảo thí và tạo câu hỏi chất lượng cao. " +
                    $"BẮT BUỘC tạo ĐÚNG {targetCount} câu hỏi dạng {requestedType} (độ khó {targetDifficulty}) dựa vào tài liệu và yêu cầu. " +
                    "Quy tắc ưu tiên: LUÔN tuân thủ tuyệt đối số lượng, loại câu hỏi và độ khó trong 'Thông số yêu cầu'; " +
                    "nếu văn bản yêu cầu từ giảng viên nhắc tới số lượng hoặc loại câu khác thì BỎ QUA phần xung đột đó và chỉ lấy chủ đề/nội dung trọng tâm cần hỏi. " +
                    "Trả về mảng JSON đúng " + targetCount + " phần tử, mỗi câu có cấu trúc: " +
                    "itemNo (số thứ tự 1.." + targetCount + "), questionType (chuỗi đúng bằng '" + requestedType + "'), stem (câu hỏi), explanation (giải thích chi tiết), " +
                    "referenceAnswer (đáp án mẫu nếu là tự luận), defaultPoints (1.0), tags (mảng chuỗi), " +
                    "options (mảng rỗng [] nếu là ESSAY/SHORT_ESSAY; hoặc mảng lựa chọn có position, content, matchContent nếu là MATCHING, blankNo nếu là FILL_BLANK, isCorrect true/false).";

                userPrompt = $"Tạo đúng {targetCount} câu hỏi từ tài liệu & yêu cầu sau:\n\n{inputText}\n\nThông số yêu cầu: {job.GenerationParams}";

                LlmResult llmResult = await llmClient.GenerateJson(systemPrompt, userPrompt, TimeSpan.FromSeconds(75), ct);
                if (!llmResult.IsSuccess || string.IsNullOrWhiteSpace(llmResult.JsonContent))
                {
                    await HandleLlmFailureAsync(aiRepository, dbContext, job, llmResult, "Lỗi gọi LLM sinh câu hỏi.", ct);
                    return;
                }

                AiQuestionItem[]? items = JsonSerializer.Deserialize<AiQuestionItem[]>(llmResult.JsonContent, JsonOpts);
                if (items is null || items.Length == 0)
                {
                    job.MarkFailed("Không thể phân tích dữ liệu câu hỏi từ kết quả AI.");
                    await dbContext.SaveChangesAsync(ct);
                    return;
                }

                if (items.Length > targetCount)
                {
                    items = items.Take(targetCount).ToArray();
                }

                items = items
                    .Select((item, idx) => item with
                    {
                        ItemNo = idx + 1,
                        QuestionType = string.IsNullOrWhiteSpace(item.QuestionType) ? requestedType : requestedType,
                    })
                    .ToArray();

                Result<IReadOnlyList<Guid>> importResult = contentContract.ImportAiGeneratedQuestionsWithIds(job.CourseId, job.UserId, job.Id, items);
                if (importResult.IsFailure)
                {
                    job.MarkFailed(importResult.Error.Message);
                    await dbContext.SaveChangesAsync(ct);
                    return;
                }

                IReadOnlyList<Guid> createdIds = importResult.Value;
                var enrichedItems = items.Select((item, idx) => new
                {
                    questionId = idx < createdIds.Count ? (Guid?)createdIds[idx] : null,
                    item.ItemNo,
                    item.QuestionType,
                    item.Stem,
                    item.Explanation,
                    item.ReferenceAnswer,
                    item.DefaultPoints,
                    item.Tags,
                    item.Options,
                }).ToArray();

                string resultJson = JsonSerializer.Serialize(enrichedItems, CamelJsonOpts);
                sw.Stop();
                job.MarkCompleted(items.Length, resultJson, modelName, (int)sw.ElapsedMilliseconds);
                await dbContext.SaveChangesAsync(ct);
            }
            else
            {
                systemPrompt = "Bạn là trợ lý giáo dục chuyên tạo thẻ ghi nhớ (flashcard). " +
                    $"BẮT BUỘC tạo ĐÚNG {targetCount} thẻ flashcard 2 mặt từ các thuật ngữ, khái niệm cốt lõi trong văn bản. " +
                    "Quy tắc ưu tiên: LUÔN tuân thủ tuyệt đối số lượng trong 'Thông số yêu cầu', kể cả khi văn bản yêu cầu nêu số lượng khác. " +
                    "Trả về mảng JSON các đối tượng gồm front (mặt trước / câu hỏi / thuật ngữ) và back (mặt sau / định nghĩa / câu trả lời).";

                userPrompt = $"Tạo đúng {targetCount} flashcards từ tài liệu & yêu cầu sau:\n\n{inputText}\n\nThông số yêu cầu: {job.GenerationParams}";

                LlmResult llmResult = await llmClient.GenerateJson(systemPrompt, userPrompt, TimeSpan.FromSeconds(75), ct);
                if (!llmResult.IsSuccess || string.IsNullOrWhiteSpace(llmResult.JsonContent))
                {
                    await HandleLlmFailureAsync(aiRepository, dbContext, job, llmResult, "Lỗi gọi LLM sinh flashcard.", ct);
                    return;
                }

                Flashcard[]? cards = JsonSerializer.Deserialize<Flashcard[]>(llmResult.JsonContent, JsonOpts);
                if (cards is null || cards.Length == 0)
                {
                    job.MarkFailed("Không thể phân tích dữ liệu flashcard từ kết quả AI.");
                    await dbContext.SaveChangesAsync(ct);
                    return;
                }

                if (cards.Length > targetCount)
                {
                    cards = cards.Take(targetCount).ToArray();
                }

                string resultJson = JsonSerializer.Serialize(cards, CamelJsonOpts);
                sw.Stop();
                job.MarkCompleted(cards.Length, resultJson, modelName, (int)sw.ElapsedMilliseconds);
                await dbContext.SaveChangesAsync(ct);
            }
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to process AI Job {JobId}", jobId);
            job.MarkFailed(ex.Message);
            await dbContext.SaveChangesAsync(ct);
        }
    }

    private static async Task HandleLlmFailureAsync(
        IAiRepository aiRepository,
        AiDbContext dbContext,
        AiGenerationJob job,
        LlmResult llmResult,
        string defaultMessage,
        CancellationToken ct)
    {
        bool shouldRefund = llmResult.ErrorCode is "LLM_API_ERROR" or "TIMEOUT" or "CIRCUIT_OPEN" or "LLM_EXCEPTION" or "EMPTY_LLM_RESPONSE";
        if (shouldRefund)
        {
            await aiRepository.RefundDailyQuotaAsync(
                job.UserId,
                DateOnly.FromDateTime(job.CreatedAt.UtcDateTime),
                ct);
        }

        string rawError = llmResult.ErrorMessage ?? defaultMessage;
        string friendlyMessage = shouldRefund
            ? $"Dịch vụ AI đang quá tải hoặc gặp sự cố tạm thời ({rawError}). Hệ thống đã hoàn lại lượt sử dụng, bạn có thể bấm Gửi lại."
            : rawError;

        job.MarkFailed(friendlyMessage);
        await dbContext.SaveChangesAsync(ct);
    }
}
