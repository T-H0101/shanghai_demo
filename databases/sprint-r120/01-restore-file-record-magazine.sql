-- R.120 单文件回迁记录补记盘笼 RFID。
-- 文件夹回迁继续使用 unified_restore_jobs / unified_restore_job_sites，不合并表。

ALTER TABLE unified_restore_file_records
  ADD COLUMN IF NOT EXISTS magazine_rfid VARCHAR(100);
