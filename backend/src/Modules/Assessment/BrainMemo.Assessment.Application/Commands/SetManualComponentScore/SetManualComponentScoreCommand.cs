using BrainMemo.Assessment.Application.Abstractions;
using BrainMemo.Assessment.Domain.Entities;
using BrainMemo.Assessment.Domain.Enums;
using BrainMemo.BuildingBlocks.Abstractions.Cqrs;
using BrainMemo.Content.Contracts;
using BrainMemo.Course.Contracts;
using BrainMemo.SharedKernel.Results;

namespace BrainMemo.Assessment.Application.Commands.SetManualComponentScore;

public sealed record SetManualComponentScoreCommand(
    Guid CourseId,
    Guid BlockId,
    Guid StudentUserId,
    Guid RequesterUserId,
    decimal Score,
    string? Feedback) : ICommand;

public sealed class SetManualComponentScoreCommandHandler(
    IAssessmentRepository repository,
    IContentContract contentContract,
    ICourseContract courseContract)
    : ICommandHandler<SetManualComponentScoreCommand>
{
    public async Task<Result> Handle(SetManualComponentScoreCommand request, CancellationToken cancellationToken)
    {
        var accessRes = courseContract.GetCourseAccess(request.CourseId, request.RequesterUserId);
        if (!accessRes.IsSuccess || !accessRes.Value.Exists)
        {
            return Result.Failure(Error.NotFound("Không tìm thấy khóa học."));
        }

        if (!accessRes.Value.IsOwner)
        {
            return Result.Failure(Error.Forbidden("Chỉ chủ khóa học mới có quyền nhập điểm thủ công."));
        }

        var assessableBlocksRes = contentContract.GetAssessableBlocks(request.CourseId);
        var block = assessableBlocksRes.IsSuccess
            ? assessableBlocksRes.Value.FirstOrDefault(b => b.BlockId == request.BlockId)
            : null;

        if (block == null)
        {
            return Result.Failure(Error.NotFound("Khối học này không tồn tại hoặc không phải là bài đánh giá."));
        }

        decimal maxScore = block.MaxScore ?? 10m;
        string sourceKind = block.BlockType.ToUpperInvariant();

        var comp = await repository.GetOrCreateDefaultComponentAsync(
            request.CourseId,
            sourceKind,
            request.BlockId,
            block.Title,
            maxScore,
            courseWeight: 0m,
            cancellationToken).ConfigureAwait(false);

        if (request.Score < 0 || request.Score > comp.MaxScore)
        {
            return Result.Failure(Error.Validation($"Điểm số ({request.Score}) phải nằm trong khoảng 0 đến {comp.MaxScore}."));
        }

        string normalizedFeedback = string.IsNullOrWhiteSpace(request.Feedback)
            ? "[MANUAL]"
            : $"[MANUAL] {request.Feedback.Trim()}";

        var finalRecord = new GradeRecord(
            id: Guid.NewGuid(),
            userId: request.StudentUserId,
            courseId: request.CourseId,
            componentId: comp.Id,
            recordType: GradeRecordType.ComponentFinal,
            sourceAttemptId: null,
            sourceSubmissionId: null,
            score: request.Score,
            maxScore: null,
            isFullyGraded: true,
            gradedAt: DateTimeOffset.UtcNow,
            feedback: normalizedFeedback);

        await repository.UpsertGradeRecordAsync(finalRecord, cancellationToken).ConfigureAwait(false);
        await repository.SaveChangesAsync(cancellationToken).ConfigureAwait(false);

        return Result.Success();
    }
}
