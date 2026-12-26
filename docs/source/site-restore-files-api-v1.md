# 总控 → 站点：完整文件夹回迁待回迁登记（仅落库待执行，不执行回迁）

> **不另开端口。** 走站点业务 Web（`sync_sites.db_host:db_port`），与 `unified-restore-file` 同源。  
> **本阶段范围：** 统计完整目录树并汇总盘笼后，由用户选择一个站点设备，再创建 `tbl_task`（`task_type=1` + `task_mode=2`，`status=20`），随后按 `task_id` 分批 `INSERT tbl_restore_file`；`last=true` 后任务改为 `status=1`。**不**写 `tbl_task_items`，**不**触发物理回迁执行。总控文案只能写「回迁记录已提交 / 推送中 / 推送失败 / 清单发送完成」。  
> 单文件回迁继续走 `POST /unified-restore-file`，本接口不替代单文件契约。  
> `restore_root_path`：按用户所选站点设备选择；**禁止**把 A 站路径传给 B 站。  
> 站点后续只认 `task_id`，不依赖站点保存批次号。`task_name` 仅展示为 `回迁:{批次号}`。  
> 总控不查询盘笼是否在线。用户选择站点设备和挂载盘后，推送前按 RFID 调用站点预置接口：已存在则不处理，不存在则写入离线盘笼和盘位。

## 调用链

```text
检索页文件夹「发起回迁」
  → POST /api/search/folder-restore/prepare（统计完整目录树 + 汇总盘笼）
  → GET /api/search/folder-restore/jobs/:id（统计 / 盘笼汇总 / 推送进度）
  → GET /api/search/folder-files（当前目录的子文件夹与本层文件，按页查询，默认收起）
  → 用户选择站点设备、该设备下的挂载盘，并选择回迁路径
  → 中心库按 RFID 查光盘类型；只有一种类型时直接使用，未查到或同一 RFID 有多种类型时由用户选择
  → POST /api/search/restore-folder（确认后后台推送，立即返回批次号）
  → 所选站点 POST /unified-restore-magazine-ensure（按 RFID 检测；缺失则按提交的光盘类型预置离线盘笼）
  → 所选站点 POST /unified-restore-task 创建任务，返回 task_id
  → 所选站点 POST /unified-restore-files（必须带 task_id，分批写入）
  → last=true：站点任务从 status=20 改为 1，只表示清单收齐
  → GET /api/search/restore-folder/jobs 查看文件夹回迁记录（未确认发起的批次不记入；按页返回，记录展示站点、设备含 IP 端口、挂载盘、盘笼、文件数量、任务号）
  → GET /api/search/restore-file/records 查看单文件回迁记录（按页返回，记录展示文件、站点、设备含 IP 端口、挂载盘、盘笼、任务号）
```

完整目录树查询键：

- `doc_type = file`
- `source_site_id` = 文件夹归档站
- `volume_id` = 文件夹 `volume_id`
- `folder_path` 等于该文件夹路径，或前缀为 `该路径/`
- 路径为空时回退：用目录文档 `parent` 收集子孙 `folder_id`

统计使用 ES `count` + `magazine_rfid` 聚合，不把全部文件读进内存。文件列表按当前目录查询子文件夹与本层文件，翻页或进入下级时再查 ES，不把整棵树缓存到前端。

