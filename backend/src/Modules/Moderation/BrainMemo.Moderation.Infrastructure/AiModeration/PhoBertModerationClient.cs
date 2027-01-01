using System.Net.Http.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace BrainMemo.Moderation.Infrastructure.AiModeration;

public interface IPhoBertModerationClient
{
    Task<PhoBertModerationResponse?> ModerateAsync(CommentModerationJob job, CancellationToken ct = default);
}

public sealed record PhoBertModerationRequest(
    [property: JsonPropertyName("comment_id")] string CommentId,
    [property: JsonPropertyName("text")] string Text,
    [property: JsonPropertyName("user_id")] string? UserId = null,
    [property: JsonPropertyName("post_id")] string? PostId = null);

public sealed record PhoBertModerationResponse(
    [property: JsonPropertyName("comment_id")] string CommentId,
    [property: JsonPropertyName("model_version")] string ModelVersion,
    [property: JsonPropertyName("action")] string Action,
    [property: JsonPropertyName("is_violation")] bool IsViolation,
    [property: JsonPropertyName("auto_hide")] bool AutoHide,
    [property: JsonPropertyName("notify_admin")] bool NotifyAdmin,
    [property: JsonPropertyName("violation_score")] double ViolationScore,
    [property: JsonPropertyName("predicted_label")] string PredictedLabel,
    [property: JsonPropertyName("trigger_layer")] string TriggerLayer,
    [property: JsonPropertyName("reason")] string Reason,
    [property: JsonPropertyName("latency_ms")] double LatencyMs);

public sealed class PhoBertModerationClient(
    HttpClient httpClient,
    IOptions<ModerationAiOptions> options,
    ILogger<PhoBertModerationClient> logger) : IPhoBertModerationClient
{
    public async Task<PhoBertModerationResponse?> ModerateAsync(CommentModerationJob job, CancellationToken ct = default)
    {
        ModerationAiOptions cfg = options.Value;
        if (!cfg.Enabled || string.IsNullOrWhiteSpace(cfg.BaseUrl) || string.IsNullOrWhiteSpace(job.Content))
        {
            return null;
        }

        string endpoint = $"{cfg.BaseUrl.TrimEnd('/')}/v1/moderate";
        PhoBertModerationRequest payload = new(
            CommentId: job.CommentId.ToString("D"),
            Text: job.Content,
            UserId: job.AuthorUserId.ToString("D"),
            PostId: job.CourseId.ToString("D"));

        using CancellationTokenSource timeoutCts = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeoutCts.CancelAfter(TimeSpan.FromSeconds(Math.Clamp(cfg.TimeoutSeconds, 1, 30)));

        try
        {
            using HttpResponseMessage response = await httpClient
                .PostAsJsonAsync(endpoint, payload, timeoutCts.Token)
                .ConfigureAwait(false);

            if (!response.IsSuccessStatusCode)
            {
                logger.LogWarning(
                    "PhoBERT moderation API returned HTTP {StatusCode} for comment {CommentId}. Failing open.",
                    (int)response.StatusCode,
                    job.CommentId);
                return null;
            }

            return await response.Content
                .ReadFromJsonAsync<PhoBertModerationResponse>(cancellationToken: timeoutCts.Token)
                .ConfigureAwait(false);
        }
        catch (OperationCanceledException) when (ct.IsCancellationRequested)
        {
            throw;
        }
        catch (Exception ex)
        {
            logger.LogWarning(
                ex,
                "PhoBERT moderation API call failed for comment {CommentId} (endpoint={Endpoint}). Failing open.",
                job.CommentId,
                endpoint);
            return null;
        }
    }
}
