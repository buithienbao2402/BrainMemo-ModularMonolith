using BrainMemo.BuildingBlocks.Abstractions.Cqrs;
using BrainMemo.Content.Application.Abstractions;
using BrainMemo.Course.Contracts;
using BrainMemo.Course.Contracts.Dtos;
using BrainMemo.Course.Contracts.Enums;
using BrainMemo.SharedKernel.Results;

namespace BrainMemo.Content.Application.Commands.Questions;

public sealed record DeleteQuestionCommand(
    Guid CourseId,
    Guid QuestionId,
    Guid RequesterUserId) : ICommand;

public sealed class DeleteQuestionCommandHandler(
    IContentRepository contentRepository,
    ICourseContract courseContract) : ICommandHandler<DeleteQuestionCommand>
{
    public async Task<Result> Handle(DeleteQuestionCommand request, CancellationToken cancellationToken)
    {
        Result<CourseAccessDto> accessResult = courseContract.GetCourseAccess(
            request.CourseId,
            request.RequesterUserId,
            AccessPurpose.Normal);

        if (accessResult.IsFailure || !accessResult.Value.Exists)
        {
            return Result.Failure(new Error("COURSE_NOT_FOUND", "Khóa học không tồn tại."));
        }

        if (!accessResult.Value.IsOwner)
        {
            return Result.Failure(new Error("FORBIDDEN", "Chỉ chủ khóa học mới có quyền xóa câu hỏi."));
        }

        var question = await contentRepository.GetQuestionByIdAsync(request.QuestionId, cancellationToken);
        if (question is null)
        {
            return Result.Failure(new Error("QUESTION_NOT_FOUND", "Câu hỏi không tồn tại."));
        }

        var bank = await contentRepository.GetQuestionBankByCourseIdAsync(request.CourseId, cancellationToken);
        if (bank is null || question.BankId != bank.Id)
        {
            return Result.Failure(new Error("QUESTION_NOT_FOUND", "Câu hỏi không thuộc khóa học này."));
        }

        var usage = await contentRepository.GetQuestionUsageQuizzesAsync(question.Id, cancellationToken);
        if (usage.Count > 0)
        {
            return Result.Failure(new Error(
                "QUESTION_IN_USE",
                "Câu hỏi đang được sử dụng trong bài kiểm tra, không thể xóa trực tiếp."));
        }

        await contentRepository.DeleteQuestionAsync(question, cancellationToken);
        await contentRepository.SaveChangesAsync(cancellationToken);

        return Result.Success();
    }
}
