using BrainMemo.Assessment.Application.Abstractions;
using BrainMemo.Assessment.Application.Grading;
using BrainMemo.Assessment.Contracts;
using BrainMemo.Assessment.Contracts.Events;
using BrainMemo.Assessment.Domain.Entities;
using BrainMemo.Assessment.Domain.Enums;
using BrainMemo.BuildingBlocks.Abstractions.Outbox;
using BrainMemo.Content.Contracts;
using BrainMemo.Learning.Contracts;
using BrainMemo.SharedKernel.Results;
using Microsoft.Extensions.Logging;

namespace BrainMemo.Assessment.Infrastructure.Contracts;

public class AssessmentContractService : IAssessmentContract
{
    private readonly IAssessmentRepository _repository;
    private readonly ILearningContract _learningContract;
    private readonly IEnumerable<IGradingStrategy> _strategies;
    private readonly IOutboxWriter? _outboxWriter;
    private readonly IContentContract? _contentContract;
    private readonly ILogger<AssessmentContractService> _logger;

    public AssessmentContractService(
        IAssessmentRepository repository,
        ILearningContract learningContract,
        IEnumerable<IGradingStrategy> strategies,
        ILogger<AssessmentContractService> logger,
        IOutboxWriter? outboxWriter = null,
        IContentContract? contentContract = null)
    {
        _repository = repository;
        _learningContract = learningContract;
        _strategies = strategies;
        _logger = logger;
        _outboxWriter = outboxWriter;
        _contentContract = contentContract;
    }

    private string ResolveBlockTitle(Guid courseId, Guid blockId, string fallback)
    {
        try
        {
            if (_contentContract != null)
            {
                var blocksRes = _contentContract.GetAssessableBlocks(courseId);
                if (blocksRes.IsSuccess && blocksRes.Value != null)
                {
                    var match = blocksRes.Value.FirstOrDefault(b => b.BlockId == blockId);
                    if (match != null && !string.IsNullOrWhiteSpace(match.Title))
                    {
                        return match.Title;
                    }
                }
            }
        }
        catch { }

        return fallback;
    }

    public Result<GradeQuizAttemptResult> GradeQuizAttempt(Guid attemptId)
    {
        return GradeQuizAttemptAsync(attemptId).GetAwaiter().GetResult();
    }

    public Result RecordAssignmentSubmission(Guid submissionId, Guid courseId, Guid userId, Guid blockId, DateTimeOffset submittedAt)
    {
        var existing = _repository.GetGradeRecordBySourceSubmissionIdAsync(submissionId).GetAwaiter().GetResult();
        if (existing != null)
        {
            return Result.Success();
        }

        string title = ResolveBlockTitle(courseId, blockId, "Bài tập đánh giá");
        var component = _repository.GetOrCreateDefaultComponentAsync(
            courseId,
            "ASSIGNMENT",
            blockId,
            title,
            10.0m).GetAwaiter().GetResult();

        var record = new GradeRecord(
            Guid.NewGuid(),
            userId,
            courseId,
            component.Id,
            GradeRecordType.AssignmentSubmission,
            sourceAttemptId: null,
            sourceSubmissionId: submissionId,
            score: null,
            maxScore: component.MaxScore,
            isFullyGraded: false,
            gradedAt: null);

        _repository.UpsertGradeRecordAsync(record).GetAwaiter().GetResult();
        _repository.SaveChangesAsync().GetAwaiter().GetResult();

        return Result.Success();
    }

