-- Idempotent migration for existing databases (production / dev)
-- Ensures mod_audit_log.action ENUM includes 'COURSE_UNPUBLISHED' for admin unpublish audit logs.

SET @has_course_unpublished = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'mod_audit_log'
    AND COLUMN_NAME = 'action'
    AND COLUMN_TYPE LIKE '%''COURSE_UNPUBLISHED''%'
);

SET @sql_alter_audit_action = IF(@has_course_unpublished = 0,
  'ALTER TABLE mod_audit_log MODIFY COLUMN action ENUM(''REPORT_ACCEPTED'',''REPORT_REJECTED'',''COMMENT_DELETED'',''COMMENT_RESTORED'',''COURSE_HIDDEN'',''COURSE_RESTORED'',''COURSE_PERMANENTLY_DELETED'',''ACCOUNT_LOCKED_TEMPORARY'',''ACCOUNT_LOCKED_PERMANENT'',''ACCOUNT_UNLOCKED'',''COURSE_PUBLISH_APPROVED'',''COURSE_PUBLISH_REJECTED'',''ADMIN_ROLE_GRANTED'',''ADMIN_ROLE_REVOKED'',''COURSE_UNPUBLISHED'') NOT NULL',
  'SELECT 1');

PREPARE stmt_audit_action FROM @sql_alter_audit_action;
EXECUTE stmt_audit_action;
DEALLOCATE PREPARE stmt_audit_action;
