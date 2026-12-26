-- R.111 回迁批次文件明细：确认发起后按批次建普通表，终态删除。
-- 本脚本只给回迁清单增加定位列。明细表由总控在运行时按批次创建。

ALTER TABLE unified_restore_jobs
  ADD COLUMN IF NOT EXISTS file_table_name VARCHAR(128),
  ADD COLUMN IF NOT EXISTS file_snapshot_done BOOLEAN NOT NULL DEFAULT FALSE;