    private async Task<Result<GradeQuizAttemptResult>> GradeQuizAttemptAsync(Guid attemptId)
    {
        var attemptResult = _learningContract.GetQuizAttemptForGrading(attemptId);
        if (!attemptResult.IsSuccess || attemptResult.Value == null)
        {
            return Result.Failure<GradeQuizAttemptResult>(
                attemptResult.Error ?? Error.NotFound($"Quiz attempt {attemptId} not found"));
        }

        var attempt = attemptResult.Value;
        var questionGrades = new List<QuestionGrade>();
        decimal calculatedTotalScore = 0m;
        decimal totalMaxScore = 0m;
        bool hasManual = false;

        foreach (var q in attempt.Questions)
        {
            totalMaxScore += q.MaxPoints;

            // Preserve explicit manual grades set by an instructor/admin (e.g., overriding an MCQ or grading an essay).
            if (q.GradedByUserId.HasValue && q.PointsEarned.HasValue)
            {
                decimal manualPoints = q.PointsEarned.Value;
                calculatedTotalScore += manualPoints;
                questionGrades.Add(new QuestionGrade(q.QuestionId, manualPoints, manualPoints > 0m));
                continue;
            }

            var strategy = _strategies.FirstOrDefault(s => s.CanHandle(q.QuestionType));

            if (strategy == null)
            {
                // Fallback default: if essay/unknown treat as manual unless already manually graded
                if (q.QuestionType.Contains("ESSAY", StringComparison.OrdinalIgnoreCase))
                {
                    if (q.PointsEarned.HasValue)
                    {
                        calculatedTotalScore += q.PointsEarned.Value;
                        questionGrades.Add(new QuestionGrade(q.QuestionId, q.PointsEarned.Value, q.PointsEarned.Value > 0));
                    }
                    else
                    {
                        hasManual = true;
                        questionGrades.Add(new QuestionGrade(q.QuestionId, null, null));
                    }
                }
                else
                {
                    questionGrades.Add(new QuestionGrade(q.QuestionId, 0m, false));
                }
                continue;
            }

            var gradeRes = strategy.Grade(q);
            if (gradeRes.PendingManual)
            {
                if (q.PointsEarned.HasValue)
                {
                    calculatedTotalScore += q.PointsEarned.Value;
                    questionGrades.Add(new QuestionGrade(q.QuestionId, q.PointsEarned.Value, q.PointsEarned.Value > 0));
                }
                else
                {
                    hasManual = true;
                    questionGrades.Add(new QuestionGrade(q.QuestionId, null, null));
                }
            }
            else
            {
                calculatedTotalScore += gradeRes.PointsEarned ?? 0m;
                questionGrades.Add(new QuestionGrade(q.QuestionId, gradeRes.PointsEarned, gradeRes.IsCorrect));
            }
        }

        bool isFullyGraded = !hasManual;
        decimal? finalScore = isFullyGraded ? calculatedTotalScore : null;
        decimal passPercent = attempt.PassScorePercent ?? 50.0m;
        bool? isPassed = isFullyGraded ? (totalMaxScore > 0 ? (calculatedTotalScore / totalMaxScore * 100m >= passPercent) : true) : null;
        var now = DateTimeOffset.UtcNow;

        string quizTitle = ResolveBlockTitle(attempt.CourseId, attempt.QuizBlockId, "Quiz Component");
        decimal safeMaxScore = totalMaxScore > 0 ? totalMaxScore : 1.0m;
        var component = await _repository.GetOrCreateDefaultComponentAsync(
            attempt.CourseId,
            "QUIZ",
            attempt.QuizBlockId,
            quizTitle,
            safeMaxScore);

        var existingRecord = await _repository.GetGradeRecordBySourceAttemptIdAsync(attemptId);
        Guid recordId = existingRecord?.Id ?? Guid.NewGuid();

        if (existingRecord == null)
        {
            var record = new GradeRecord(
                recordId,
                attempt.UserId,
                attempt.CourseId,
                component.Id,
                GradeRecordType.QuizAttempt,
                attempt.AttemptId,
                null,
                finalScore,
                totalMaxScore,
                isFullyGraded,
                isFullyGraded ? now : null);

            await _repository.UpsertGradeRecordAsync(record);
        }
        else
        {
            existingRecord.UpdateScore(finalScore, totalMaxScore, isFullyGraded, isFullyGraded ? now : null);
            await _repository.UpsertGradeRecordAsync(existingRecord);
        }

        await _repository.SaveChangesAsync();

        if (isFullyGraded && _outboxWriter != null)
        {
            var evt = new GradeRecordedIntegrationEvent(
                Guid.NewGuid(),
                now,
                recordId,
                attempt.UserId,
                attempt.CourseId,
                component.Id,
                "QUIZ_ATTEMPT",
                attempt.AttemptId,
                null,
                finalScore,
                totalMaxScore,
                isFullyGraded,
                now);

            try
            {
                await _outboxWriter.WriteAsync(recordId, evt);
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to write GradeRecordedIntegrationEvent to outbox");
            }
        }

        return Result.Success(new GradeQuizAttemptResult(
            calculatedTotalScore,
            totalMaxScore,
            hasManual,
            passPercent,
            isPassed,
            questionGrades));
    }

    public Result<IReadOnlyList<QuestionUsageDto>> GetQuestionUsageStats(IReadOnlyList<Guid> questionIds)
    {
        var list = questionIds.Select(id => new QuestionUsageDto(id, 0, 0, null)).ToList();
        return Result.Success<IReadOnlyList<QuestionUsageDto>>(list);
    }

    public Result<GradebookDto> GetStudentGradebook(Guid userId, Guid courseId)
    {
        var records = _repository.GetGradeRecordsForStudentAsync(courseId, userId).GetAwaiter().GetResult();
        var items = records.Select(r => new GradeItemDto(
            r.Id,
            r.ComponentId.ToString(),
            r.RecordType.ToString(),
            r.Score,
            r.MaxScore,
            r.IsFullyGraded)).ToList();

        decimal? finalScore = null;
        if (items.Count > 0 && items.All(i => i.IsGraded && i.Score.HasValue))
        {
            finalScore = items.Average(i => i.Score!.Value);
        }

        return Result.Success(new GradebookDto(userId, courseId, items, finalScore, finalScore >= 50.0m));
    }

    public Result<IReadOnlyList<CloStatDto>> GetCloAttainmentStats(Guid courseId)
    {
        return Result.Success<IReadOnlyList<CloStatDto>>(Array.Empty<CloStatDto>());
    }

    public Result<IReadOnlyList<LatestReviewSummaryDto>> GetLatestCourseReviews(int limit)
    {
        var reviews = _repository.GetLatestReviewsAsync(limit).GetAwaiter().GetResult();
        var result = reviews
            .Select(r => new LatestReviewSummaryDto(
                r.Id,
                r.CourseId,
                r.UserId,
                r.Rating,
                r.CommentText,
                r.CreatedAt))
            .ToList();
        return Result.Success<IReadOnlyList<LatestReviewSummaryDto>>(result);
    }

    public Result<IReadOnlyDictionary<Guid, CourseRatingSummaryDto>> GetCourseRatingSummaries(IReadOnlyList<Guid> courseIds)
    {
        if (courseIds.Count == 0)
        {
            return Result.Success<IReadOnlyDictionary<Guid, CourseRatingSummaryDto>>(new Dictionary<Guid, CourseRatingSummaryDto>());
        }

        var summaries = _repository.GetCourseRatingSummariesAsync(courseIds).GetAwaiter().GetResult();
        Dictionary<Guid, CourseRatingSummaryDto> result = summaries.ToDictionary(
            kv => kv.Key,
            kv => new CourseRatingSummaryDto(kv.Key, kv.Value.AvgRating, kv.Value.ReviewCount));
        return Result.Success<IReadOnlyDictionary<Guid, CourseRatingSummaryDto>>(result);
    }
}
