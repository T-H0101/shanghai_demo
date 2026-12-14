import type { OnlineStatus } from "./common"
import type { NasMountInfo } from "@/lib/devices/nas-mount-display"

export type RackStatus = "normal" | "warning" | "fault" | "maintenance"

export interface TransferRecord {
  id: string
  rackId: string
  fromSite: string
  toSite: string
  reason: string
  operator: string
  approver: string
  requestedAt: string
  completedAt?: string
  status: "pending" | "in_transit" | "completed" | "cancelled"
}

// 盘位状态
export type SlotStatus = "free" | "used" | "error" | "empty"

export interface RackSlot {
  id: string
  index: number
  /** 盘位展示标签：单面 "1"；双面 "1A"/"1B" */
  indexLabel?: string
  /** tbl_slots.disc_side：0=A，1=B */
  discSide?: number
  occupied: boolean
  status: SlotStatus
  /** 业务 disc_type：0 无盘 / 1 未刻 / 2 满盘 / 3 未满 / 4 坏盘 */
  discType?: number
  discTypeLabel?: string
  sourceSiteId?: string
  sourceTable?: string
  sourceId?: string
  cageId?: string
  cageName?: string
  cageIndex?: number
  slotId?: string
  discNo?: string
  label?: string
  mediaType?: "hdd" | "bd" | "offline"
  capacity?: string
  usedCapacity?: string
  remainingCapacity?: string
  volumeId?: string
}

export interface RackSlotGroup {
  cageId: string
  cageName: string
  cageIndex: number
  slots: RackSlot[]
}

export interface DeviceTray {
  id: string
  index: number
  slotCount: number
  usedCount: number
  label: string
}

export interface RelatedTask {
  id: string
  name: string
  type: string
  progress: number
  status: string
  startedAt: string
}

// ============================================================
// 存储浏览 / 数据恢复相关类型
// ============================================================

// 备份文件/文件夹节点
export interface BackupFile {
  id: string
  name: string
  type: "folder" | "file"
  size?: string       // 文件大小，文件夹不显示
  path: string        // 完整路径
  updatedAt?: string  // 更新时间
  children?: BackupFile[] // 文件夹包含的子项
  extension?: string   // 文件扩展名
}

// 待恢复数据项
export interface RestoreItem {
  id: string
  name: string
  type: "folder" | "file"
  size?: string
  sourcePath: string    // 源路径
  volumeId: string      // 所属存储卷 ID
  volumeName: string    // 所属存储卷名称
}

// 恢复模式
export type RestoreMode = "server" | "local"

// 恢复目标路径
export interface RestoreTarget {
  id: string
  name: string
  path: string
  type: RestoreMode
  remainingCapacity: string  // 剩余容量
  remainingBytes: number     // 字节数（用于计算）
}

// 恢复任务详情（扩展 TaskItem）
export interface RestoreTaskDetail {
  restoreMode: RestoreMode
  sourceVolumeId: string
  sourceVolumeName: string
  selectedFiles: RestoreItem[]
  sourcePaths: string[]
  targetPath: string
  fileCount: number
  totalSize: string
  totalSizeBytes: number
  recoveryLogs: RecoveryLogEntry[]
}

export interface RecoveryLogEntry {
  id: string
  timestamp: string
  level: "info" | "warn" | "error"
  message: string
}

// 设备模式
export type DeviceMode = "off" | "standard" | "high_speed"

export const DEVICE_MODE_LABELS: Record<DeviceMode, string> = {
  off: "关",
  standard: "开-标准模式",
  high_speed: "开-高速模式（深度休眠不下电）",
}

export interface StorageVolume {
  id: string
  name: string
  type: "optical" | "magnetic" | "tape" | "composite"
  totalCapacity: string
  remainingCapacity: string
  info: string
  discCount?: number
  usedCount?: number
  newCount?: number
}

export interface Rack {
  id: string
  rackId: string
  rackName: string
  siteName: string
  siteCode: string
  datacenter: string
  cages: string[]
  totalSlots: number
  usedSlots: number
  usagePercent?: number
  status: RackStatus
  lastSyncAt: string
  floor?: string
  room?: string
  slots: RackSlot[]
  transferHistory?: TransferRecord[]

  // 设备管理
  ip?: string
  serialNo?: string             // 光盘库/设备序列号 (tbl_disc_lib.sn)
  deviceType?: string           // 智能硬盘库 / 光盘库 / CIFS网盘
  deviceStatus?: "online" | "offline" | "warning" | "error"
  onlineStatus?: OnlineStatus
  totalCapacity?: string
  usedCapacity?: string
  remainingCapacity?: string
  currentTaskCount?: number
  trays?: DeviceTray[]
  mode?: DeviceMode
  // 存储卷列表
  volumes?: StorageVolume[]
  // 关联任务
  recentTasks?: RelatedTask[]
  // 设备日志
  deviceLogs?: DeviceLog[]
  /** 网盘挂载信息（只读；密码已脱敏） */
  mountInfo?: NasMountInfo
}

// 设备操作日志
export interface DeviceLog {
  id: string
  timestamp: string
  level: "info" | "warn" | "error"
  message: string
}

export interface RackStats {
  total: number
  normal: number
  warning: number
  fault: number
  maintenance: number
  online: number
  offline: number
  totalCapacity: string
  remainingCapacity: string
  usedSlots: number
  totalSlotsAll: number
  avgUsage: number
}
