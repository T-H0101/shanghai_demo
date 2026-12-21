-- 设备列表盘位统计：按站点+设备等值过滤 unified_slots / unified_magazines
CREATE INDEX IF NOT EXISTS idx_slots_site_device
  ON unified_slots (source_site_id, device_id);

CREATE INDEX IF NOT EXISTS idx_magazines_site
  ON unified_magazines (source_site_id);
