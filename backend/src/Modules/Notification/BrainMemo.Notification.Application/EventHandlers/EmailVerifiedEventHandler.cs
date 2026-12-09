using System.Text.Json;
using BrainMemo.BuildingBlocks.Abstractions.Events;
using BrainMemo.Identity.Contracts.Events;
using BrainMemo.Notification.Application.Abstractions;
using BrainMemo.Notification.Domain.Entities;
using BrainMemo.Notification.Domain.Enums;
using BrainMemo.SharedKernel.Results;
using BrainMemo.SharedKernel.Time;
using Microsoft.Extensions.Logging;

namespace BrainMemo.Notification.Application.EventHandlers;

public sealed class EmailVerifiedEventHandler(
    INotificationRepository notificationRepository,
    IClock clock,
    ILogger<EmailVerifiedEventHandler> logger) : IIntegrationEventHandler<EmailVerified>
{
    public async Task HandleAsync(EmailVerified @event, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(@event);
        if (@event.UserId == Guid.Empty) return;

        try
        {
            bool exists = await notificationRepository
                .ExistsByEventAndRecipientAsync(@event.EventId, @event.UserId, ct)
                .ConfigureAwait(false);

            if (exists) return;

            string payloadJson = JsonSerializer.Serialize(new
            {
                subtype = "ACCOUNT_VERIFIED",
            });

            Result<NotificationItem> itemResult = NotificationItem.Create(
                id: Guid.NewGuid(),
                recipientUserId: @event.UserId,
                type: NotificationType.ReportResult,
                payloadJson: payloadJson,
                sourceEventId: @event.EventId,
                announcementId: null,
                utcNow: clock.UtcNow);

            if (itemResult.IsSuccess)
            {
                await notificationRepository.AddNotificationAsync(itemResult.Value, ct).ConfigureAwait(false);
                await notificationRepository.SaveChangesAsync(ct).ConfigureAwait(false);
            }
        }
        catch (Exception ex)
        {
            logger.LogError(ex, "Failed to create EmailVerified notification for user {UserId}.", @event.UserId);
        }
    }
}