## HTTP（Nw）

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/unified-restore-magazine-ensure` | 按 RFID 检测盘笼；不存在则新增离线盘笼和盘位 |
| POST | `/unified-restore-task` | 只建 `tbl_task`，`status=20`，返回 `task_id` |
| POST | `/unified-restore-files` | 按 `task_id` 分批写文件；必须带 `task_id` |

鉴权头（与单文件回迁 / 立即推送同源密钥）：

- `x-unified-restore-file-secret`
- `x-unified-sync-secret`（兼容）

以上路径加入站点免登录白名单。

站点仍可保留 `POST /unified-restore-magazine-check`。总控文件夹回迁不再调用该接口。

### 盘笼预置

```json
{
  "site_code": "SH01",
  "lib_id": 1,
  "device_ip": "10.0.0.8",
  "device_port": "2002",
  "magazines": [
    {
      "rfid": "E200001122334455",
      "disc_type": 6,
      "slots": [{ "slot_order": 3, "disc_side": 0 }]
    }
  ]
}
```

- 只按 RFID 查询 `tbl_magzines`，不看 `mag_order`
- 已存在：不修改
- 不存在：使用该盘笼提交的 `disc_type` 写入 `tbl_magzines`（`mag_order` 为空，离线），并按该库 `slots_per_mag` 写入 `tbl_slots`。不读取挂载盘当前 `tbl_disc_lib.disc_type`。盘位 SQL 在站点 `dao_lib`。该类型在 `tbl_disc_type.disc_side = 2` 时每个盘位写 A/B 两面，`tbl_slots` 条数为盘位数的两倍；缺少或查不到光盘类型则不写入
- 预置是为了让回迁服务能继续。离线盘笼由回迁服务暂停并等待放入，放入后业务系统再改为在线。库中没有盘笼信息时，回迁登记失败

### 总控确认参数

```json
{
  "jobId": "23",
  "siteCode": "SH01",
  "libId": 1,
  "restoreRootPath": "/data/restore",
  "magazineDiscTypes": [
    { "magazineRfid": "E200001122334455", "discType": 6 }
  ]
}
```

- `siteCode`：用户手动选择的站点设备
- `libId`：该站点设备下用户选择的挂载盘
- `restoreRootPath`：该设备回迁路径；缺省由站点使用本站 `unifiedDisc.restore.path`
- `magazineDiscTypes`：每个盘笼的光盘类型。中心库同一 RFID 只有一种类型时直接采用；未查到或同一 RFID 有多种类型时必须由用户选择
- 确认后，本批可回迁文件全部打上该 `siteCode`，只向这一站批量推送
- 推送前先调用该站 `/unified-restore-magazine-ensure`，并把各盘笼的光盘类型一并提交

### 创建任务

```json
{
  "batch_id": "RJ-20261224103800-abcd1234",
  "restore_root_path": "/data/restore",
  "site_code": "SH01",
  "requested_by": "admin",
  "source": "central-control"
}
```

站点创建 `tbl_task`：`task_type=1`，`task_mode=2`，`status=20`，`task_name=回迁:{批次号}`。不改 `cmt` 等其他字段。不用 `status=2`，不用 `uuid`。

### 分批写文件

```json
{
  "seq": 1,
  "last": false,
  "task_id": 1001,
  "restore_root_path": "/data/restore",
  "site_code": "SH01",
  "requested_by": "admin",
  "source": "central-control",
  "files": [
    {
      "magazine_rfid": "E200001122334455",
      "slot_order": 3,
      "disc_side": 0,
      "file_path": "/归档/报告/报告.pdf",
      "file_hash": "...",
      "size": 1048576
    }
  ]
}
```

同站分批默认 200 条，上一批返回后再间隔 N 秒。默认间隔 1 秒，见总控 `config.json` → `restore.folderBatchSize` / `restore.folderBatchIntervalSeconds`。

Nw 在 body 无路径时注入本站 `unifiedDisc.restore.path`。RFID 仍写入清单。站点按 RFID 查找盘笼；盘笼存在即可写入，离线不拒绝。查无盘笼则 `MAGAZINE_NOT_FOUND`。

## 批次语义

1. 总控先为所选站点调用 `/unified-restore-magazine-ensure`，再调用 `/unified-restore-task`，把 `task_id` 写入回迁清单。
2. 后续批必须带 `task_id`，校验通过的文件写入 `tbl_restore_file`。
3. 同一 `task_id` 下相同物理键已存在时视为已接收，便于中断续传。
4. `last=true`：若任务仍为 `status=20` 且已写入待回迁文件，改为 `status=1`（待处理）。只表示清单收齐。若一个文件都没写入，改为 `status=11`，不启动空任务。
5. 站点只判断当前 `task_id` 是否为接收状态 `status=20`。不按文件判断是否已有其他回迁任务；不同任务再次提交同一文件时照常写入。同一 `task_id` 下已存在的文件仍视为已接收，便于续传。
6. 现有“第一批顺便建任务、靠 `batch_id` 找任务”的逻辑停用。
7. 不写 `tbl_task_items`，不启动机械臂。
8. 总控收到站点逐文件拒绝后立即停止后续批次，并把站点原文原因写入回迁记录；已写入数为 0 时再发空的 `last=true` 收尾。

成功响应示例：

```json
{
  "code": 0,
  "accepted": true,
  "message": "批次已接收",
  "seq": 1,
  "last": false,
  "taskId": 1001,
  "acceptedCount": 2,
  "failedCount": 1,
  "results": [
    {
      "magazine_rfid": "E200001122334455",
      "file_path": "/归档/报告/报告.pdf",
      "file_hash": "...",
      "accepted": true,
      "reasonCode": null,
      "message": "待回迁记录已写入",
      "restoreFileId": 12345,
      "taskId": 1001
    }
  ]
}
```

## 总控清单

- `unified_restore_jobs`：一批一行，只记汇总
- `unified_restore_job_sites`：一批一行，记录用户所选站点设备、挂载盘 `lib_id` 和设备地址
- 弹框查询阶段按批次创建普通明细表 `restore_file_<批次号>`，写入本批文件夹和文件；不是 PostgreSQL 临时表
- 确认发起后不再重扫 ES，只从明细表推送 `push_status=pending` 的文件；站点接收或同任务已存在后标记 `pushed`
- 查询阶段点取消：删除明细表和这条待确认记录
- 进度按明细表已推送文件数统计，同一文件只计一次，不超过计划数
- 清单成功只表示该站已收到结束标识。弹框在清单发送完成后提示查看站点设备任务列表，并按成功站点提供「去站点设备查看」按钮
- 总控重启后扫描推送中清单，从明细表未推送文件继续；已推送文件不再重发
- 批次成功或失败进入终态后删除该批次明细表
- 关闭弹框不取消后台推送

业务系统不再向总控推送 `tbl_restore_file`。任务表同步后，任务管理按站点编码 + 站点任务号关联 `unified_restore_jobs` / `unified_restore_job_sites`，展示当时选择的文件夹和目标位置。批次明细表仍在终态删除，不作为长期展示数据。

## 总控验收口径

| 可宣称 | 不可宣称 |
|---|---|
| 完整文件夹（含子目录）已统计，盘笼已汇总 | 回迁成功 / 已回迁 |
| 用户已选择站点设备和挂载盘并提交回迁记录 | 站点已执行物理取盘 |
| 回迁记录已提交 / 推送中 / 推送失败 / 清单发送完成 | requirements 回迁能力 complete |
| last=true 表示站点清单收齐 | 站点任务已实际取盘完成 |
