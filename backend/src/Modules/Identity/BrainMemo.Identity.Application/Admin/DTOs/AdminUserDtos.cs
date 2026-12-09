using BrainMemo.Identity.Contracts;

namespace BrainMemo.Identity.Application.Admin.DTOs;

public sealed record AdminUserDto(
    Guid Id,
    string Email,
    string AccountStatus,
    DateTimeOffset? LockedUntil,
    bool IsAdmin,
    bool EmailVerified,
    DateTimeOffset CreatedAt,
    string? LockReason = null,
    DateTimeOffset? LockedAt = null);

public sealed record PageMetaDto(
    int Page,
    int PageSize,
    int Total,
    int TotalPages);

public sealed record AdminUserListResponse(
    IReadOnlyList<AdminUserDto> Items,
    PageMetaDto Meta,
    int? TotalAdmins = null,
    int? TotalRegularUsers = null);

public sealed record AdminLockUserRequest(
    LockType Type,
    DateTimeOffset? Until,
    string Reason);

public sealed record AdminUnlockUserRequest(
    string Reason);
