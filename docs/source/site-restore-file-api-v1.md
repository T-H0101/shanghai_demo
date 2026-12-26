# 总控 → 站点：按物理位置写入待回迁记录（仅落库待执行，不执行回迁）

> **不另开端口。** 走站点业务 Web（`sync_sites.db_host:db_port`），与 `unified-sso/consume`、`unified-sync/trigger`、`unified-task-control` 一致。  
> **本阶段范围：** 站点只登记待执行：`tbl_task`（`task_type=1` + `task_mode=2`）+ `tbl_restore_file`；**不**写 `tbl_task_items`，**不**触发物理回迁执行。总控文案只能写「待回迁记录已提交」。  
> **展示链路：** 业务系统不再向总控推送 `tbl_restore_file`。总控在单文件回迁登记成功后写入 `unified_restore_file_records`，含盘笼 RFID。任务表同步后，任务管理按站点编码 + 站点任务号关联该记录，展示这一条文件路径和目标位置。检索页回迁记录的文件页签也可查看这些记录。不展示逐文件回迁状态和 `restore_comment`；整体成败看同步过来的任务状态。  
> 站点 Nw 配置键：`unifiedDisc`（含 `sso` / `restore.path`）。  
> `restore_root_path`：**可选**由总控传入（检索页选「站点配置默认路径」或「网盘目录」）；缺省由 Nw 注入 `unifiedDisc.restore.path`。迁入文件先查找盘笼所在设备，找到后与未迁移一样由用户选择该设备的默认路径或网盘。

## 调用链

### 未迁入（归档站已知）

```text
总控检索页「发起回迁」
  → 选择回迁目标路径弹框
      · 默认：GET /api/sites/:id/restore-target → 站 /unified-restore-path（`:id` 通常为 site_code）
      · 网盘：同 GET 拉挂载根；下钻 POST …/restore-target → 站 /unified-local-dir
  → 校验 RFID + 盘位 + 盘面 + 路径 + hash（设备 IP/Port 可不传）
  → POST /api/search/restore（单站，可选 restoreRootPath）
  → POST 目标站 /unified-restore-file（body 可带 restore_root_path）
  → Central：按 RFID 查盘笼是否存在 → 认领 lib_ip/lib_port → 建任务 + INSERT tbl_restore_file
```

### 迁入区域（先查找盘笼所在设备）

```text
总控检索页「发起回迁」（relocated）
  → 显示查找进度，POST /api/search/restore-file/locate
  → 对该区域下全部可访问站点 POST /unified-restore-magazine-check
  → 未找到：按各设备返回原因提示，例如「设备名（编码）：本站未找到盘笼」。查找失败返回业务失败，不用 HTTP 404 表示接口不存在。站点设备若未能完成盘笼查询，提示「请更新站点设备」
  → 恰好一台找到：打开与未迁移相同的路径弹框，读取该设备默认路径和网盘
  → 用户确认后 POST /api/search/restore（targetSiteCode 为找到的设备，可选 restoreRootPath）
  → 只向该设备 POST /unified-restore-file
```

寻址键（**禁止**用归档站 `slot_id` 跨站寻址）：

| 总控/HTTP 字段 | 写入 `tbl_restore_file` | 说明 |
|---|---|---|
| `magazine_rfid` | `mag_rfid` | 盘笼 RFID（必填） |
| `slot_order` | `slot_order` | 片匣内盘位号（从 0 起） |
| `disc_side` | `disc_side` | 光盘 AB 面：0=A，1=B |
| `file_path` | `file_full_path` | 文件在介质上的全路径 |
| `file_hash` | `hash` | 文件校验码 |
| `size`（可选） | `size` | 文件字节数；缺省可 null |
| `device_ip` / `device_port`（可选，可忽略） | `lib_ip` / `lib_port` | **由站点按 RFID 认领在线设备后写入**，总控可不传 |
| `restore_root_path`（可选） | `restore_root_path` | 总控指定目标根路径；缺省用 Nw `unifiedDisc.restore.path` |
| — | `task_id` | 关联新建的物理回迁任务 |
| — | `restore_status=1` | 1=待处理（本接口只写待处理） |

## HTTP（Nw）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/unified-restore-file` | 待回迁记录写入（仅落库）；单文件继续走本接口 |
| POST | `/unified-restore-files` | 完整文件夹按 `task_id` 分批登记；见 [site-restore-files-api-v1.md](site-restore-files-api-v1.md) |
| POST | `/unified-restore-magazine-check` | 站点仍可保留；总控文件夹回迁不再调用 |
| POST | `/unified-restore-magazine-ensure` | 文件夹回迁推送前按 RFID 预置缺失的离线盘笼；新增时使用总控提交的光盘类型 |
| POST | `/unified-restore-task` | 创建回迁任务 `status=20`；见批量契约 |
| POST | `/unified-restore-path` | 返回本站默认 `unifiedDisc.restore.path` |
| POST | `/unified-local-dir` | 挂载根（`mount_getMountPath`）/ 下钻（`local_dir`，仅文件夹） |

