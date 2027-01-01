using BrainMemo.BuildingBlocks.Abstractions.Events;
using BrainMemo.Learning.Contracts.Events;
using BrainMemo.Moderation.Infrastructure.AiModeration;

namespace BrainMemo.Moderation.Infrastructure.EventHandlers;

public sealed class CommentCreatedModerationEventHandler(
    ICommentModerationQueue queue) : IIntegrationEventHandler<CommentCreated>
{
    public async Task HandleAsync(CommentCreated @event, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(@event);

        if (string.IsNullOrWhiteSpace(@event.Content))
        {
            return;
        }

        await queue.EnqueueAsync(
            new CommentModerationJob(
                EventId: @event.EventId,
                CommentId: @event.CommentId,
                CourseId: @event.CourseId,
                AuthorUserId: @event.AuthorUserId,
                Content: @event.Content),
            ct).ConfigureAwait(false);
    }
}

public sealed class CommentEditedModerationEventHandler(
    ICommentModerationQueue queue) : IIntegrationEventHandler<CommentEdited>
{
    public async Task HandleAsync(CommentEdited @event, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(@event);

        if (string.IsNullOrWhiteSpace(@event.Content))
        {
            return;
        }

        await queue.EnqueueAsync(
            new CommentModerationJob(
                EventId: @event.EventId,
                CommentId: @event.CommentId,
                CourseId: @event.CourseId,
                AuthorUserId: @event.AuthorUserId,
                Content: @event.Content),
            ct).ConfigureAwait(false);
    }
}
