using BrainMemo.Moderation.Application.Abstractions;
using BrainMemo.Moderation.Application.DTOs;
using BrainMemo.Moderation.Contracts.Enums;
using BrainMemo.Moderation.Domain.Entities;
using BrainMemo.SharedKernel.Results;
using MediatR;

namespace BrainMemo.Moderation.Application.Queries.ListSanctions;

public sealed record ListSanctionsQuery(
    bool? Active,
    string? Type,
    int Page = 1,
    int PageSize = 20,
    string? TargetType = null) : IRequest<Result<PagedListResponse<SanctionDto>>>;

public sealed class ListSanctionsQueryHandler(
    IModerationRepository repository) : IRequestHandler<ListSanctionsQuery, Result<PagedListResponse<SanctionDto>>>
{
    public async Task<Result<PagedListResponse<SanctionDto>>> Handle(ListSanctionsQuery query, CancellationToken ct)
    {
        SanctionType? sanctionType = null;
        if (!string.IsNullOrWhiteSpace(query.Type) && Enum.TryParse<SanctionType>(query.Type.Replace("_", string.Empty), true, out var parsedType))
        {
            sanctionType = parsedType;
        }

        SanctionTargetType? targetType = null;
        if (!string.IsNullOrWhiteSpace(query.TargetType))
        {
            string normalizedTarget = query.TargetType.Trim().ToUpperInvariant();
            if (normalizedTarget == "ACCOUNT")
            {
                normalizedTarget = "USER";
            }

            if (Enum.TryParse<SanctionTargetType>(normalizedTarget, true, out var parsedTargetType))
            {
                targetType = parsedTargetType;
            }
        }

        int page = Math.Max(1, query.Page);
        int pageSize = Math.Clamp(query.PageSize, 1, 50);

        PagedListResponse<Sanction> sanctions = await repository.ListSanctionsAsync(
            query.Active,
            sanctionType,
            targetType,
            page,
            pageSize,
            ct).ConfigureAwait(false);

        DateTimeOffset utcNow = DateTimeOffset.UtcNow;
        List<SanctionDto> dtos = sanctions.Items.Select(s =>
        {
            string canonicalSanctionType = s.SanctionType.ToCanonicalCode();
            string canonicalTargetType = s.TargetType.ToCanonicalCode();
            bool isExpired = s.LiftedAt is null && s.ExpiresAt.HasValue && s.ExpiresAt.Value <= utcNow;
            bool isActive = s.IsActive && !isExpired;
            string status = s.LiftedAt.HasValue
                ? "LIFTED"
                : isExpired
                    ? "EXPIRED"
                    : "ACTIVE";

            return new SanctionDto(
                s.Id,
                s.ReportId,
                canonicalSanctionType,
                canonicalTargetType,
                s.TargetId,
                s.SubjectUserId,
                s.Reason,
                s.AppliedByUserId,
                s.AppliedAt,
                s.ExpiresAt,
                s.LiftedAt,
                s.LiftedByUserId,
                s.LiftReason,
                s.LiftKind?.ToString().ToUpperInvariant(),
                isActive,
                canonicalSanctionType,
                status);
        }).ToList();

        return Result.Success(new PagedListResponse<SanctionDto>(dtos, sanctions.Meta));
    }
}
