using BrainMemo.BuildingBlocks.Abstractions.Events;
using BrainMemo.Moderation.Contracts.Events;
using BrainMemo.Notification.Application.Abstractions;
using BrainMemo.Notification.Domain.Enums;
using BrainMemo.SharedKernel.Time;
using Microsoft.Extensions.Logging;

namespace BrainMemo.Notification.Application.EventHandlers;

public sealed class ReportResolvedEventHandler(
    INotificationRepository notificationRepository,
    IClock clock,
    ILogger<ReportResolvedEventHandler> logger) : IIntegrationEventHandler<ReportResolved>
{
    public async Task HandleAsync(ReportResolved @event, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(@event);

        bool isAccepted = string.Equals(@event.Decision, "ACCEPTED", StringComparison.OrdinalIgnoreCase);

        if (isAccepted && @event.Sanctions.Count > 0 && @event.ReportedUserId != Guid.Empty)
        {
            SanctionEventItemDto primarySanction = @event.Sanctions[0];
            object sanctionPayload = ModerationNotificationBuilder.BuildSanctionPayload(
                primarySanction.SanctionId,
                primarySanction.Type,
                primarySanction.TargetType,
                primarySanction.TargetId,
                primarySanction.ObjectLabel,
                string.IsNullOrWhiteSpace(primarySanction.Reason) ? @event.Reason : primarySanction.Reason,
                primarySanction.ExpiresAt,
                @event.ReportId);

            await ModerationNotificationBuilder.TryCreateAndSaveAsync(
                notificationRepository,
                @event.EventId,
                @event.ReportedUserId,
                NotificationType.Sanction,
                sanctionPayload,
                clock.UtcNow,
                logger,
                ct).ConfigureAwait(false);
        }

        if (@event.ReporterUserId.HasValue
            && @event.ReporterUserId.Value != Guid.Empty
            && @event.ReporterUserId.Value != @event.ReportedUserId)
        {
            object reportResultPayload = new
            {
                subtype = isAccepted ? "REPORT_ACCEPTED" : "REPORT_REJECTED",
                reportId = @event.ReportId,
                decision = isAccepted ? "ACCEPTED" : "REJECTED",
                reason = @event.Reason,
            };

            await ModerationNotificationBuilder.TryCreateAndSaveAsync(
                notificationRepository,
                @event.EventId,
                @event.ReporterUserId.Value,
                NotificationType.ReportResult,
                reportResultPayload,
                clock.UtcNow,
                logger,
                ct).ConfigureAwait(false);
        }
    }
}

public sealed class SanctionLiftedEventHandler(
    INotificationRepository notificationRepository,
    IClock clock,
    ILogger<SanctionLiftedEventHandler> logger) : IIntegrationEventHandler<SanctionLifted>
{
    public async Task HandleAsync(SanctionLifted @event, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(@event);

        string normalizedType = ModerationNotificationBuilder.NormalizeSanctionCode(@event.Type);
        object payload = new
        {
            subtype = "SANCTION_LIFTED",
            sanctionId = @event.SanctionId,
            sanctionType = normalizedType,
            targetType = @event.TargetType,
            targetId = @event.TargetId,
            courseId = string.Equals(@event.TargetType, "COURSE", StringComparison.OrdinalIgnoreCase)
                ? @event.TargetId
                : (Guid?)null,
            reason = @event.Reason,
        };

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