鉴权头（与立即推送 / 任务控制同源密钥）：

- `x-unified-restore-file-secret`
- `x-unified-sync-secret`（兼容）

Body（snake_case；设备字段可选）：

```json
{
  "magazine_rfid": "E200001122334455",
  "slot_order": 3,
  "disc_side": 0,
  "file_path": "/归档/报告/报告.pdf",
  "file_hash": "...",
  "size": 1048576,
  "restore_root_path": "/mnt/nas/restore",
  "request_id": "uuid",
  "site_code": "SH01",
  "requested_by": "admin",
  "source": "central-control"
}
```

鉴权头另支持 `x-unified-local-dir-secret`（与 restore/sync 同源密钥，浏览目录用）。

成功响应示例：

```json
{
  "code": 0,
  "accepted": true,
  "message": "待回迁记录已写入",
  "taskId": 1001,
  "restoreFileId": 12345,
  "lib_ip": "10.186.1.21",
  "lib_port": "5000",
  "device_name": "一体机-1"
}
```

失败时返回非 0 `code` 或 HTTP 4xx/5xx，可带 `reasonCode`：

| reasonCode | HTTP | 含义 |
|---|---|---|
| `MAGAZINE_NOT_FOUND` | 404 | 本站无此盘笼 |
| `INVALID_PHYSICAL_LOCATION` | 400 | 缺必填字段 |

盘笼离线不再作为登记拒绝条件。RFID 已存在即可写入；离线盘笼由后续回迁服务暂停等待放入。库中没有该 RFID 时仍失败。

## 总控配置

| 环境变量 | 说明 |
|---|---|
| `SITE_SSO_SECRET` 或 `SITE_SYNC_TRIGGER_SECRET` | 与 Nw `unifiedDisc.secretKey` 一致 |
| `SITE_RESTORE_FILE_PATH` | 默认 `/unified-restore-file` |
| `SITE_RESTORE_FILE_BASE_URL` | 可选覆盖整站基址 |
| `SITE_RESTORE_FILE_BASE_URL_<SITE>` | 按站点覆盖 |

生产主路径：**`sync_sites.db_host` / `db_port`**。

## 站点侧实现要求（本阶段）

1. 验密钥后创建 `tbl_task`（`task_type=1`，`task_mode=2`），再 `INSERT tbl_restore_file`（含 `task_id`、`disc_side`）。
2. **不要**写 `tbl_task_items`。
3. **不要**在本接口内启动机械臂/光驱回迁；执行由站点后续消费表数据完成。
4. `restore_root_path`：优先用请求体；否则取本站 `unifiedDisc.restore.path`。
5. 已有库需 `ALTER TABLE tbl_restore_file ADD COLUMN disc_side INT DEFAULT 0;`（若缺列）。
6. **落库前按 RFID 认领设备（Central `createRestoreFile`）**：
   - **不再**要求总控传 `lib_ip`/`lib_port`，**不再**做 IP/端口一致性校验；
   - 按 `mag_rfid` 大写后正序 + hex 字节对倒序查 `tbl_magzines` ⋈ `tbl_disc_lib`；
   - 查无 → `MAGAZINE_NOT_FOUND`；
   - RFID 已存在（含 `mag_order` 为空的离线盘笼）→ 用库内 `IP`/`port` 写入 `tbl_restore_file`，并在响应中回传。离线不在登记阶段拒绝。
7. **不按文件拦截重复回迁**：站点不判断该文件是否已有其他待回迁记录。总控再次提交时，新建任务并写入待回迁记录。

## 总控验收口径

| 可宣称 | 不可宣称 |
|---|---|
| 物理位置校验完成（含 AB 面） | 回迁成功 / 已回迁 |
| 站点待回迁记录已提交（含区域扇出后命中站） | 站点已执行物理取盘 |
| 成功展示命中站/设备并跳转该站 | requirements 回迁能力 complete |
| 全失败列出各站原因 | |
| audit_log 有登记痕迹 | |
| 完整文件夹（含子目录）可批量登记待回迁 | 文件夹回迁已物理执行 |

完整文件夹批量契约见 [site-restore-files-api-v1.md](site-restore-files-api-v1.md)。单文件 `/unified-restore-file` 契约保持不变。
