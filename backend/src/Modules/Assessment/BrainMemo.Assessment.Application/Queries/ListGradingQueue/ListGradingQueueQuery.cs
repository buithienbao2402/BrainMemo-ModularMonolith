using BrainMemo.Assessment.Application.DTOs;
using BrainMemo.BuildingBlocks.Abstractions.Cqrs;

namespace BrainMemo.Assessment.Application.Queries.ListGradingQueue;

public sealed record ListGradingQueueQuery(
    Guid CourseId,
    string? Kind,
    int Page = 1,
    int PageSize = 20,
    string? Status = null) : IQuery<IReadOnlyList<GradingQueueItemDto>>;
