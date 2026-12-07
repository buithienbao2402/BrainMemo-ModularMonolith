-- Idempotent migration for existing databases (production / dev)
-- Adds result_json, model_name, duration_ms to ai_generation_job and relaxes source_kind check constraints
-- so custom prompt (source_text) and chapter selection (source_chapter_id) can be used together.

SET @col_result_json = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_generation_job' AND COLUMN_NAME = 'result_json'
);
SET @sql_result_json = IF(@col_result_json = 0,
  'ALTER TABLE ai_generation_job ADD COLUMN result_json MEDIUMTEXT NULL DEFAULT NULL AFTER result_count',
  'SELECT 1');
PREPARE stmt1 FROM @sql_result_json; EXECUTE stmt1; DEALLOCATE PREPARE stmt1;

SET @col_model_name = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_generation_job' AND COLUMN_NAME = 'model_name'
);
SET @sql_model_name = IF(@col_model_name = 0,
  'ALTER TABLE ai_generation_job ADD COLUMN model_name VARCHAR(100) NULL DEFAULT NULL AFTER result_json',
  'SELECT 1');
PREPARE stmt2 FROM @sql_model_name; EXECUTE stmt2; DEALLOCATE PREPARE stmt2;

SET @col_duration_ms = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_generation_job' AND COLUMN_NAME = 'duration_ms'
);
SET @sql_duration_ms = IF(@col_duration_ms = 0,
  'ALTER TABLE ai_generation_job ADD COLUMN duration_ms INT UNSIGNED NULL DEFAULT NULL AFTER model_name',
  'SELECT 1');
PREPARE stmt3 FROM @sql_duration_ms; EXECUTE stmt3; DEALLOCATE PREPARE stmt3;

SET @ck_pasted = (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_generation_job' AND CONSTRAINT_NAME = 'ck_ai_job_pasted'
);
SET @sql_ck_pasted = IF(@ck_pasted > 0,
  'ALTER TABLE ai_generation_job DROP CHECK ck_ai_job_pasted',
  'SELECT 1');
PREPARE stmt4 FROM @sql_ck_pasted; EXECUTE stmt4; DEALLOCATE PREPARE stmt4;

SET @ck_chapter = (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'ai_generation_job' AND CONSTRAINT_NAME = 'ck_ai_job_chapter'
);
SET @sql_ck_chapter = IF(@ck_chapter > 0,
  'ALTER TABLE ai_generation_job DROP CHECK ck_ai_job_chapter',
  'SELECT 1');
PREPARE stmt5 FROM @sql_ck_chapter; EXECUTE stmt5; DEALLOCATE PREPARE stmt5;
