using System.Data.Common;
using BrainMemo.Moderation.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace BrainMemo.Moderation.Infrastructure.BackgroundJobs;

/// <summary>
/// Ensures <c>mod_audit_log.action</c> ENUM includes all audit actions at startup
/// so admin role changes and course unpublishing never fail on unmigrated MySQL databases.
/// </summary>
public sealed class AuditLogSchemaSyncWorker(
    IServiceProvider serviceProvider,
    ILogger<AuditLogSchemaSyncWorker> logger) : IHostedService
{
    public async Task StartAsync(CancellationToken cancellationToken)
    {
        try
        {
            using IServiceScope scope = serviceProvider.CreateScope();
            ModerationDbContext dbContext = scope.ServiceProvider.GetRequiredService<ModerationDbContext>();

            if (!dbContext.Database.IsRelational())
            {
                return;
            }

            DbConnection connection = dbContext.Database.GetDbConnection();
            bool shouldClose = connection.State != System.Data.ConnectionState.Open;
            if (shouldClose)
            {
                await connection.OpenAsync(cancellationToken).ConfigureAwait(false);
            }

            try
            {
                string? columnType = null;
                await using (DbCommand cmd = connection.CreateCommand())
                {
                    cmd.CommandText = """
                        SELECT COLUMN_TYPE
                        FROM information_schema.COLUMNS
                        WHERE TABLE_SCHEMA = DATABASE()
                          AND TABLE_NAME = 'mod_audit_log'
                          AND COLUMN_NAME = 'action'
                        LIMIT 1
                        """;
                    object? scalar = await cmd.ExecuteScalarAsync(cancellationToken).ConfigureAwait(false);
                    columnType = scalar as string;
                }

                if (string.IsNullOrWhiteSpace(columnType))
                {
                    return;
                }

                bool hasAllActions =
                    columnType.Contains("ADMIN_ROLE_GRANTED", StringComparison.OrdinalIgnoreCase)
                    && columnType.Contains("ADMIN_ROLE_REVOKED", StringComparison.OrdinalIgnoreCase)
                    && columnType.Contains("COURSE_UNPUBLISHED", StringComparison.OrdinalIgnoreCase);

                if (hasAllActions)
                {
                    return;
                }

                const string alterSql =
                    "ALTER TABLE mod_audit_log MODIFY COLUMN action "
                    + "ENUM('REPORT_ACCEPTED','REPORT_REJECTED','COMMENT_DELETED','COMMENT_RESTORED',"
                    + "'COURSE_HIDDEN','COURSE_RESTORED','COURSE_PERMANENTLY_DELETED',"
                    + "'ACCOUNT_LOCKED_TEMPORARY','ACCOUNT_LOCKED_PERMANENT','ACCOUNT_UNLOCKED',"
                    + "'COURSE_PUBLISH_APPROVED','COURSE_PUBLISH_REJECTED',"
                    + "'ADMIN_ROLE_GRANTED','ADMIN_ROLE_REVOKED','COURSE_UNPUBLISHED') NOT NULL";

                await dbContext.Database.ExecuteSqlRawAsync(alterSql, cancellationToken).ConfigureAwait(false);
                logger.LogInformation("Updated mod_audit_log.action ENUM schema with missing audit actions.");
            }
            finally
            {
                if (shouldClose)
                {
                    await connection.CloseAsync().ConfigureAwait(false);
                }
            }
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Skipped automatic mod_audit_log.action ENUM sync at startup.");
        }
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;
}
