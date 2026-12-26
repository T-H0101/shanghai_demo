-- R.113 总控单文件回迁记录。只记这一条文件、目标位置和站点任务号。
-- 文件夹回迁继续使用 unified_restore_jobs / unified_restore_job_sites。
-- 不保存文件夹回迁的全部文件明细。

CREATE TABLE IF NOT EXISTS unified_restore_file_records (
  id BIGSERIAL PRIMARY KEY,
  request_id VARCHAR(64) NOT NULL,
  site_code VARCHAR(32) NOT NULL,
  site_name VARCHAR(128),
  site_task_id VARCHAR(64),
  file_path TEXT NOT NULL,
  restore_root_path TEXT,
  device_ip VARCHAR(64),
  device_port VARCHAR(32),
  device_name VARCHAR(128),
  magazine_rfid VARCHAR(100),
  restore_file_id VARCHAR(64),
  created_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_restore_file_records_site_task
  ON unified_restore_file_records (site_code, site_task_id)
  WHERE site_task_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_restore_file_records_request
  ON unified_restore_file_records (request_id, created_at DESC);

COMMENT ON TABLE unified_restore_file_records IS
  'Control-plane single-file restore record. Joined to synced tbl_task by site_code + site_task_id.';
