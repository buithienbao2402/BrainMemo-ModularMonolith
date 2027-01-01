namespace BrainMemo.Moderation.Infrastructure.AiModeration;

public sealed class ModerationAiOptions
{
    public const string SectionName = "ModerationAi";

    public bool Enabled { get; set; } = true;

    public string BaseUrl { get; set; } = "http://localhost:8001";

    public int TimeoutSeconds { get; set; } = 5;
}
