using System.Text.Json;
using BrainMemo.BuildingBlocks.Abstractions.Cqrs;
using BrainMemo.Identity.Contracts;
using BrainMemo.Notification.Application.Abstractions;
using BrainMemo.Notification.Domain.Entities;
using BrainMemo.Notification.Domain.Enums;
using BrainMemo.SharedKernel.Pagination;
using BrainMemo.SharedKernel.Results;
using BrainMemo.SharedKernel.Time;

namespace BrainMemo.Notification.Application.Commands.CreateAnnouncement;

internal sealed class CreateAnnouncementCommandHandler(
    IAnnouncementRepository announcementRepository,
    IClock clock,
    INotificationRepository? notificationRepository = null,
    IIdentityContract? identityContract = null) : ICommandHandler<CreateAnnouncementCommand, Guid>
{
    private const int BatchSize = 200;

    public async Task<Result<Guid>> Handle(CreateAnnouncementCommand request, CancellationToken cancellationToken)
    {
        DateTimeOffset utcNow = clock.UtcNow;
        Guid id = Guid.NewGuid();

        Result<Announcement> createResult = Announcement.Create(
            id,
            request.Title,
            request.Body,
            request.CreatedByUserId,
            utcNow);

        if (createResult.IsFailure)
        {
            return createResult.Error;
        }

        Announcement announcement = createResult.Value;

        Result addResult = await announcementRepository
            .AddAsync(announcement, cancellationToken)
            .ConfigureAwait(false);

        if (addResult.IsFailure)
        {
            return addResult.Error;
        }

        if (identityContract is not null && notificationRepository is not null)
        {
            string payloadJson = JsonSerializer.Serialize(new
            {
                subtype = "SYSTEM_ANNOUNCEMENT",
                announcementId = announcement.Id,
                title = announcement.Title,
                body = announcement.Body,
            });

            int dispatchedCount = 0;
            Guid? afterId = null;

            for (int pageIndex = 0; pageIndex < 500; pageIndex++)
            {
                Result<Page<Guid>> pageResult = await identityContract
                    .ListActiveUserIds(afterId, BatchSize, cancellationToken)
                    .ConfigureAwait(false);

                if (pageResult.IsFailure || pageResult.Value.Items.Count == 0)
                {
                    break;
                }

                foreach (Guid recipientUserId in pageResult.Value.Items)
                {
                    if (recipientUserId == Guid.Empty)
                    {
                        continue;
                    }

                    Result<NotificationItem> notificationResult = NotificationItem.Create(
                        id: Guid.NewGuid(),
                        recipientUserId: recipientUserId,
                        type: NotificationType.SystemAnnouncement,
                        payloadJson: payloadJson,
                        sourceEventId: announcement.Id,
                        announcementId: announcement.Id,
                        utcNow: utcNow);

                    if (notificationResult.IsSuccess)
                    {
                        await notificationRepository
                            .AddNotificationAsync(notificationResult.Value, cancellationToken)
                            .ConfigureAwait(false);
                        dispatchedCount++;
                    }
                }

                Guid? nextAfterId = pageResult.Value.AfterId ?? pageResult.Value.Items[^1];
                if (!pageResult.Value.HasMore || nextAfterId is null || nextAfterId == afterId)
                {
                    break;
                }

                afterId = nextAfterId;
            }

            announcement.MarkDispatched(dispatchedCount, utcNow);
            await notificationRepository.SaveChangesAsync(cancellationToken).ConfigureAwait(false);
        }

        return id;
    }
}
