using System.Threading.Channels;

namespace BrainMemo.Moderation.Infrastructure.AiModeration;

public sealed record CommentModerationJob(
    Guid EventId,
    Guid CommentId,
    Guid CourseId,
    Guid AuthorUserId,
    string Content);

public interface ICommentModerationQueue
{
    ValueTask EnqueueAsync(CommentModerationJob job, CancellationToken ct = default);

    ValueTask<CommentModerationJob> DequeueAsync(CancellationToken ct = default);
}

public sealed class CommentModerationQueue : ICommentModerationQueue
{
    private readonly Channel<CommentModerationJob> _channel = Channel.CreateUnbounded<CommentModerationJob>(
        new UnboundedChannelOptions
        {
            SingleReader = true,
            SingleWriter = false,
        });

    public ValueTask EnqueueAsync(CommentModerationJob job, CancellationToken ct = default)
    {
        return _channel.Writer.WriteAsync(job, ct);
    }

    public ValueTask<CommentModerationJob> DequeueAsync(CancellationToken ct = default)
    {
        return _channel.Reader.ReadAsync(ct);
    }
}
