using BrainMemo.Course.Contracts;
using BrainMemo.Identity.Contracts;
using BrainMemo.Moderation.Application.Abstractions;
using BrainMemo.Moderation.Application.DTOs;
using BrainMemo.SharedKernel.Results;
using BrainMemo.SharedKernel.Time;
using MediatR;

namespace BrainMemo.Moderation.Application.Queries.GetDashboard;

public sealed record GetModerationDashboardQuery : IRequest<Result<ModerationDashboardDto>>;

public sealed class GetModerationDashboardQueryHandler(
    IModerationRepository repository,
    IClock clock,
    ICourseContract? courseContract = null,
    IIdentityContract? identityContract = null) : IRequestHandler<GetModerationDashboardQuery, Result<ModerationDashboardDto>>
{
    public async Task<Result<ModerationDashboardDto>> Handle(GetModerationDashboardQuery query, CancellationToken ct)
    {
        DateTimeOffset utcNow = clock.UtcNow;
        ModerationDashboardDto stats = await repository.GetDashboardStatsAsync(utcNow, ct).ConfigureAwait(false);

        int pendingReviews = 0;
        if (courseContract != null)
        {
            var reviewResult = courseContract.CountPendingCourseReviews();
            if (reviewResult.IsSuccess)
            {
                pendingReviews = reviewResult.Value;
            }
        }

        IReadOnlyList<object> lockedUsers = stats.LockedUsers;
        int lockedUsersCount = stats.LockedUsersCount;
        if (identityContract != null)
        {
            Result<LockedUsersOverviewDto> lockedOverview = await identityContract
                .GetLockedUsersOverview(10, ct)
                .ConfigureAwait(false);
            if (lockedOverview.IsSuccess)
            {
                lockedUsersCount = lockedOverview.Value.TotalLockedCount;
                lockedUsers = lockedOverview.Value.RecentLockedUsers
                    .Select(u => (object)new
                    {
                        id = u.UserId,
                        targetId = u.UserId,
                        subjectUserId = u.UserId,
                        email = u.Email,
                        type = u.AccountStatus,
                        reason = u.LockReason,
                        appliedAt = u.LockedAt,
                        expiresAt = u.LockedUntil,
                    })
                    .ToList();
            }
        }

        return Result.Success(stats with
        {
            PendingCourseReviews = pendingReviews,
            PendingCourseReviewsCount = pendingReviews,
            PendingAiFlagsCount = 0,
            LockedUsers = lockedUsers,
            LockedUsersCount = lockedUsersCount,
        });
    }
}
