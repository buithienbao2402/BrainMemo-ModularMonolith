using System.Text.Json;
using System.Text.Json.Nodes;
using BrainMemo.BuildingBlocks.Abstractions.Cqrs;
using BrainMemo.Course.Contracts;
using BrainMemo.Notification.Application.Abstractions;
using BrainMemo.Notification.Application.DTOs;
using BrainMemo.Notification.Domain.Entities;
using BrainMemo.Notification.Domain.Enums;
using BrainMemo.SharedKernel.Pagination;
using BrainMemo.SharedKernel.Results;

namespace BrainMemo.Notification.Application.Queries.ListNotifications;

internal sealed class ListNotificationsQueryHandler(
    INotificationRepository notificationRepository,
    ICourseContract? courseContract = null) : IQueryHandler<ListNotificationsQuery, PagedResult<NotificationDto>>
{
    public async Task<Result<PagedResult<NotificationDto>>> Handle(ListNotificationsQuery request, CancellationToken cancellationToken)
    {
        int page = Math.Max(1, request.Page);
        int pageSize = Math.Clamp(request.PageSize <= 0 ? 20 : request.PageSize, 1, 50);

        PagedResult<NotificationItem> pagedItems = await notificationRepository
            .ListForUserAsync(request.UserId, request.UnreadOnly, page, pageSize, cancellationToken)
            .ConfigureAwait(false);

        List<Guid> missingCourseIds = [];
        foreach (NotificationItem item in pagedItems.Items)
        {
            if (TryExtractCourseIdMissingName(item.PayloadJson, out Guid cid))
            {
                missingCourseIds.Add(cid);
            }
        }

        Dictionary<Guid, string> courseNameMap = [];
        if (courseContract is not null && missingCourseIds.Count > 0)
        {
            var summaryRes = courseContract.GetCourseSummaries(missingCourseIds.Distinct().ToList(), request.UserId);
            if (summaryRes.IsSuccess && summaryRes.Value is not null)
            {
                foreach (var c in summaryRes.Value)
                {
                    if (!string.IsNullOrWhiteSpace(c.Name))
                    {
                        courseNameMap[c.Id] = c.Name;
                    }
                }
            }
        }

        List<NotificationDto> dtos = new(pagedItems.Items.Count);
        foreach (NotificationItem item in pagedItems.Items)
        {
            JsonElement payloadElement = ParseAndEnrichPayload(item.PayloadJson, courseNameMap);

            string? title = item.Announcement?.Title;
            string? body = item.Announcement?.Body;

            dtos.Add(new NotificationDto(
                item.Id,
                item.Type.ToSnakeCaseUpper(),
                payloadElement,
                title,
                body,
                item.ReadAt,
                item.CreatedAt));
        }

        return new PagedResult<NotificationDto>(
            dtos,
            pagedItems.Page,
            pagedItems.PageSize,
            pagedItems.TotalItems);
    }

    private static bool TryExtractCourseIdMissingName(string? payloadJson, out Guid courseId)
    {
        courseId = Guid.Empty;
        if (string.IsNullOrWhiteSpace(payloadJson))
        {
            return false;
        }

        try
        {
            using JsonDocument doc = JsonDocument.Parse(payloadJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Object)
            {
                return false;
            }

            bool hasName = doc.RootElement.TryGetProperty("courseName", out JsonElement nameEl)
                && nameEl.ValueKind == JsonValueKind.String
                && !string.IsNullOrWhiteSpace(nameEl.GetString());

            if (hasName)
            {
                return false;
            }

            if (doc.RootElement.TryGetProperty("courseId", out JsonElement idEl)
                && idEl.ValueKind == JsonValueKind.String
                && Guid.TryParse(idEl.GetString(), out Guid parsed)
                && parsed != Guid.Empty)
            {
                courseId = parsed;
                return true;
            }
        }
        catch
        {
            // Ignore malformed JSON
        }

        return false;
    }

    private static JsonElement ParseAndEnrichPayload(string? payloadJson, IReadOnlyDictionary<Guid, string> courseNameMap)
    {
        try
        {
            string raw = string.IsNullOrWhiteSpace(payloadJson) ? "{}" : payloadJson;
            if (courseNameMap.Count > 0 && JsonNode.Parse(raw) is JsonObject obj)
            {
                bool hasName = obj["courseName"] is JsonValue val && val.TryGetValue<string>(out string? existing) && !string.IsNullOrWhiteSpace(existing);
                if (!hasName
                    && obj["courseId"] is JsonValue idVal
                    && idVal.TryGetValue<string>(out string? cidStr)
                    && Guid.TryParse(cidStr, out Guid cid)
                    && courseNameMap.TryGetValue(cid, out string? resolvedName))
                {
                    obj["courseName"] = resolvedName;
                    raw = obj.ToJsonString();
                }
            }

            using JsonDocument doc = JsonDocument.Parse(raw);
            return doc.RootElement.Clone();
        }
        catch
        {
            using JsonDocument fallback = JsonDocument.Parse("{}");
            return fallback.RootElement.Clone();
        }
    }
}
