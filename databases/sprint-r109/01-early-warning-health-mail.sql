-- Sprint R.109: 站点离线预警 + 邮件多选级别/类型 + 升级再发
-- 依赖 sprint-r108 early_warning_mail_* / sprint-r101 unified_early_warnings 投影列

-- 邮件设置：多选级别、多选类型、升级再推送
ALTER TABLE early_warning_mail_settings
  ADD COLUMN IF NOT EXISTS notify_levels JSONB NOT NULL DEFAULT '[0,1,2,3]'::jsonb;

ALTER TABLE early_warning_mail_settings
  ADD COLUMN IF NOT EXISTS notify_types JSONB NOT NULL DEFAULT '[0,1,2,3]'::jsonb;

ALTER TABLE early_warning_mail_settings
  ADD COLUMN IF NOT EXISTS resend_on_level_upgrade BOOLEAN NOT NULL DEFAULT TRUE;

COMMENT ON COLUMN early_warning_mail_settings.notify_levels IS '允许发信的预警级别多选 JSON 数组，如 [0,1,2,3]';
COMMENT ON COLUMN early_warning_mail_settings.notify_types IS '允许发信的预警类型多选 JSON 数组；3=站点离线';
COMMENT ON COLUMN early_warning_mail_settings.resend_on_level_upgrade IS 'true 时级别升高且新级别在勾选内则再发一封';
COMMENT ON COLUMN early_warning_mail_settings.min_level IS '遗留：最低级别；读配置时若 notify_levels 为空可回退';

-- 兼容：把旧 min_level 填进 notify_levels（仅当仍是默认全选且 min_level 有值）
UPDATE early_warning_mail_settings
SET notify_levels = (
  SELECT COALESCE(jsonb_agg(v ORDER BY v), '[0,1,2,3]'::jsonb)
  FROM generate_series(COALESCE(min_level, 0), 3) AS v
)
WHERE id = 1
  AND min_level IS NOT NULL
  AND notify_levels = '[0,1,2,3]'::jsonb;

-- 发送台账：上次通知时的级别（升级再发依据）
ALTER TABLE early_warning_mail_sent
  ADD COLUMN IF NOT EXISTS last_notified_level SMALLINT;

COMMENT ON COLUMN early_warning_mail_sent.last_notified_level IS '上次成功发信时的 warning_level；升级再发时与当前级别比较';

-- 平台侧预警配置（总控自产类型可扩展；升级为全局策略）
-- 注意：已有库 CREATE IF NOT EXISTS 不会补列，必须先 ADD COLUMN 再 COMMENT
CREATE TABLE IF NOT EXISTS early_warning_platform_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  health_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  health_probe_interval_seconds INTEGER NOT NULL DEFAULT 300
    CHECK (health_probe_interval_seconds >= 60 AND health_probe_interval_seconds <= 86400),
  escalate_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  escalate_interval_hours INTEGER NOT NULL DEFAULT 24
    CHECK (escalate_interval_hours >= 1 AND escalate_interval_hours <= 8760),
  escalate_to_error_hours INTEGER NOT NULL DEFAULT 24,
  escalate_to_severe_hours INTEGER NOT NULL DEFAULT 72,
  escalate_to_urgent_hours INTEGER NOT NULL DEFAULT 168,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE early_warning_platform_settings
  ADD COLUMN IF NOT EXISTS health_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE early_warning_platform_settings
  ADD COLUMN IF NOT EXISTS health_probe_interval_seconds INTEGER NOT NULL DEFAULT 300;
ALTER TABLE early_warning_platform_settings
  ADD COLUMN IF NOT EXISTS escalate_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE early_warning_platform_settings
  ADD COLUMN IF NOT EXISTS escalate_interval_hours INTEGER NOT NULL DEFAULT 24;
ALTER TABLE early_warning_platform_settings
  ADD COLUMN IF NOT EXISTS escalate_to_error_hours INTEGER NOT NULL DEFAULT 24;
ALTER TABLE early_warning_platform_settings
  ADD COLUMN IF NOT EXISTS escalate_to_severe_hours INTEGER NOT NULL DEFAULT 72;
ALTER TABLE early_warning_platform_settings
  ADD COLUMN IF NOT EXISTS escalate_to_urgent_hours INTEGER NOT NULL DEFAULT 168;
ALTER TABLE early_warning_platform_settings
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

COMMENT ON TABLE early_warning_platform_settings IS '总控预警配置（可扩展多种总控类型）；站点同步预警由站点决定';
COMMENT ON COLUMN early_warning_platform_settings.health_enabled IS '是否启用站点离线探测';
COMMENT ON COLUMN early_warning_platform_settings.escalate_enabled IS '仅总控自产预警：未处理超时是否升为紧急；站点推送预警不改';
COMMENT ON COLUMN early_warning_platform_settings.escalate_interval_hours IS '总控自产预警：相对 triggered_at 超时后直接升紧急；不改预警时间';

INSERT INTO early_warning_platform_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

COMMENT ON COLUMN unified_early_warnings.warning_type IS
  '0空间不足 / 1温度异常 / 2设备异常 / 3站点离线(总控自产)';
