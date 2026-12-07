using BrainMemo.BuildingBlocks.Abstractions.Cqrs;
using BrainMemo.Content.Application.Abstractions;
using BrainMemo.Content.Contracts.Dtos;
using BrainMemo.Course.Contracts;
using BrainMemo.Course.Contracts.Dtos;
using BrainMemo.Course.Contracts.Enums;
using BrainMemo.Identity.Contracts;
using BrainMemo.Profile.Contracts;
using BrainMemo.Profile.Contracts.Dtos;
using BrainMemo.SharedKernel.Results;

namespace BrainMemo.Content.Application.Queries.Questions;

public sealed record ListQuizExceptionsQuery(
    Guid CourseId,
    Guid QuizBlockId,
    Guid RequesterUserId) : IQuery<IReadOnlyList<QuizExceptionDto>>;

public sealed class ListQuizExceptionsQueryHandler(
    IContentRepository contentRepository,
    ICourseContract courseContract,
    IIdentityContract? identityContract = null,
    IProfileContract? profileContract = null) : IQueryHandler<ListQuizExceptionsQuery, IReadOnlyList<QuizExceptionDto>>
{
    public async Task<Result<IReadOnlyList<QuizExceptionDto>>> Handle(ListQuizExceptionsQuery request, CancellationToken cancellationToken)
    {
        Result<CourseAccessDto> accessResult = courseContract.GetCourseAccess(
            request.CourseId,
            request.RequesterUserId,
            AccessPurpose.Normal);

        if (accessResult.IsFailure || !accessResult.Value.Exists)
        {
            return Result.Failure<IReadOnlyList<QuizExceptionDto>>(new Error("COURSE_NOT_FOUND", "Khóa học không tồn tại."));
        }

        if (!accessResult.Value.IsOwner)
        {
            return Result.Failure<IReadOnlyList<QuizExceptionDto>>(new Error("FORBIDDEN", "Chỉ chủ khóa học mới có quyền xem danh sách ngoại lệ."));
        }

        var exceptions = await contentRepository.ListQuizExceptionsAsync(request.QuizBlockId, cancellationToken);

        Dictionary<Guid, UserSummaryDto> userMap = [];
        Dictionary<Guid, DisplayInfoDto> profileMap = [];
        if (exceptions.Count > 0)
        {
            var userIds = exceptions.Select(e => e.UserId).Distinct().ToList();
            if (identityContract is not null)
            {
                var usersResult = await identityContract.GetUserSummary(userIds, cancellationToken);
                if (usersResult.IsSuccess && usersResult.Value is not null)
                {
                    userMap = usersResult.Value.ToDictionary(u => u.Id);
                }
            }

            if (profileContract is not null)
            {
                var profilesResult = await profileContract.GetDisplayInfo(userIds, cancellationToken);
                if (profilesResult.IsSuccess && profilesResult.Value is not null)
                {
                    profileMap = profilesResult.Value.ToDictionary(p => p.UserId);
                }
            }
        }

        var dtos = exceptions.Select(e =>
        {
            userMap.TryGetValue(e.UserId, out var user);
            profileMap.TryGetValue(e.UserId, out var profile);
            return new QuizExceptionDto(
                e.UserId,
                e.ExtraMinutes,
                e.ExtraAttempts,
                e.ExtendedCloseAt,
                e.Reason,
                profile?.DisplayName,
                user?.Email);
        }).ToList();

        return Result.Success<IReadOnlyList<QuizExceptionDto>>(dtos);
    }
}
