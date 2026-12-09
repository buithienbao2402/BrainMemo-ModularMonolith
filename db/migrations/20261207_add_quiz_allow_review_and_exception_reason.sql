-- Idempotent migration for existing databases (production / dev)
-- Adds allow_review to cnt_quiz_config and reason to cnt_quiz_exception

SET @col_allow_review = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cnt_quiz_config'
    AND COLUMN_NAME = 'allow_review'
);
SET @sql_allow_review = IF(
  @col_allow_review = 0,
  'ALTER TABLE cnt_quiz_config ADD COLUMN allow_review BOOLEAN NOT NULL DEFAULT TRUE AFTER password_hash',
  'SELECT 1'
);
PREPARE stmt1 FROM @sql_allow_review;
EXECUTE stmt1;
DEALLOCATE PREPARE stmt1;

SET @col_reason = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cnt_quiz_exception'
    AND COLUMN_NAME = 'reason'
);
SET @sql_reason = IF(
  @col_reason = 0,
  'ALTER TABLE cnt_quiz_exception ADD COLUMN reason VARCHAR(200) NULL DEFAULT NULL AFTER extended_close_at',
  'SELECT 1'
);
PREPARE stmt2 FROM @sql_reason;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;
