using BrainMemo.Assessment.Application.Abstractions;
using BrainMemo.Assessment.Application.DTOs;
using BrainMemo.Assessment.Contracts;
using BrainMemo.Assessment.Domain.Entities;
using BrainMemo.Assessment.Domain.Enums;
using BrainMemo.BuildingBlocks.Abstractions.Cqrs;
using BrainMemo.Content.Contracts;
using BrainMemo.Identity.Contracts;
using BrainMemo.Learning.Contracts;
using BrainMemo.Profile.Contracts;
using BrainMemo.SharedKernel.Results;

namespace BrainMemo.Assessment.Application.Queries.ListGradingQueue;

public sealed class ListGradingQueueQueryHandler(
    IAssessmentRepository repository,
    IProfileContract? profileContract = null,
    IIdentityContract? identityContract = null,
    ILearningContract? learningContract = null,
    IAssessmentContract? assessmentContract = null,
    IContentContract? contentContract = null)
    : IQueryHandler<ListGradingQueueQuery, IReadOnlyList<GradingQueueItemDto>>
{
    public async Task<Result<IReadOnlyList<GradingQueueItemDto>>> Handle(ListGradingQueueQuery request, CancellationToken cancellationToken)
    {
        // 1. Backfill any SUBMITTED work in Learning that has not yet been recorded in Assessment
        if (learningContract != null && assessmentContract != null)
        {
            try
            {
                var submittedRes = learningContract.ListSubmittedWorkForGrading(request.CourseId);
                if (submittedRes.IsSuccess && submittedRes.Value.Count > 0)
                {
                    var existingRecords = await repository
                        .GetGradeRecordsForCourseAsync(request.CourseId, cancellationToken)
                        .ConfigureAwait(false);
                    var recordedAttempts = existingRecords
                        .Where(r => r.SourceAttemptId.HasValue)
                        .Select(r => r.SourceAttemptId!.Value)
                        .ToHashSet();
                    var recordedSubmissions = existingRecords
                        .Where(r => r.SourceSubmissionId.HasValue)
                        .Select(r => r.SourceSubmissionId!.Value)
                        .ToHashSet();

                    foreach (var work in submittedRes.Value)
                    {
                        if (work.Kind == "QUIZ_ATTEMPT" && !recordedAttempts.Contains(work.SourceId))
                        {
                            assessmentContract.GradeQuizAttempt(work.SourceId);
                        }
                        else if (work.Kind == "ASSIGNMENT" && !recordedSubmissions.Contains(work.SourceId))
                        {
                            assessmentContract.RecordAssignmentSubmission(
                                work.SourceId,
                                request.CourseId,
                                work.UserId,
                                work.BlockId,
                                work.SubmittedAt);
                        }
                    }
                }
            }
            catch
            {
                // Keep queue loading resilient if sync hits a transient error
            }
        }

        // 2. Load records according to status filter (default PENDING keeps existing contract behavior)
        string normalizedStatus = request.Status?.Trim().ToUpperInvariant() ?? "PENDING";
        IReadOnlyList<GradeRecord> records;
        if (normalizedStatus is "ALL" or "GRADED")
        {
            var allCourseRecords = await repository
                .GetGradeRecordsForCourseAsync(request.CourseId, cancellationToken)
                .ConfigureAwait(false);

            var filtered = allCourseRecords
                .Where(g => g.RecordType == GradeRecordType.QuizAttempt || g.RecordType == GradeRecordType.AssignmentSubmission);

            if (normalizedStatus == "GRADED")
            {
                filtered = filtered.Where(g => g.IsFullyGraded);
            }

            if (!string.IsNullOrWhiteSpace(request.Kind))
            {
                if (request.Kind.Equals("QUIZ_ATTEMPT", StringComparison.OrdinalIgnoreCase))
                {
                    filtered = filtered.Where(g => g.RecordType == GradeRecordType.QuizAttempt);
                }
                else if (request.Kind.Equals("ASSIGNMENT", StringComparison.OrdinalIgnoreCase))
                {
                    filtered = filtered.Where(g => g.RecordType == GradeRecordType.AssignmentSubmission);
                }
            }

            records = filtered
                .OrderByDescending(g => g.CreatedAt)
                .Skip((Math.Max(1, request.Page) - 1) * Math.Clamp(request.PageSize, 1, 200))
                .Take(Math.Clamp(request.PageSize, 1, 200))
                .ToList();
        }
        else
        {
            records = await repository.GetPendingGradingRecordsAsync(
                request.CourseId,
                request.Kind,
                request.Page,
                request.PageSize,
                cancellationToken).ConfigureAwait(false);
        }

        // 3. Batch-resolve student display names & emails
        var userIds = records.Select(r => r.UserId).Distinct().ToList();
        var displayNameByUser = new Dictionary<Guid, string>();
        var emailByUser = new Dictionary<Guid, string>();

        if (userIds.Count > 0)
        {
            if (profileContract != null)
            {
                try
                {
                    var profileRes = await profileContract.GetDisplayInfo(userIds, cancellationToken).ConfigureAwait(false);
                    if (profileRes.IsSuccess && profileRes.Value != null)
                    {
                        foreach (var p in profileRes.Value)
                        {
                            if (!string.IsNullOrWhiteSpace(p.DisplayName))
                            {
                                displayNameByUser[p.UserId] = p.DisplayName.Trim();
                            }
                        }
                    }
                }
                catch { }
            }

            if (identityContract != null)
            {
                try
                {
                    var usersRes = await identityContract.GetUserSummary(userIds, cancellationToken).ConfigureAwait(false);
                    if (usersRes.IsSuccess && usersRes.Value != null)
                    {
                        foreach (var u in usersRes.Value)
                        {
                            if (!string.IsNullOrWhiteSpace(u.Email))
                            {
                                emailByUser[u.Id] = u.Email.Trim();
                                if (!displayNameByUser.ContainsKey(u.Id))
                                {
                                    displayNameByUser[u.Id] = u.Email.Split('@')[0];
                                }
                            }
                        }
                    }
                }
                catch { }
            }
        }

        // 4. Batch-load components & fallback block titles from Content
        var courseComponents = await repository
            .GetComponentsByCourseIdAsync(request.CourseId, cancellationToken)
            .ConfigureAwait(false);
        var componentById = courseComponents.ToDictionary(c => c.Id);

        var contentTitleByBlockId = new Dictionary<Guid, string>();
        if (contentContract != null)
        {
            try
            {
                var blocksRes = contentContract.GetAssessableBlocks(request.CourseId);
                if (blocksRes.IsSuccess && blocksRes.Value != null)
                {
                    foreach (var b in blocksRes.Value)
                    {
                        if (!string.IsNullOrWhiteSpace(b.Title))
                        {
                            contentTitleByBlockId[b.BlockId] = b.Title;
                        }
                    }
                }
            }
            catch { }
        }

        var items = new List<GradingQueueItemDto>(records.Count);

        foreach (var r in records)
        {
            componentById.TryGetValue(r.ComponentId, out var component);
            if (component == null)
            {
                component = await repository.GetComponentByIdAsync(r.ComponentId, cancellationToken).ConfigureAwait(false);
            }

            Guid blockId = component?.SourceBlockId ?? Guid.Empty;
            string? compTitle = component?.Title;
            bool isGenericTitle = string.IsNullOrWhiteSpace(compTitle)
                || compTitle == "Quiz Component"
                || compTitle == "Bài tập đánh giá";

            string blockTitle = (!isGenericTitle ? compTitle : null)
                ?? (blockId != Guid.Empty && contentTitleByBlockId.TryGetValue(blockId, out var ctTitle) ? ctTitle : null)
                ?? compTitle
                ?? "Bài kiểm tra / Bài tập";

            string kind = r.RecordType == GradeRecordType.QuizAttempt ? "QUIZ_ATTEMPT" : "ASSIGNMENT";
            Guid sourceId = r.SourceAttemptId ?? r.SourceSubmissionId ?? r.Id;

            string displayName = displayNameByUser.TryGetValue(r.UserId, out var resolvedName)
                ? resolvedName
                : $"Học viên {r.UserId.ToString()[..8]}";
            emailByUser.TryGetValue(r.UserId, out var email);

            items.Add(new GradingQueueItemDto(
                Kind: kind,
                SourceId: sourceId,
                BlockId: blockId,
                BlockTitle: blockTitle,
                Learner: new GradingLearnerRefDto(r.UserId, displayName, email),
                SubmittedAt: r.CreatedAt,
                IsFullyGraded: r.IsFullyGraded,
                Score: r.Score,
                MaxScore: r.MaxScore ?? component?.MaxScore));
        }

        return Result.Success<IReadOnlyList<GradingQueueItemDto>>(items);
    }
}
