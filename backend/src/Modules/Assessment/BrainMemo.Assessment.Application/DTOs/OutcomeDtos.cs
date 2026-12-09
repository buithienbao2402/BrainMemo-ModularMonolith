namespace BrainMemo.Assessment.Application.DTOs;

public sealed record CloDto(
    Guid? Id,
    string Code,
    string Description,
    string? BloomLevelCode = null,
    IReadOnlyList<Guid>? LinkedPloIds = null);

public sealed record PloDto(
    Guid? Id,
    string Code,
    string Description);

public sealed record CloContributionDto(
    Guid BlockId,
    string Title,
    decimal Weight,
    decimal ScorePct);

public sealed record CloAchievementDto(
    Guid CloId,
    string Code,
    decimal Pct,
    string Level,
    bool Achieved,
    IReadOnlyList<CloContributionDto> Contributions);

public sealed record PloAchievementDto(
    Guid PloId,
    string Code,
    decimal Pct,
    bool Achieved);

public sealed record ScoreBucketDto(
    string Range,
    int Count,
    string? RangeLabel = null,
    decimal MinScore = 0,
    decimal MaxScore = 0,
    decimal Percentage = 0);

public sealed record HardestQuestionDto(
    Guid QuestionId,
    string Stem,
    decimal FailureRate,
    string QuestionType = "ESSAY",
    int TotalAttempts = 0,
    int CorrectAttempts = 0,
    decimal AverageScore = 0,
    decimal MaxPoints = 10,
    decimal ErrorRate = 0);

public sealed record CloPassRateDto(
    Guid CloId,
    string Code,
    decimal PassRate,
    string? BloomLevelCode = null,
    int TotalStudents = 0,
    int PassedStudents = 0);

public sealed record LevelDistributionDto(
    string Level,
    int Count,
    string? Classification = null,
    decimal Percentage = 0);

public sealed record AssessmentStatsDto(
    IReadOnlyList<ScoreBucketDto> ScoreDistribution,
    IReadOnlyList<HardestQuestionDto> HardestQuestions,
    IReadOnlyList<CloPassRateDto> CloPassRates,
    IReadOnlyList<LevelDistributionDto> LevelDistribution);
