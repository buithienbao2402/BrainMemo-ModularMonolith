using System.Text.Json;
using BrainMemo.Assessment.Contracts;
using BrainMemo.BuildingBlocks.Abstractions.Cqrs;
using BrainMemo.Content.Contracts;
using BrainMemo.Learning.Application.Abstractions;
using BrainMemo.Learning.Application.Commands.StartQuizAttempt;
using BrainMemo.Learning.Application.DTOs;
using BrainMemo.SharedKernel.Results;

namespace BrainMemo.Learning.Application.Commands.SaveQuizAnswer;

public sealed class SaveQuizAnswerCommandHandler : ICommandHandler<SaveQuizAnswerCommand, SaveAnswerResultDto>
{
    private readonly ILearningRepository _learningRepository;
    private readonly IContentContract _contentContract;
    private readonly IAssessmentContract? _assessmentContract;

    public SaveQuizAnswerCommandHandler(
        ILearningRepository learningRepository,
        IContentContract contentContract,
        IAssessmentContract? assessmentContract = null)
    {
        _learningRepository = learningRepository;
        _contentContract = contentContract;
        _assessmentContract = assessmentContract;
    }

    public async Task<Result<SaveAnswerResultDto>> Handle(SaveQuizAnswerCommand request, CancellationToken cancellationToken)
    {
        var now = DateTimeOffset.UtcNow;
        var attempt = await _learningRepository.GetQuizAttemptByIdAsync(request.AttemptId, cancellationToken);
        if (attempt == null)
        {
            return Result.Failure<SaveAnswerResultDto>(Error.NotFound("Không tìm thấy lượt thi."));
        }

        if (attempt.UserId != request.UserId)
        {
            return Result.Failure<SaveAnswerResultDto>(Error.Forbidden("Bạn không có quyền thực hiện thao tác này."));
        }

        if (attempt.Status != "IN_PROGRESS")
        {
            return Result.Failure<SaveAnswerResultDto>(Error.Conflict("Attempt.NotActive", "Lượt thi đã kết thúc."));
        }

        if (attempt.IsExpired(now))
        {
            attempt.Submit(now, autoSubmitted: true);
            await _learningRepository.SaveChangesAsync(cancellationToken);
            try
            {
                var gradeRes = _assessmentContract?.GradeQuizAttempt(attempt.Id);
                if (gradeRes is { IsSuccess: true, Value: { PendingManual: false } grading })
                {
                    attempt.ApplyGrading(grading.TotalScore, now);
                    await _learningRepository.SaveChangesAsync(cancellationToken);
                }
            }
            catch { }
            return Result.Failure<SaveAnswerResultDto>(Error.Validation("Hết thời gian làm bài thi."));
        }

        var answer = await _learningRepository.GetQuizAttemptAnswerAsync(request.AttemptId, request.QuestionId, cancellationToken);
        if (answer == null)
        {
            return Result.Failure<SaveAnswerResultDto>(Error.NotFound("Câu hỏi không thuộc đề thi này."));
        }

        string payloadJson = JsonSerializer.Serialize(request.Payload);
        answer.SaveAnswer(payloadJson, now);

        bool? isCorrect = null;
        decimal? pointsEarned = null;

        var quizDefRes = _contentContract.GetPublishedQuizDefinition(attempt.QuizBlockId);
        var normalizedResultDisplay = (quizDefRes.IsSuccess ? quizDefRes.Value.ResultDisplay : string.Empty)
            .Replace("_", string.Empty);
        if (quizDefRes.IsSuccess && normalizedResultDisplay.Equals("AFTEREACHANSWER", StringComparison.OrdinalIgnoreCase))
        {
            // Immediate evaluation for AFTER_EACH_ANSWER (only when quiz has no essay questions)
            try
            {
                var snapshots = JsonSerializer.Deserialize<List<QuestionSnapshotItem>>(attempt.QuestionSnapshot);
                bool hasEssay = snapshots?.Any(s =>
                    s.QuestionType.Equals("ESSAY", StringComparison.OrdinalIgnoreCase) ||
                    s.QuestionType.Equals("SHORT_ESSAY", StringComparison.OrdinalIgnoreCase) ||
                    s.QuestionType.Equals("ShortEssay", StringComparison.OrdinalIgnoreCase)) == true;

                var snap = hasEssay ? null : snapshots?.FirstOrDefault(s => s.QuestionId == request.QuestionId);
                if (snap != null)
                {
                    var correctIds = snap.Options.Where(o => o.IsCorrect).Select(o => o.Id).ToHashSet();
                    var selected = request.Payload.SelectedOptionIds?.ToHashSet() ?? [];
                    if (snap.AllowMultiple)
                    {
                        isCorrect = selected.Count > 0 && selected.SetEquals(correctIds);
                    }
                    else
                    {
                        isCorrect = selected.Count == 1 && correctIds.Contains(selected.First());
                    }
                    pointsEarned = isCorrect == true ? snap.MaxPoints : 0m;
                    answer.SetGrade(pointsEarned.Value, isCorrect.Value, now);
                }
            }
            catch { }
        }

        await _learningRepository.SaveChangesAsync(cancellationToken);

        return Result.Success(new SaveAnswerResultDto(now, isCorrect, pointsEarned));
    }
}
