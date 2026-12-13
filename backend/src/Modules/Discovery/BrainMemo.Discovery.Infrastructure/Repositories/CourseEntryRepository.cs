using BrainMemo.Discovery.Domain.Entities;
using BrainMemo.Discovery.Domain.Repositories;
using BrainMemo.Discovery.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;

namespace BrainMemo.Discovery.Infrastructure.Repositories;

public sealed class CourseEntryRepository : ICourseEntryRepository
{
    private readonly DiscoveryDbContext _dbContext;

    public CourseEntryRepository(DiscoveryDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public async Task<CourseEntry?> GetByIdAsync(Guid courseId, CancellationToken ct = default)
    {
        return await _dbContext.CourseEntries.FindAsync([courseId], ct);
    }

    public async Task<IReadOnlyList<CourseEntry>> GetByIdsAsync(IEnumerable<Guid> courseIds, CancellationToken ct = default)
    {
        List<Guid> idList = courseIds.Distinct().ToList();
        if (idList.Count == 0)
        {
            return [];
        }

        return await _dbContext.CourseEntries
            .Where(e => idList.Contains(e.CourseId))
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<CourseEntry>> GetByOwnerUserIdAsync(Guid ownerUserId, CancellationToken ct = default)
    {
        return await _dbContext.CourseEntries
            .Where(e => e.OwnerUserId == ownerUserId)
            .ToListAsync(ct);
    }

    public async Task UpsertAsync(CourseEntry entry, CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(entry);

        CourseEntry? existing = await _dbContext.CourseEntries.FindAsync([entry.CourseId], ct);
        if (existing is null)
        {
            await _dbContext.CourseEntries.AddAsync(entry, ct);
        }
        else
        {
            _dbContext.Entry(existing).CurrentValues.SetValues(entry);
            existing.TagList = entry.TagList;
        }

        await _dbContext.SaveChangesAsync(ct);
    }

    public async Task DeleteAsync(Guid courseId, CancellationToken ct = default)
    {
        CourseEntry? existing = await _dbContext.CourseEntries.FindAsync([courseId], ct);
        if (existing is not null)
        {
            _dbContext.CourseEntries.Remove(existing);
            await _dbContext.SaveChangesAsync(ct);
        }
    }

    public async Task<IReadOnlyList<CourseEntry>> GetRecentlyUpdatedAsync(int limit, CancellationToken ct = default)
    {
        return await _dbContext.CourseEntries
            .AsNoTracking()
            .OrderByDescending(e => e.LastUpdatedAt)
            .Take(limit)
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<CourseEntry>> GetRecommendedRandomAsync(int limit, CancellationToken ct = default)
    {
        // Sử dụng OrderBy(Guid.NewGuid()) tương thích cả MySQL và InMemory provider
        return await _dbContext.CourseEntries
            .AsNoTracking()
            .OrderBy(_ => Guid.NewGuid())
            .Take(limit)
            .ToListAsync(ct);
    }

    public async Task<IReadOnlyList<CourseEntry>> GetRelatedCoursesAsync(
        Guid courseId,
        IReadOnlyList<string> tags,
        int limit,
        CancellationToken ct = default)
    {
        var others = await _dbContext.CourseEntries
            .AsNoTracking()
            .Where(e => e.CourseId != courseId)
            .ToListAsync(ct);

        if (others.Count == 0)
        {
            return Array.Empty<CourseEntry>();
        }

        var tagSet = new HashSet<string>(
            tags.Where(t => !string.IsNullOrWhiteSpace(t)).Select(t => t.Trim()),
            StringComparer.OrdinalIgnoreCase);

        return others
            .Select(e => new
            {
                Entry = e,
                OverlapCount = e.TagList is null || tagSet.Count == 0
                    ? 0
                    : e.TagList.Count(t => tagSet.Contains(t.Trim())),
            })
            .OrderByDescending(x => x.OverlapCount)
            .ThenByDescending(x => x.Entry.NominationCount)
            .ThenByDescending(x => x.Entry.LearnerCount)
            .ThenByDescending(x => x.Entry.LastUpdatedAt)
            .Take(Math.Clamp(limit, 1, 20))
            .Select(x => x.Entry)
            .ToList();
    }

    public Task<(IReadOnlyList<CourseEntry> Items, int TotalCount)> SearchAsync(
        string? q,
        string? tag,
        string? accessMode,
        string? status,
        string? sort,
        int page,
        int pageSize,
        CancellationToken ct = default) =>
        SearchAsync(q, tag, accessMode, status, sort, page, pageSize, null, ct);

    public async Task<(IReadOnlyList<CourseEntry> Items, int TotalCount)> SearchAsync(
        string? q,
        string? tag,
        string? accessMode,
        string? status,
        string? sort,
        int page,
        int pageSize,
        Guid? ownerId,
        CancellationToken ct = default)
    {
        IQueryable<CourseEntry> query = _dbContext.CourseEntries.AsNoTracking();

        if (ownerId.HasValue && ownerId.Value != Guid.Empty)
        {
            query = query.Where(e => e.OwnerUserId == ownerId.Value);
        }

        if (!string.IsNullOrWhiteSpace(accessMode))
        {
            query = query.Where(e => e.AccessMode == accessMode);
        }

        if (!string.IsNullOrWhiteSpace(status))
        {
            query = query.Where(e => e.CourseStatus == status);
        }

        // Lọc từ khóa (tên khóa học, tác giả, mô tả hoặc tag) và tag (hỗ trợ nhiều tag phân tách bằng dấu phẩy)
        string keyword = q?.Trim() ?? string.Empty;
        string[] selectedTags = string.IsNullOrWhiteSpace(tag)
            ? []
            : tag.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToArray();

        List<CourseEntry> candidates = await query.ToListAsync(ct);

        if (!string.IsNullOrEmpty(keyword))
        {
            candidates = candidates
                .Where(e =>
                    e.Name.Contains(keyword, StringComparison.OrdinalIgnoreCase) ||
                    e.OwnerDisplayName.Contains(keyword, StringComparison.OrdinalIgnoreCase) ||
                    (!string.IsNullOrEmpty(e.Description) && e.Description.Contains(keyword, StringComparison.OrdinalIgnoreCase)) ||
                    (e.TagList != null && e.TagList.Any(t => t.Contains(keyword, StringComparison.OrdinalIgnoreCase))))
                .ToList();
        }

        if (selectedTags.Length > 0)
        {
            candidates = candidates
                .Where(e => e.TagList != null && selectedTags.All(st =>
                    e.TagList.Any(t => string.Equals(t, st, StringComparison.OrdinalIgnoreCase))))
                .ToList();
        }

        int totalCount = candidates.Count;

        // 6 Tiêu chí sắp xếp theo FR-DSC-09:
        IEnumerable<CourseEntry> sorted = sort?.ToUpperInvariant() switch
        {
            "NEWEST_LAUNCH" => candidates
                .OrderByDescending(e => e.FirstPublishedAt ?? e.LastUpdatedAt)
                .ThenByDescending(e => e.LastUpdatedAt)
                .ThenByDescending(e => e.CourseId),
            "MOST_REVIEWED" => candidates
                .OrderByDescending(e => e.ReviewCount)
                .ThenByDescending(e => e.AvgRating ?? 0m)
                .ThenByDescending(e => e.LastUpdatedAt)
                .ThenByDescending(e => e.CourseId),
            "MOST_NOMINATED" => candidates
                .OrderByDescending(e => e.NominationCount)
                .ThenByDescending(e => e.LastUpdatedAt)
                .ThenByDescending(e => e.CourseId),
            "MOST_LEARNERS" => candidates
                .OrderByDescending(e => e.LearnerCount)
                .ThenByDescending(e => e.LastUpdatedAt)
                .ThenByDescending(e => e.CourseId),
            "MOST_COMMENTED" => candidates
                .OrderByDescending(e => e.CommentCount)
                .ThenByDescending(e => e.LastUpdatedAt)
                .ThenByDescending(e => e.CourseId),
            _ => candidates
                .OrderByDescending(e => e.LastUpdatedAt)
                .ThenByDescending(e => e.FirstPublishedAt ?? e.LastUpdatedAt)
                .ThenByDescending(e => e.CourseId), // RECENTLY_UPDATED (mặc định)
        };

        List<CourseEntry> items = sorted
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToList();

        return (items, totalCount);
    }

    public async Task<int> CountEligibleCoursesAsync(CancellationToken ct = default)
    {
        return await _dbContext.CourseEntries.CountAsync(ct);
    }

    public async Task<int> GetRankByLearnerCountAsync(Guid courseId, CancellationToken ct = default)
    {
        CourseEntry? target = await _dbContext.CourseEntries.FindAsync([courseId], ct);
        if (target is null)
        {
            return 0;
        }

        int higherCount = await _dbContext.CourseEntries
            .CountAsync(e => e.LearnerCount > target.LearnerCount, ct);

        return higherCount + 1;
    }

    public async Task<int> GetRankByNominationCountAsync(Guid courseId, CancellationToken ct = default)
    {
        CourseEntry? target = await _dbContext.CourseEntries.FindAsync([courseId], ct);
        if (target is null)
        {
            return 0;
        }

        int higherCount = await _dbContext.CourseEntries
            .CountAsync(e => e.NominationCount > target.NominationCount, ct);

        return higherCount + 1;
    }

    public async Task<int> GetRankByReviewCountAsync(Guid courseId, CancellationToken ct = default)
    {
        CourseEntry? target = await _dbContext.CourseEntries.FindAsync([courseId], ct);
        if (target is null)
        {
            return 0;
        }

        int higherCount = await _dbContext.CourseEntries
            .CountAsync(e => e.ReviewCount > target.ReviewCount, ct);

        return higherCount + 1;
    }
}
