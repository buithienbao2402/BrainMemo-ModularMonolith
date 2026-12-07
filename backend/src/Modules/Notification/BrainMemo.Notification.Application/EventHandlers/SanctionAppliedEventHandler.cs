using System.Text.Json;
using BrainMemo.BuildingBlocks.Abstractions.Events;
using BrainMemo.Moderation.Contracts.Events;
using BrainMemo.Notification.Application.Abstractions;
using BrainMemo.Notification.Domain.Entities;
using BrainMemo.Notification.Domain.Enums;
using BrainMemo.SharedKernel.Results;
using BrainMemo.SharedKernel.Time;
using Microsoft.Extensions.Logging;

namespace BrainMemo.Notification.Application.EventHandlers;

internal static class ModerationNotificationBuilder
{
    public static async Task TryCreateAndSaveAsync(
        INotificationRepository repository,
        Guid sourceEventId,
        Guid recipientUserId,
        NotificationType type,
        object payload,
        DateTimeOffset utcNow,
        ILogger logger,
        CancellationToken ct)
    {
        if (recipientUserId == Guid.Empty)
        {
            return;
        }

        try
        {
            bool exists = await repository
                .ExistsByEventAndRecipientAsync(sourceEventId, recipientUserId, ct)
                .ConfigureAwait(false);

            if (exists)
            {
                return;
            }

            Result<NotificationItem> itemResult = NotificationItem.Create(
                id: Guid.NewGuid(),
                recipientUserId: recipientUserId,
                type: type,
                payloadJson: JsonSerializer.Serialize(payload),
                sourceEventId: sourceEventId,
                announcementId: null,
                utcNow: utcNow);

            if (itemResult.IsSuccess)
            {
                Result addResult = await repository.AddNotificationAsync(itemResult.Value, ct).ConfigureAwait(false);
                if (addResult.IsSuccess)
                {
                    await repository.SaveChangesAsync(ct).ConfigureAwait(false);
                }
            }
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to persist moderation notification for Recipient {UserId}, Event {EventId}.", recipientUserId, sourceEventId);
        }
    }

    public static object BuildSanctionPayload(
        Guid sanctionId,
        string? sanctionType,
        string? targetType,
        Guid? targetId,
        string? objectLabel,
        string? reason,
        DateTimeOffset? expiresAt,
        Guid? reportId = null)
    {
        string normalizedType = NormalizeSanctionCode(sanctionType);
        string normalizedTargetType = NormalizeTargetType(targetType, normalizedType);
        Guid? courseId = normalizedTargetType == "COURSE" && normalizedType != "COURSE_PERMANENT_DELETE"
            ? targetId
            : null;

        return new
        {
            subtype = normalizedType,
            sanctionId,
            sanctionType = normalizedType,
            targetType = normalizedTargetType,
            targetId,
            courseId,
            objectLabel,
            reason,
            expiresAt,
            reportId,
        };
    }

    public static string NormalizeSanctionCode(string? raw) => (raw ?? string.Empty).Trim().ToUpperInvariant() switch
    {
        "COMMENTDELETE" or "COMMENT_DELETE" => "COMMENT_DELETE",
        "COURSEHIDE" or "COURSE_HIDE" => "COURSE_HIDE",
        "ACCOUNTLOCKTEMPORARY" or "ACCOUNT_LOCK_TEMPORARY" => "ACCOUNT_LOCK_TEMPORARY",
        "ACCOUNTLOCKPERMANENT" or "ACCOUNT_LOCK_PERMANENT" => "ACCOUNT_LOCK_PERMANENT",
        "COURSEPERMANENTDELETE" or "COURSE_PERMANENT_DELETE" => "COURSE_PERMANENT_DELETE",
        _ => (raw ?? string.Empty).Trim().ToUpperInvariant(),
    };

    private static string NormalizeTargetType(string? raw, string normalizedSanctionType)
    {
        string value = (raw ?? string.Empty).Trim().ToUpperInvariant();
        if (!string.IsNullOrEmpty(value))
        {
            return value == "ACCOUNT" ? "USER" : value;
        }

        return normalizedSanctionType switch
        {
            "COMMENT_DELETE" => "COMMENT",
            "COURSE_HIDE" or "COURSE_PERMANENT_DELETE" => "COURSE",
            _ => "USER",
        };
    }
}

public sealed class SanctionAppliedEventHandler(
    INotificationRepository notificationRepository,
    IClock clock,
    ILogger<SanctionAppliedEventHandler> logger) : IIntegrationEventHandler<SanctionApplied>
{
    public async Task HandleAsync(SanctionApplied @event, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(@event);

        object payload = ModerationNotificationBuilder.BuildSanctionPayload(
            @event.SanctionId,
            @event.Type,
            @event.TargetType,
            @event.TargetId,
            @event.ObjectLabel,
            @event.Reason,
            @event.ExpiresAt);

        await ModerationNotificationBuilder.TryCreateAndSaveAsync(
            notificationRepository,
            @event.EventId,
            @event.SubjectUserId,
            NotificationType.Sanction,
            payload,
            clock.UtcNow,
            logger,
            ct).ConfigureAwait(false);
    }
}
