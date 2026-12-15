using BrainMemo.BuildingBlocks.Abstractions.Cqrs;
using BrainMemo.Content.Application.Abstractions;
using BrainMemo.Content.Contracts.Dtos;
using BrainMemo.Content.Domain.Entities;
using BrainMemo.Content.Domain.Enums;
using BrainMemo.Course.Contracts;
using BrainMemo.Course.Contracts.Dtos;
using BrainMemo.Course.Contracts.Enums;
using BrainMemo.Identity.Contracts;
using BrainMemo.SharedKernel.Results;

namespace BrainMemo.Content.Application.Queries.ListChapters;

public sealed class ListChaptersQueryHandler(
    IContentRepository contentRepository,
    ICourseContract courseContract,
    IIdentityContract? identityContract = null) : IQueryHandler<ListChaptersQuery, IReadOnlyList<ChapterSummaryDto>>
{
    public async Task<Result<IReadOnlyList<ChapterSummaryDto>>> Handle(ListChaptersQuery request, CancellationToken cancellationToken)
    {
        Result<CourseAccessDto> accessResult = courseContract.GetCourseAccess(
            request.CourseId,
            request.RequesterUserId,
            AccessPurpose.Normal);

        if (accessResult.IsFailure || !accessResult.Value.Exists)
        {
            return Result.Failure<IReadOnlyList<ChapterSummaryDto>>(new Error("COURSE_NOT_FOUND", "Course not found."));
        }

        if (accessResult.Value.EffectiveState == "DELETED" && !accessResult.Value.IsOwner)
        {
            return Result.Failure<IReadOnlyList<ChapterSummaryDto>>(new Error("COURSE_NOT_FOUND", "Course not found."));
        }

        bool isOwner = accessResult.Value.IsOwner;
        bool isAdminReviewer = false;
        if (!isOwner
            && accessResult.Value.CanReadContent
            && request.RequesterUserId.HasValue
            && identityContract is not null)
        {
            Result<bool> adminResult = await identityContract
                .IsAdmin(request.RequesterUserId.Value, cancellationToken)
                .ConfigureAwait(false);
            isAdminReviewer = adminResult.IsSuccess && adminResult.Value;
        }

        IReadOnlyList<Chapter> chapters = await contentRepository.ListChaptersByCourseIdAsync(
            request.CourseId,
            includeDrafts: isOwner || isAdminReviewer,
            cancellationToken);

        IReadOnlyDictionary<Guid, string> accessModes = await courseContract
            .GetChapterAccessModesAsync(request.CourseId, cancellationToken)
            .ConfigureAwait(false);

        var dtos = chapters
            .OrderBy(c => c.Position)
            .Select(c => new ChapterSummaryDto(
                c.Id,
                c.Position,
                c.Title,
                c.Description,
                c.Status.ToString().ToUpperInvariant(),
                accessModes.TryGetValue(c.Id, out string? mode) ? mode : "PUBLIC",
                c.HasUnpublishedChanges))
            .ToList();

        return Result.Success<IReadOnlyList<ChapterSummaryDto>>(dtos);
    }
}
