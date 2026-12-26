-- R.111 总控回迁清单：只记汇总，不存文件明细。
-- 本轮先写入文件夹回迁记录。

CREATE TABLE IF NOT EXISTS unified_restore_jobs (
  id BIGSERIAL PRIMARY KEY,
  batch_no VARCHAR(64) NOT NULL UNIQUE,
  source_type VARCHAR(32) NOT NULL DEFAULT 'folder',
  source_site_id VARCHAR(32) NOT NULL,
  volume_id INTEGER NOT NULL,
  folder_id INTEGER,
  folder_path TEXT,
  file_total INTEGER NOT NULL DEFAULT 0,
  restorable_total INTEGER NOT NULL DEFAULT 0,
  unrestorable_total INTEGER NOT NULL DEFAULT 0,
  scanned_count INTEGER NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL,
  precheck_passed BOOLEAN NOT NULL DEFAULT FALSE,
  summary_json JSONB,
  error_message TEXT,
  created_by VARCHAR(128),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restore_jobs_folder
  ON unified_restore_jobs (source_site_id, volume_id, folder_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_restore_jobs_status
  ON unified_restore_jobs (status, updated_at DESC);

CREATE TABLE IF NOT EXISTS unified_restore_job_sites (
  id BIGSERIAL PRIMARY KEY,
  job_id BIGINT NOT NULL REFERENCES unified_restore_jobs(id),
  site_code VARCHAR(32) NOT NULL,
  site_name VARCHAR(128),
  device_ip VARCHAR(64),
  device_port VARCHAR(32),
  device_name VARCHAR(128),
  lib_id INTEGER,
  magazine_rfids TEXT[],
  planned_count INTEGER NOT NULL DEFAULT 0,
  pushed_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  site_task_id VARCHAR(64),
  restore_root_path TEXT,
  batch_seq INTEGER NOT NULL DEFAULT 0,
  es_search_after TEXT,
  status VARCHAR(32) NOT NULL DEFAULT 'pending',
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_restore_job_sites_job
  ON unified_restore_job_sites (job_id, site_code);

CREATE UNIQUE INDEX IF NOT EXISTS uq_restore_job_sites_device
  ON unified_restore_job_sites (
    job_id,
    site_code,
    COALESCE(device_ip, ''),
    COALESCE(device_port, '')
  );
