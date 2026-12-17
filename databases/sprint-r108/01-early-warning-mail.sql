-- Sprint R.108: 站点预警邮件提醒
-- 业务配置 + 站点↔收件人多对多 + 发送台账（防全量重推重复发信）
-- 台账键 = (source_site_id, source_record_id)，禁止 FK 到 unified_early_warnings

CREATE TABLE IF NOT EXISTS early_warning_mail_settings (
  id SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  enabled_at TIMESTAMPTZ,
  min_level SMALLINT,
  scan_interval_seconds INTEGER NOT NULL DEFAULT 300
    CHECK (scan_interval_seconds >= 30 AND scan_interval_seconds <= 86400),
  batch_size INTEGER NOT NULL DEFAULT 50
    CHECK (batch_size >= 1 AND batch_size <= 500),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

COMMENT ON TABLE early_warning_mail_settings IS '站点预警邮件业务开关（无 SMTP/From；通道在 config.json）';
COMMENT ON COLUMN early_warning_mail_settings.enabled_at IS '最近一次从关→开的时间；扫描仅处理 triggered_at >= enabled_at 的预警';
COMMENT ON COLUMN early_warning_mail_settings.min_level IS '最低通知级别（含）；NULL=全部';

INSERT INTO early_warning_mail_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS early_warning_mail_recipients (
  id BIGSERIAL PRIMARY KEY,
  site_code VARCHAR(50) NOT NULL,
  account_id UUID NOT NULL REFERENCES auth_accounts(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT early_warning_mail_recipients_uniq UNIQUE (site_code, account_id)
);

CREATE INDEX IF NOT EXISTS idx_ew_mail_recipients_site
  ON early_warning_mail_recipients (site_code);
CREATE INDEX IF NOT EXISTS idx_ew_mail_recipients_account
  ON early_warning_mail_recipients (account_id);

COMMENT ON TABLE early_warning_mail_recipients IS '站点预警邮件：站点 ↔ auth_accounts 多对多';

CREATE TABLE IF NOT EXISTS early_warning_mail_sent (
  id BIGSERIAL PRIMARY KEY,
  source_site_id VARCHAR(50) NOT NULL,
  source_record_id TEXT NOT NULL,
  status VARCHAR(32) NOT NULL,
  sent_at TIMESTAMPTZ,
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  next_retry_at TIMESTAMPTZ,
  recipients_snapshot JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT early_warning_mail_sent_uniq UNIQUE (source_site_id, source_record_id),
  CONSTRAINT early_warning_mail_sent_status_chk CHECK (
    status IN (
      'sent',
      'failed',
      'skipped_no_recipient',
      'skipped_baseline',
      'sending'
    )
  )
);

CREATE INDEX IF NOT EXISTS idx_ew_mail_sent_status
  ON early_warning_mail_sent (status);
CREATE INDEX IF NOT EXISTS idx_ew_mail_sent_retry
  ON early_warning_mail_sent (next_retry_at)
  WHERE status IN ('failed', 'skipped_no_recipient', 'sending');

COMMENT ON TABLE early_warning_mail_sent IS '预警邮件发送台账；键为站点+源预警id，全量删插镜像不影响';
COMMENT ON COLUMN early_warning_mail_sent.status IS 'sent|failed|skipped_no_recipient|skipped_baseline|sending';
