using BrainMemo.BuildingBlocks.Abstractions.Events;
using BrainMemo.Identity.Contracts;
using BrainMemo.Identity.Contracts.Events;
using BrainMemo.Moderation.Application.Abstractions;
using BrainMemo.Moderation.Contracts.Enums;
using BrainMemo.Moderation.Domain.Entities;
using BrainMemo.Moderation.Infrastructure.Persistence;
using BrainMemo.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace BrainMemo.Moderation.Infrastructure.EventHandlers;

public sealed class AccountLockedEventHandler(
    ModerationDbContext dbContext,
    IModerationRepository repository,
    ILogger<AccountLockedEventHandler> logger) : IIntegrationEventHandler<AccountLocked>
{
    public async Task HandleAsync(AccountLocked @event, CancellationToken ct)
    {
        if (!@event.FromDirectAdmin)
        {
            // Locks triggered by ApplySanctionCommand or ResolveReportCommand already record Sanction + AuditLog in Moderation.
            return;
        }

        if (@event.ActorAdminId is not { } actorAdminId || actorAdminId == Guid.Empty)
        {
            logger.LogWarning("Skipped audit log for direct AccountLocked event {EventId} without ActorAdminId", @event.EventId);
            return;
        }

        SanctionType sanctionType = @event.Type == LockType.Permanent
            ? SanctionType.AccountLockPermanent
            : SanctionType.AccountLockTemporary;

        AuditAction auditAction = @event.Type == LockType.Permanent
            ? AuditAction.AccountLockedPermanent
            : AuditAction.AccountLockedTemporary;

        string reason = string.IsNullOrWhiteSpace(@event.Reason)
            ? "Khóa tài khoản bởi quản trị viên"
            : @event.Reason.Trim();

        Guid? recordedSanctionId = null;
        bool sanctionExists = await dbContext.Sanctions
            .AnyAsync(s => s.Id == @event.SanctionId, ct)
            .ConfigureAwait(false);

        if (!sanctionExists)
        {
            List<Sanction> priorActiveLocks = await dbContext.Sanctions
                .Where(s =>
                    s.SubjectUserId == @event.UserId
                    && s.LiftedAt == null
                    && (s.SanctionType == SanctionType.AccountLockTemporary || s.SanctionType == SanctionType.AccountLockPermanent))
                .ToListAsync(ct)
                .ConfigureAwait(false);

            foreach (Sanction priorLock in priorActiveLocks)
            {
                priorLock.Lift(actorAdminId, "Cập nhật quyết định khóa tài khoản mới", LiftKind.Manual, @event.OccurredAt);
            }

            Result<Sanction> sanctionResult = Sanction.Create(
                @event.SanctionId,
                null,
                sanctionType,
                SanctionTargetType.User,
                @event.UserId,
                @event.UserId,
                reason,
                actorAdminId,
                @event.Until,
                @event.OccurredAt);

            if (sanctionResult.IsSuccess)
            {
                await repository.AddSanctionAsync(sanctionResult.Value, ct).ConfigureAwait(false);
                recordedSanctionId = sanctionResult.Value.Id;
            }
        }
        else
        {
            recordedSanctionId = @event.SanctionId;
        }

        Result<AuditLog> auditLog = AuditLog.Create(
            Guid.NewGuid(),
            AuditActorType.Admin,
            actorAdminId,
            auditAction,
            AuditObjectType.User,
            @event.UserId,
            @event.UserEmail,
            reason,
            null,
            null,
            recordedSanctionId,
            @event.OccurredAt);

        if (auditLog.IsSuccess)
        {
            await repository.AddAuditLogAsync(auditLog.Value, ct).ConfigureAwait(false);
        }

        await dbContext.SaveChangesAsync(ct).ConfigureAwait(false);
        logger.LogInformation("Recorded direct admin account lock audit for user {UserId} by admin {AdminId}", @event.UserId, actorAdminId);
    }
}
