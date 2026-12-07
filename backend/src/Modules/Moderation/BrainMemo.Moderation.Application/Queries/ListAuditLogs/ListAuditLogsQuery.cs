using BrainMemo.Identity.Contracts;
using BrainMemo.Moderation.Application.Abstractions;
using BrainMemo.Moderation.Application.DTOs;
using BrainMemo.Moderation.Contracts.Enums;
using BrainMemo.Moderation.Domain.Entities;
using BrainMemo.SharedKernel.Results;
using MediatR;

namespace BrainMemo.Moderation.Application.Queries.ListAuditLogs;

public sealed record ListAuditLogsQuery(
    string? Action,
    string? ObjectType,
    Guid? ActorUserId,
    DateTimeOffset? From,
    DateTimeOffset? To,
    int Page = 1,
    int PageSize = 20,
    string? ActorType = null,
    string? Search = null) : IRequest<Result<PagedListResponse<AuditLogDto>>>;

public sealed class ListAuditLogsQueryHandler(
    IModerationRepository repository,
    IIdentityContract? identityContract = null) : IRequestHandler<ListAuditLogsQuery, Result<PagedListResponse<AuditLogDto>>>
{
    public async Task<Result<PagedListResponse<AuditLogDto>>> Handle(ListAuditLogsQuery query, CancellationToken ct)
    {
        AuditAction? action = null;
        if (!string.IsNullOrWhiteSpace(query.Action) && Enum.TryParse<AuditAction>(query.Action.Replace("_", string.Empty), true, out var parsedAction))
        {
            action = parsedAction;
        }

        AuditObjectType? objectType = null;
        if (!string.IsNullOrWhiteSpace(query.ObjectType))
        {
            string normalizedObjType = query.ObjectType.Trim().ToUpperInvariant() switch
            {
                "USER_ACCOUNT" or "ACCOUNT" => nameof(AuditObjectType.User),
                var raw => raw,
            };
            if (Enum.TryParse<AuditObjectType>(normalizedObjType, true, out var parsedObjType))
            {
                objectType = parsedObjType;
            }
        }

        AuditActorType? actorType = null;
        if (!string.IsNullOrWhiteSpace(query.ActorType) && Enum.TryParse<AuditActorType>(query.ActorType.Trim(), true, out var parsedActorType))
        {
            actorType = parsedActorType;
        }

        int page = Math.Max(1, query.Page);
        int pageSize = Math.Clamp(query.PageSize, 1, 50);

        PagedListResponse<AuditLog> logs = await repository.ListAuditLogsAsync(
            action,
            objectType,
            query.ActorUserId,
            actorType,
            query.Search,
            query.From,
            query.To,
            page,
            pageSize,
            ct).ConfigureAwait(false);

        Dictionary<Guid, string> userEmailMap = [];
        if (identityContract != null && logs.Items.Count > 0)
        {
            Guid[] lookupIds = logs.Items
                .SelectMany(l =>
                {
                    List<Guid> ids = [];
                    if (l.ActorUserId is { } actorId && actorId != Guid.Empty)
                    {
                        ids.Add(actorId);
                    }
                    if (l.ObjectType == AuditObjectType.User && l.ObjectId != Guid.Empty && string.IsNullOrWhiteSpace(l.ObjectLabel))
                    {
                        ids.Add(l.ObjectId);
                    }
                    return ids;
                })
                .Distinct()
                .ToArray();

            if (lookupIds.Length > 0)
            {
                Result<IReadOnlyList<UserSummaryDto>> summaries = await identityContract
                    .GetUserSummary(lookupIds, ct)
                    .ConfigureAwait(false);
                if (summaries.IsSuccess)
                {
                    foreach (UserSummaryDto user in summaries.Value)
                    {
                        userEmailMap[user.Id] = user.Email;
                    }
                }
            }
        }

        List<AuditLogDto> dtos = logs.Items.Select(l =>
        {
            string? actorName = l.ActorUserId is { } actorId && userEmailMap.TryGetValue(actorId, out string? actorEmail)
                ? actorEmail
                : null;

            string? objectLabel = !string.IsNullOrWhiteSpace(l.ObjectLabel)
                ? l.ObjectLabel
                : (l.ObjectType == AuditObjectType.User && userEmailMap.TryGetValue(l.ObjectId, out string? targetEmail)
                    ? targetEmail
                    : null);

            return new AuditLogDto(
                l.Id,
                l.OccurredAt,
                l.ActorType.ToString().ToUpperInvariant(),
                l.ActorUserId,
                l.Action.ToCanonicalCode(),
                l.ObjectType.ToString().ToUpperInvariant(),
                l.ObjectId,
                objectLabel,
                l.Reason,
                l.Details,
                l.ReportId,
                l.SanctionId,
                actorName);
        }).ToList();

        return Result.Success(new PagedListResponse<AuditLogDto>(dtos, logs.Meta));
    }
}
