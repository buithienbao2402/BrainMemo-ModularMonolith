using System.Text.Json;
using BrainMemo.Content.Application.DTOs;
using BrainMemo.Content.Domain.Enums;

namespace BrainMemo.Content.Application.Common;

internal static class QuestionEnumMapper
{
    private static readonly JsonSerializerOptions SettingsJsonOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
    };

    public static string? SerializeSettings(QuestionSettingsDto? settings) =>
        settings is null ? null : JsonSerializer.Serialize(settings, SettingsJsonOptions);

    public static QuestionSettingsDto? DeserializeSettings(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return null;
        try
        {
            return JsonSerializer.Deserialize<QuestionSettingsDto>(json, SettingsJsonOptions);
        }
        catch
        {
            return null;
        }
    }
    public static bool TryParseQuestionType(string? raw, out QuestionType questionType)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            questionType = default;
            return false;
        }

        string normalized = raw.Trim().Replace("_", string.Empty, StringComparison.Ordinal).ToUpperInvariant();
        if (normalized == "MULTIPLESELECT")
        {
            questionType = QuestionType.MultipleChoice;
            return true;
        }

        return Enum.TryParse(normalized, ignoreCase: true, out questionType);
    }

    public static string ToApiString(this QuestionType type) => type switch
    {
        QuestionType.MultipleChoice => "MULTIPLE_CHOICE",
        QuestionType.TrueFalse => "TRUE_FALSE",
        QuestionType.FillBlank => "FILL_BLANK",
        QuestionType.Matching => "MATCHING",
        QuestionType.ShortEssay => "SHORT_ESSAY",
        QuestionType.Essay => "ESSAY",
        _ => type.ToString().ToUpperInvariant(),
    };

    public static bool TryParseDifficultyScheme(string? raw, out DifficultyScheme scheme)
    {
        if (string.IsNullOrWhiteSpace(raw))
        {
            scheme = default;
            return false;
        }

        string normalized = raw.Trim().Replace("_", string.Empty, StringComparison.Ordinal).ToUpperInvariant();
        switch (normalized)
        {
            case "EASYHARD":
            case "BASIC":
                scheme = DifficultyScheme.EasyHard;
                return true;
            case "LEVEL15":
            case "SCORE15":
                scheme = DifficultyScheme.Level15;
                return true;
            case "COGNITIVE4":
            case "BLOOM":
                scheme = DifficultyScheme.Cognitive4;
                return true;
            default:
                return Enum.TryParse(normalized, ignoreCase: true, out scheme);
        }
    }

    public static string ToApiString(this DifficultyScheme scheme) => scheme switch
    {
        DifficultyScheme.EasyHard => "EASY_HARD",
        DifficultyScheme.Level15 => "LEVEL_1_5",
        DifficultyScheme.Cognitive4 => "COGNITIVE_4",
        _ => scheme.ToString().ToUpperInvariant(),
    };
}
