using BrainMemo.BuildingBlocks.Abstractions.Events;
using BrainMemo.Identity.Contracts.Events;
using BrainMemo.Moderation.Application.Abstractions;
using BrainMemo.Moderation.Contracts.Enums;
using BrainMemo.Moderation.Domain.Entities;
using BrainMemo.Moderation.Infrastructure.Persistence;
using BrainMemo.SharedKernel.Results;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;

namespace BrainMemo.Moderation.Infrastructure.EventHandlers;

public sealed class AccountUnlockedEventHandler(
    ModerationDbContext dbContext,
    IModerationRepository repository,
    ILogger<AccountUnlockedEventHandler> logger) : IIntegrationEventHandler<AccountUnlocked>
{
    public async Task HandleAsync(AccountUnlocked @event, CancellationToken ct)
    {
        if (@event.Kind == UnlockKind.Manual && !@event.FromDirectAdmin)
        {
            // Manual unlock via LiftSanctionCommandHandler already lifts the sanction and writes its audit log.
            return;
        }

        bool isManualAdminUnlock = @event.Kind == UnlockKind.Manual && @event.FromDirectAdmin;
        string reason = string.IsNullOrWhiteSpace(@event.Reason)
            ? (isManualAdminUnlock ? "Mở khóa tài khoản bởi quản trị viên" : "Tự động gỡ khi hết hạn khóa tài khoản")
            : @event.Reason.Trim();
        LiftKind liftKind = isManualAdminUnlock ? LiftKind.Manual : LiftKind.Expired;

        Sanction? sanction = null;
        if (@event.SanctionId != Guid.Empty)
        {
            sanction = await dbContext.Sanctions
                .FirstOrDefaultAsync(s => s.Id == @event.SanctionId && s.LiftedAt == null, ct)
                .ConfigureAwait(false);
        }

        if (sanction is null)
        {
            sanction = await dbContext.Sanctions
                .Where(s =>
                    s.SubjectUserId == @event.UserId
                    && s.LiftedAt == null
                    && (s.SanctionType == SanctionType.AccountLockTemporary || s.SanctionType == SanctionType.AccountLockPermanent))
                .OrderByDescending(s => s.AppliedAt)
                .FirstOrDefaultAsync(ct)
                .ConfigureAwait(false);
        }

        if (sanction is not null)
        {
            sanction.Lift(
                isManualAdminUnlock ? @event.ActorAdminId : null,
                reason,
                liftKind,
                @event.OccurredAt);
        }
        else if (!isManualAdminUnlock)
        {
            // Keep AutoExpired behavior focused on tracked sanctions unless triggered manually by admin.
            return;
        }

        AuditActorType actorType = isManualAdminUnlock && @event.ActorAdminId is { } adminId && adminId != Guid.Empty
            ? AuditActorType.Admin
            : AuditActorType.System;
        Guid? actorUserId = actorType == AuditActorType.Admin ? @event.ActorAdminId : null;

        Result<AuditLog> auditLog = AuditLog.Create(
            Guid.NewGuid(),
            actorType,
            actorUserId,
            AuditAction.AccountUnlocked,
            AuditObjectType.User,
            @event.UserId,
            @event.UserEmail,
            reason,
            null,
            sanction?.ReportId,
            sanction?.Id,
            @event.OccurredAt);

        if (auditLog.IsSuccess)
        {
            await repository.AddAuditLogAsync(auditLog.Value, ct).ConfigureAwait(false);
        }

        await dbContext.SaveChangesAsync(ct).ConfigureAwait(false);
        logger.LogInformation(
            "Recorded account unlock audit for user {UserId} (SanctionId={SanctionId}, Kind={Kind})",
            @event.UserId,
            sanction?.Id,
            @event.Kind);
    }
}
