-- R.116 文件夹回迁记录用户选择的挂载盘 lib_id。
-- 同一站点多台挂载盘可能共用 IP，不能只靠 device_ip / device_port 定位。

ALTER TABLE unified_restore_job_sites
  ADD COLUMN IF NOT EXISTS lib_id INTEGER;
