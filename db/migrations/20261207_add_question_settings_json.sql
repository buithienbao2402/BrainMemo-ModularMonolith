-- Idempotent migration for existing databases (production / dev)
-- Adds settings_json column to cnt_question

SET @col_settings_json = (
  SELECT COUNT(*)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'cnt_question'
    AND COLUMN_NAME = 'settings_json'
);
SET @sql_settings_json = IF(
  @col_settings_json = 0,
  'ALTER TABLE cnt_question ADD COLUMN settings_json TEXT NULL DEFAULT NULL AFTER ai_item_no',
  'SELECT 1'
);
PREPARE stmt1 FROM @sql_settings_json;
EXECUTE stmt1;
DEALLOCATE PREPARE stmt1;
