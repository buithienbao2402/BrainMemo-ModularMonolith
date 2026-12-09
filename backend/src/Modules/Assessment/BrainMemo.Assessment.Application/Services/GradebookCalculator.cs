using System.Text.Json;
using BrainMemo.Assessment.Application.DTOs;
using BrainMemo.Assessment.Domain.Entities;
using BrainMemo.Assessment.Domain.Enums;
using BrainMemo.Content.Contracts.Dtos;

namespace BrainMemo.Assessment.Application.Services;

public static class GradebookCalculator
{
    private const string ManualPrefix = "[MANUAL]";

    public static GradebookResponseDto ComputeGradebook(
        AssessmentConfig config,
        IReadOnlyList<AssessmentComponent> components,
        IReadOnlyList<AssessableBlockDto> assessableBlocks,
        IReadOnlyList<GradeRecord> studentRecords,
        IReadOnlyDictionary<Guid, DateTimeOffset?> dueDates,
        GradebookLearnerDto learner,
        DateTimeOffset now,
        IReadOnlyList<Clo>? clos = null,
        IReadOnlyList<Plo>? plos = null,
        IReadOnlyList<ComponentOutcomeWeight>? outcomeWeights = null)
    {
        var componentItems = new List<GradebookComponentItemDto>();
        decimal totalWeightedScore = 0m;
        decimal totalWeight = 0m;
        decimal thresholdPct = config.PassThreshold <= 10m ? config.PassThreshold * 10m : config.PassThreshold;

        // Group student records by componentId
        var recordsByComponent = studentRecords
            .Where(r => r.RecordType != GradeRecordType.ComponentFinal)
            .GroupBy(r => r.ComponentId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var manualFinalByComponent = studentRecords
            .Where(r => r.RecordType == GradeRecordType.ComponentFinal)
            .GroupBy(r => r.ComponentId)
            .ToDictionary(g => g.Key, g => g.OrderByDescending(r => r.UpdatedAt).First());

        foreach (var comp in components)
        {
            recordsByComponent.TryGetValue(comp.Id, out var compRecords);
            compRecords ??= [];
            manualFinalByComponent.TryGetValue(comp.Id, out var manualFinalRecord);

            bool hasManualOverride = manualFinalRecord != null
                && manualFinalRecord.Score.HasValue
                && (compRecords.Count == 0
                    || (manualFinalRecord.Feedback?.StartsWith(ManualPrefix, StringComparison.Ordinal) ?? false));

            var fullyGraded = compRecords.Where(r => r.IsFullyGraded && r.Score.HasValue).ToList();
            var pendingManual = compRecords.Any(r => !r.IsFullyGraded);

            decimal? highest = null;
            decimal? latest = null;
            decimal? average = null;
            decimal? final = null;
            bool? isPassed = null;
            string status;
            string? feedback = null;

            if (hasManualOverride)
            {
                decimal manualScore = manualFinalRecord!.Score!.Value;
                highest = manualScore;
                latest = manualScore;
                average = manualScore;
                final = manualScore;
                status = "GRADED";

                string? rawFeedback = manualFinalRecord.Feedback;
                if (!string.IsNullOrWhiteSpace(rawFeedback) && rawFeedback.StartsWith(ManualPrefix, StringComparison.Ordinal))
                {
                    string stripped = rawFeedback[ManualPrefix.Length..].Trim();
                    feedback = string.IsNullOrWhiteSpace(stripped) ? null : stripped;
                }
                else
                {
                    feedback = rawFeedback;
                }

                if (comp.MaxScore > 0)
                {
                    isPassed = (manualScore / comp.MaxScore * 100m) >= thresholdPct;
                }
            }
            else if (fullyGraded.Count > 0)
            {
                highest = fullyGraded.Max(r => r.Score);
                var latestRecord = fullyGraded.OrderByDescending(r => r.GradedAt ?? r.CreatedAt).First();
                latest = latestRecord.Score;
                average = Math.Round(fullyGraded.Average(r => r.Score!.Value), 2);
                feedback = latestRecord.Feedback;

                final = config.ScoreSelectionRule.ToUpperInvariant() switch
                {
                    "LATEST" => latest,
                    "AVERAGE" => average,
                    _ => highest
                };

                status = "GRADED";
                if (final.HasValue && comp.MaxScore > 0)
                {
                    isPassed = (final.Value / comp.MaxScore * 100m) >= thresholdPct;
                }
            }
            else if (pendingManual)
            {
                status = "PENDING_MANUAL";
            }
            else
            {
                // Check past due
                dueDates.TryGetValue(comp.SourceBlockId, out var due);
                if (due.HasValue && now > due.Value)
                {
                    // Past due without submission = 0
                    highest = 0m;
                    latest = 0m;
                    average = 0m;
                    final = 0m;
                    status = "NOT_STARTED";
                    isPassed = false;
                }
                else
                {
                    status = due.HasValue ? "NOT_STARTED" : "NOT_DUE";
                }
            }

            if (final.HasValue && comp.CourseWeight > 0 && comp.MaxScore > 0)
            {
                decimal normalizedScore = (final.Value / comp.MaxScore) * 10.0m;
                totalWeightedScore += normalizedScore * comp.CourseWeight;
                totalWeight += comp.CourseWeight;
            }

            componentItems.Add(new GradebookComponentItemDto(
                BlockId: comp.SourceBlockId,
                Title: comp.Title,
                MaxScore: comp.MaxScore,
                CourseWeight: comp.CourseWeight,
                Final: final,
                Highest: highest,
                Latest: latest,
                Average: average,
                IsPassed: isPassed,
                Feedback: feedback,
                Status: status));
        }

        // CLO Achievement calculation (§3.5.2)
        var cloAchievements = new List<CloAchievementDto>();

        var outcomeWeightsByClo = (outcomeWeights ?? [])
            .GroupBy(w => w.CloId)
            .ToDictionary(g => g.Key, g => g.ToList());

        var finalScoresByComponentId = new Dictionary<Guid, (decimal Score, decimal MaxScore, string Title, Guid BlockId)>();
        foreach (var comp in components)
        {
            var item = componentItems.FirstOrDefault(c => c.BlockId == comp.SourceBlockId);
            if (item?.Final != null && comp.MaxScore > 0)
            {
                finalScoresByComponentId[comp.Id] = (item.Final.Value, comp.MaxScore, comp.Title, comp.SourceBlockId);
            }
        }

        if (clos != null && clos.Count > 0)
        {
            foreach (var clo in clos)
            {
                outcomeWeightsByClo.TryGetValue(clo.Id, out var weights);
                weights ??= [];

                decimal sumWeightedRatio = 0m;
                decimal sumWeights = 0m;
                var contributions = new List<CloContributionDto>();

                foreach (var w in weights)
                {
                    if (finalScoresByComponentId.TryGetValue(w.ComponentId, out var compInfo))
                    {
                        decimal ratio = Math.Clamp(compInfo.Score / compInfo.MaxScore, 0m, 1m);
                        sumWeightedRatio += w.Weight * ratio;
                        sumWeights += w.Weight;
                        contributions.Add(new CloContributionDto(
                            BlockId: compInfo.BlockId,
                            Title: compInfo.Title,
                            Weight: w.Weight,
                            ScorePct: Math.Round(ratio * 100m, 2)));
                    }
                }

                decimal pct = sumWeights > 0m
                    ? Math.Round((sumWeightedRatio / sumWeights) * 100m, 2)
                    : 0m;

                bool achieved = pct >= thresholdPct;
                string level = DetermineAchievementLevel(pct, thresholdPct, config.AchievementLevelsJson);

                cloAchievements.Add(new CloAchievementDto(
                    CloId: clo.Id,
                    Code: clo.Code,
                    Pct: pct,
                    Level: level,
                    Achieved: achieved,
                    Contributions: contributions));
            }
        }

        decimal? totalGrade = totalWeight > 0 ? Math.Round(totalWeightedScore / totalWeight, 2) : null;

        // If configured to calculate final grade by CLO (BY_CLO), compute from weighted CLO attainments
        if (TryExtractCloGradingConfig(config.BloomScaleJson, out string? gradingMethod, out var cloWeightsMap)
            && string.Equals(gradingMethod, "BY_CLO", StringComparison.OrdinalIgnoreCase)
            && cloAchievements.Count > 0)
        {
            decimal cloWeightedScore10 = 0m;
            decimal cloTotalWeight = 0m;

            foreach (var ca in cloAchievements)
            {
                if (ca.Contributions.Count == 0) continue;

                decimal w = 0m;
                if (cloWeightsMap.TryGetValue(ca.CloId.ToString(), out decimal byId) && byId > 0)
                {
                    w = byId;
                }
                else if (cloWeightsMap.TryGetValue(ca.Code, out decimal byCode) && byCode > 0)
                {
                    w = byCode;
                }

                if (w > 0)
                {
                    cloWeightedScore10 += (ca.Pct / 10.0m) * w;
                    cloTotalWeight += w;
                }
            }

            if (cloTotalWeight > 0)
            {
                totalGrade = Math.Round(cloWeightedScore10 / cloTotalWeight, 2);
            }
        }

        string? classification = ClassifyGrade(totalGrade, config.GradeScaleJson);

        // PLO Achievement calculation (FR-AST-12)
        var ploAchievements = new List<PloAchievementDto>();
        if (config.PloEnabled && plos != null && plos.Count > 0)
        {
            foreach (var plo in plos)
            {
                var linkedClos = (clos ?? [])
                    .Where(c => c.LinkedPloIds.Contains(plo.Id))
                    .Select(c => cloAchievements.FirstOrDefault(ca => ca.CloId == c.Id))
                    .Where(ca => ca != null)
                    .ToList();

                decimal ploPct = linkedClos.Count > 0
                    ? Math.Round(linkedClos.Average(ca => ca!.Pct), 2)
                    : 0m;

                bool ploAchieved = ploPct >= thresholdPct;

                ploAchievements.Add(new PloAchievementDto(
                    PloId: plo.Id,
                    Code: plo.Code,
                    Pct: ploPct,
                    Achieved: ploAchieved));
            }
        }

        bool allCloAchieved = cloAchievements.Count > 0
            ? cloAchievements.All(ca => ca.Achieved)
            : (totalGrade.HasValue && totalGrade.Value >= (config.PassThreshold <= 10m ? config.PassThreshold : config.PassThreshold / 10m));

        return new GradebookResponseDto(
            Learner: learner,
            Components: componentItems,
            TotalGrade: totalGrade,
            Classification: classification,
            CloAchievements: cloAchievements,
            PloAchievements: ploAchievements,
            AllCloAchieved: allCloAchieved);
    }

    public static string DetermineAchievementLevel(decimal pct, decimal passThreshold, string? achievementLevelsJson)
    {
        if (!string.IsNullOrWhiteSpace(achievementLevelsJson))
        {
            try
            {
                var levels = JsonSerializer.Deserialize<List<AchievementLevelDto>>(achievementLevelsJson);
                if (levels != null && levels.Count > 0)
                {
                    var match = levels
                        .OrderByDescending(l => l.MinPct)
                        .FirstOrDefault(l => pct >= l.MinPct && pct <= l.MaxPct);
                    if (match != null) return match.Label;
                }
            }
            catch { }
        }

        if (pct >= 85m) return "Xuất sắc";
        if (pct >= 70m) return "Tốt";
        if (pct >= passThreshold) return "Đạt";
        return "Chưa đạt";
    }

    public static string? ClassifyGrade(decimal? grade, string? gradeScaleJson)
    {
        if (!grade.HasValue) return null;

        if (!string.IsNullOrWhiteSpace(gradeScaleJson))
        {
            try
            {
                var scale = JsonSerializer.Deserialize<List<GradeScaleItemDto>>(gradeScaleJson);
                if (scale != null && scale.Count > 0)
                {
                    var match = scale
                        .OrderByDescending(s => s.Min)
                        .FirstOrDefault(s => grade.Value >= s.Min && grade.Value <= s.Max);
                    if (match != null) return match.Label;
                }
            }
            catch { }
        }

        // Default Vietnamese academic classification
        if (grade.Value >= 9.0m) return "Xuất sắc";
        if (grade.Value >= 8.0m) return "Giỏi";
        if (grade.Value >= 6.5m) return "Khá";
        if (grade.Value >= 5.0m) return "Trung bình";
        if (grade.Value >= 3.5m) return "Yếu";
        return "Kém";
    }

    private static bool TryExtractCloGradingConfig(
        string? bloomScaleJson,
        out string? gradingMethod,
        out Dictionary<string, decimal> cloWeights)
    {
        gradingMethod = null;
        cloWeights = new Dictionary<string, decimal>(StringComparer.OrdinalIgnoreCase);
        if (string.IsNullOrWhiteSpace(bloomScaleJson)) return false;

        try
        {
            using var doc = JsonDocument.Parse(bloomScaleJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object) return false;

            if (doc.RootElement.TryGetProperty("gradingMethod", out var gmElem) && gmElem.ValueKind == JsonValueKind.String)
            {
                gradingMethod = gmElem.GetString();
            }

            if (doc.RootElement.TryGetProperty("cloWeights", out var cwElem) && cwElem.ValueKind == JsonValueKind.Object)
            {
                foreach (var prop in cwElem.EnumerateObject())
                {
                    if (prop.Value.ValueKind == JsonValueKind.Number && prop.Value.TryGetDecimal(out decimal val))
                    {
                        cloWeights[prop.Name] = val;
                    }
                }
            }

            return true;
        }
        catch
        {
            return false;
        }
    }
}
