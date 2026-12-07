using BrainMemo.BuildingBlocks.Abstractions.Events;
using BrainMemo.Identity.Contracts.Events;
using BrainMemo.Moderation.Application.Abstractions;
using BrainMemo.Moderation.Contracts.Enums;
using BrainMemo.Moderation.Domain.Entities;
using BrainMemo.Moderation.Infrastructure.Persistence;
using BrainMemo.SharedKernel.Results;
using Microsoft.Extensions.Logging;

namespace BrainMemo.Moderation.Infrastructure.EventHandlers;

public sealed class AdminRoleChangedEventHandler(
    ModerationDbContext dbContext,
    IModerationRepository repository,
    ILogger<AdminRoleChangedEventHandler> logger) : IIntegrationEventHandler<AdminRoleChanged>
{
    public async Task HandleAsync(AdminRoleChanged @event, CancellationToken ct)
    {
        if (@event.ActorAdminId == Guid.Empty)
        {
            logger.LogWarning("Skipped audit log for AdminRoleChanged event {EventId} without ActorAdminId", @event.EventId);
            return;
        }

        AuditAction action = @event.Granted
            ? AuditAction.AdminRoleGranted
            : AuditAction.AdminRoleRevoked;

        string reason = @event.Granted
            ? "Cấp quyền Quản trị viên (Admin)"
            : "Thu hồi quyền Quản trị viên (Admin)";

        Result<AuditLog> auditLog = AuditLog.Create(
            Guid.NewGuid(),
            AuditActorType.Admin,
            @event.ActorAdminId,
            action,
            AuditObjectType.User,
            @event.TargetUserId,
            @event.TargetUserEmail,
            reason,
            null,
            null,
            null,
            @event.OccurredAt);

        if (auditLog.IsSuccess)
        {
            await repository.AddAuditLogAsync(auditLog.Value, ct).ConfigureAwait(false);
            await dbContext.SaveChangesAsync(ct).ConfigureAwait(false);
            logger.LogInformation(
                "Recorded admin role change audit ({Action}) for user {UserId} by admin {AdminId}",
                action,
                @event.TargetUserId,
                @event.ActorAdminId);
        }
    }
}
