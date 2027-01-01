using BrainMemo.Moderation.Contracts;
using BrainMemo.Moderation.Contracts.Enums;
using BrainMemo.SharedKernel.Results;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace BrainMemo.Moderation.Infrastructure.AiModeration;

public sealed class CommentModerationWorker(
    ICommentModerationQueue queue,
    IPhoBertModerationClient client,
    IServiceScopeFactory scopeFactory,
    ILogger<CommentModerationWorker> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        logger.LogInformation("PhoBERT CommentModerationWorker started.");

        while (!stoppingToken.IsCancellationRequested)
        {
            CommentModerationJob job;
            try
            {
                job = await queue.DequeueAsync(stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }

            try
            {
                await ProcessJobAsync(job, stoppingToken).ConfigureAwait(false);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                logger.LogError(ex, "Unexpected error while moderating comment {CommentId}.", job.CommentId);
            }
        }
    }

    private async Task ProcessJobAsync(CommentModerationJob job, CancellationToken ct)
    {
        PhoBertModerationResponse? result = await client.ModerateAsync(job, ct).ConfigureAwait(false);
        if (result is null)
        {
            return;
        }

        if (!result.IsViolation)
        {
            logger.LogDebug(
                "Comment {CommentId} passed PhoBERT check (score={Score:F4}, label={Label}, latency={LatencyMs}ms).",
                job.CommentId,
                result.ViolationScore,
                result.PredictedLabel,
                result.LatencyMs);
            return;
        }

        string reasonCode = MapReasonCode(result.PredictedLabel);
        decimal score = Math.Round(Math.Clamp((decimal)result.ViolationScore, 0m, 1m), 4);

        using IServiceScope scope = scopeFactory.CreateScope();
        IModerationContract moderationContract = scope.ServiceProvider.GetRequiredService<IModerationContract>();

        Result<Guid> flagResult = await moderationContract.SubmitAiFlag(
            aiFindingId: job.EventId,
            targetType: ReportTargetType.Comment,
            targetId: job.CommentId,
            targetCourseId: job.CourseId,
            targetOwnerUserId: job.AuthorUserId,
            reasonCode: reasonCode,
            contentSnapshot: job.Content,
            score: score,
            ct: ct).ConfigureAwait(false);

        if (flagResult.IsSuccess)
        {
            logger.LogInformation(
                "PhoBERT flagged comment {CommentId} -> Report {ReportId} (action={Action}, label={Label}, score={Score:F4}, layer={Layer}, latency={LatencyMs}ms).",
                job.CommentId,
                flagResult.Value,
                result.Action,
                result.PredictedLabel,
                score,
                result.TriggerLayer,
                result.LatencyMs);
        }
        else
        {
            logger.LogWarning(
                "PhoBERT detected violation on comment {CommentId} but SubmitAiFlag failed: {ErrorCode} - {ErrorMessage}.",
                job.CommentId,
                flagResult.Error.Code,
                flagResult.Error.Message);
        }
    }

    private static string MapReasonCode(string? predictedLabel) =>
        predictedLabel?.Trim().ToUpperInvariant() switch
        {
            "HATE" => "HATE_SPEECH",
            "OFFENSIVE" => "OFFENSIVE_LANGUAGE",
            _ => "AI_VIOLATION",
        };
}
