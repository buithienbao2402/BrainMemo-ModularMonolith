using BrainMemo.BuildingBlocks.Abstractions.Events;
using BrainMemo.Identity.Application.Abstractions;
using BrainMemo.Identity.Application.Admin.DTOs;
using BrainMemo.Identity.Contracts.Events;
using BrainMemo.Identity.Domain.Entities;
using BrainMemo.Identity.Domain.Enums;
using BrainMemo.SharedKernel.Domain;
using BrainMemo.SharedKernel.Results;
using BrainMemo.SharedKernel.Time;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;

namespace BrainMemo.Identity.Infrastructure.Persistence;

public sealed class IdentityAdminRepository(
    IdentityDbContext dbContext,
    IClock clock,
    IEventBus? eventBus = null) : IIdentityAdminRepository
{
    public Task<AdminUserListResponse> ListUsersAsync(
        int page,
        int pageSize,
        string? search,
        string? status,
        CancellationToken ct = default)
        => ListUsersAsync(page, pageSize, search, status, null, ct);

    public async Task<AdminUserListResponse> ListUsersAsync(
        int page,
        int pageSize,
        string? search,
        string? status,
        string? role,
        CancellationToken ct = default)
    {
        DateTimeOffset utcNow = clock.UtcNow;
        IQueryable<User> query = dbContext.Users.AsNoTracking();

        if (!string.IsNullOrWhiteSpace(search))
        {
            string s = search.Trim();
            if (Guid.TryParse(s, out Guid parsedUserId))
            {
                query = query.Where(u => u.Id == parsedUserId || u.Email.Contains(s));
            }
            else
            {
                query = query.Where(u => u.Email.Contains(s));
            }
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            string normStatus = status.Trim().ToUpperInvariant();
            if (normStatus == "LOCKED")
            {
                query = query.Where(u =>
                    u.AccountStatus == AccountStatus.LockedPermanent
                    || (u.AccountStatus == AccountStatus.LockedTemporary && (u.LockedUntil == null || u.LockedUntil > utcNow)));
            }
            else if (normStatus == "ACTIVE")
            {
                query = query.Where(u =>
                    u.AccountStatus == AccountStatus.Active
                    || (u.AccountStatus == AccountStatus.LockedTemporary && u.LockedUntil != null && u.LockedUntil <= utcNow));
            }
            else if (normStatus == "LOCKED_TEMPORARY")
            {
                query = query.Where(u =>
                    u.AccountStatus == AccountStatus.LockedTemporary
                    && (u.LockedUntil == null || u.LockedUntil > utcNow));
            }
            else if (normStatus == "LOCKED_PERMANENT")
            {
                query = query.Where(u => u.AccountStatus == AccountStatus.LockedPermanent);
            }
            else if (Enum.TryParse<AccountStatus>(normStatus.Replace("_", string.Empty), true, out AccountStatus parsedStatus))
            {
                query = query.Where(u => u.AccountStatus == parsedStatus);
            }
        }

        int totalBeforeRole = await query.CountAsync(ct).ConfigureAwait(false);
        int totalAdmins = await query
            .CountAsync(u => dbContext.AdminGrants.Any(g => g.UserId == u.Id && g.RevokedAt == null), ct)
            .ConfigureAwait(false);
        int totalRegularUsers = Math.Max(0, totalBeforeRole - totalAdmins);

        if (!string.IsNullOrWhiteSpace(role))
        {
            string normRole = role.Trim().ToUpperInvariant();
            if (normRole == "ADMIN")
            {
                query = query.Where(u => dbContext.AdminGrants.Any(g => g.UserId == u.Id && g.RevokedAt == null));
            }
            else if (normRole == "USER")
            {
                query = query.Where(u => !dbContext.AdminGrants.Any(g => g.UserId == u.Id && g.RevokedAt == null));
            }
        }

        int total = await query.CountAsync(ct).ConfigureAwait(false);
        int totalPages = (int)Math.Ceiling(total / (double)pageSize);

        List<User> users = await query
            .OrderByDescending(u => u.CreatedAt)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct)
            .ConfigureAwait(false);

        List<Guid> userIds = users.Select(u => u.Id).ToList();

        HashSet<Guid> activeAdminIds = (await dbContext.AdminGrants
            .AsNoTracking()
            .Where(g => g.RevokedAt == null && userIds.Contains(g.UserId))
            .Select(g => g.UserId)
            .ToListAsync(ct)
            .ConfigureAwait(false))
            .ToHashSet();

        List<AdminUserDto> dtos = users.Select(u =>
        {
            bool isExpired = u.IsTemporaryLockExpired(utcNow);
            string effectiveStatus = isExpired ? "ACTIVE" : u.AccountStatus.ToDatabaseValue();
            DateTimeOffset? effectiveUntil = isExpired ? null : u.LockedUntil;
            string? effectiveReason = isExpired ? null : u.LockReason;
            DateTimeOffset? effectiveLockedAt = isExpired ? null : u.LockedAt;

            return new AdminUserDto(
                u.Id,
                u.Email,
                effectiveStatus,
                effectiveUntil,
                activeAdminIds.Contains(u.Id),
                u.IsEmailVerified,
                u.CreatedAt,
                effectiveReason,
                effectiveLockedAt);
        }).ToList();

        return new AdminUserListResponse(
            dtos,
            new PageMetaDto(page, pageSize, total, totalPages),
            totalAdmins,
            totalRegularUsers);
    }

    public async Task<User?> FindUserByIdAsync(Guid userId, CancellationToken ct = default)
    {
        return await dbContext.Users
            .FirstOrDefaultAsync(u => u.Id == userId, ct)
            .ConfigureAwait(false);
    }

    public async Task<bool> IsUserAdminAsync(Guid userId, CancellationToken ct = default)
    {
        return await dbContext.AdminGrants
            .AsNoTracking()
            .AnyAsync(g => g.UserId == userId && g.RevokedAt == null, ct)
            .ConfigureAwait(false);
    }

    public async Task<Result> GrantAdminRoleAsync(
        Guid targetUserId,
        Guid actorAdminId,
        DateTimeOffset utcNow,
        CancellationToken ct = default)
    {
        User? user = await dbContext.Users
            .FirstOrDefaultAsync(u => u.Id == targetUserId, ct)
            .ConfigureAwait(false);

        if (user is null)
        {
            return Error.NotFound("Không tìm thấy người dùng.");
        }

        bool alreadyAdmin = await dbContext.AdminGrants
            .AnyAsync(g => g.UserId == targetUserId && g.RevokedAt == null, ct)
            .ConfigureAwait(false);

        if (alreadyAdmin)
        {
            // Idempotent success
            return Result.Success();
        }

        Result<AdminGrant> grantResult = AdminGrant.Create(
            Guid.NewGuid(),
            targetUserId,
            utcNow,
            actorAdminId);

        if (grantResult.IsFailure)
        {
            return grantResult.Error;
        }

        dbContext.AdminGrants.Add(grantResult.Value);
        await dbContext.SaveChangesAsync(ct).ConfigureAwait(false);

        if (eventBus is not null)
        {
            await eventBus.Publish(
                new AdminRoleChanged(
                    UuidV7.NewGuid(utcNow),
                    utcNow,
                    targetUserId,
                    user.Email,
                    Granted: true,
                    actorAdminId),
                ct).ConfigureAwait(false);
        }

        return Result.Success();
    }

    public async Task<Result> RevokeAdminRoleAsync(
        Guid targetUserId,
        Guid actorAdminId,
        DateTimeOffset utcNow,
        CancellationToken ct = default)
    {
        bool relational = dbContext.Database.IsRelational();
        IDbContextTransaction? tx = null;

        if (relational && dbContext.Database.CurrentTransaction is null)
        {
            tx = await dbContext.Database.BeginTransactionAsync(ct).ConfigureAwait(false);
        }

        try
        {
            // 1. Lock active admin grant rows in deterministic order (THIET_KE_CSDL §3.1.6.2)
            List<AdminGrant> activeGrants = relational
                ? await dbContext.AdminGrants
                    .FromSqlRaw(
                        "SELECT id, user_id, granted_at, granted_by_user_id, revoked_at, revoked_by_user_id, active_marker "
                        + "FROM idn_admin_grant WHERE active_marker = 1 ORDER BY id FOR UPDATE")
                    .ToListAsync(ct)
                    .ConfigureAwait(false)
                : await dbContext.AdminGrants
                    .Where(g => g.RevokedAt == null)
                    .OrderBy(g => g.Id)
                    .ToListAsync(ct)
                    .ConfigureAwait(false);

            AdminGrant? targetGrant = activeGrants.FirstOrDefault(g => g.UserId == targetUserId);
            if (targetGrant is null)
            {
                // Not an active admin
                return Error.Conflict(ErrorCodes.InvalidState, "Người dùng không phải là quản trị viên hoặc đã bị thu hồi quyền.");
            }

            // 2. Enforce LAST_ADMIN check: ensure there is at least one other active admin
            List<Guid> otherAdminUserIds = activeGrants
                .Where(g => g.UserId != targetUserId)
                .Select(g => g.UserId)
                .Distinct()
                .ToList();

            if (otherAdminUserIds.Count == 0)
            {
                return Error.Conflict(
                    ErrorCodes.LastAdmin,
                    "Không thể thu hồi quyền của quản trị viên cuối cùng của hệ thống.");
            }

            // Verify at least one other admin is effectively active
            List<User> otherAdmins = await dbContext.Users
                .Where(u => otherAdminUserIds.Contains(u.Id))
                .ToListAsync(ct)
                .ConfigureAwait(false);

            bool hasAnotherActiveAdmin = otherAdmins.Any(u =>
                u.AccountStatus == AccountStatus.Active
                || u.IsTemporaryLockExpired(utcNow));

            if (!hasAnotherActiveAdmin)
            {
                return Error.Conflict(
                    ErrorCodes.LastAdmin,
                    "Không thể thu hồi quyền của quản trị viên cuối cùng của hệ thống.");
            }

            // 3. Revoke grant
            Result revokeResult = targetGrant.Revoke(utcNow, actorAdminId);
            if (revokeResult.IsFailure)
            {
                return revokeResult;
            }

            string? targetEmail = await dbContext.Users
                .AsNoTracking()
                .Where(u => u.Id == targetUserId)
                .Select(u => u.Email)
                .FirstOrDefaultAsync(ct)
                .ConfigureAwait(false);

            await dbContext.SaveChangesAsync(ct).ConfigureAwait(false);

            if (tx is not null)
            {
                await tx.CommitAsync(ct).ConfigureAwait(false);
            }

            if (eventBus is not null)
            {
                await eventBus.Publish(
                    new AdminRoleChanged(
                        UuidV7.NewGuid(utcNow),
                        utcNow,
                        targetUserId,
                        targetEmail,
                        Granted: false,
                        actorAdminId),
                    ct).ConfigureAwait(false);
            }

            return Result.Success();
        }
        catch
        {
            if (tx is not null)
            {
                await tx.RollbackAsync(CancellationToken.None).ConfigureAwait(false);
            }
            throw;
        }
        finally
        {
            if (tx is not null)
            {
                await tx.DisposeAsync().ConfigureAwait(false);
            }
        }
    }
}
