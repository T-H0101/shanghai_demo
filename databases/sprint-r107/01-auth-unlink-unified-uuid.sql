-- Sprint R.107: auth_accounts 不再外键挂 unified_users.id（全量同步 UUID 会变）
-- 改为可选业务键：linked_site_code + linked_source_user_id（站点 tbl_user 主键）

ALTER TABLE auth_accounts
  DROP CONSTRAINT IF EXISTS auth_accounts_linked_unified_user_id_fkey;

ALTER TABLE auth_accounts
  DROP COLUMN IF EXISTS linked_unified_user_id;

ALTER TABLE auth_accounts
  ADD COLUMN IF NOT EXISTS linked_site_code VARCHAR(50);

ALTER TABLE auth_accounts
  ADD COLUMN IF NOT EXISTS linked_source_user_id VARCHAR(100);

CREATE INDEX IF NOT EXISTS idx_auth_accounts_linked_site_user
  ON auth_accounts (linked_site_code, linked_source_user_id)
  WHERE linked_site_code IS NOT NULL
    AND linked_source_user_id IS NOT NULL
    AND linked_source_user_id <> '';
