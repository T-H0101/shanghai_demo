/**
 * 文件夹回迁界面模拟数据。只给总控弹框看布局和进度，不请求设备、不写回迁记录。
 */

export const FOLDER_RESTORE_DEMO_QUERY_MS = 20_000
export const FOLDER_RESTORE_DEMO_SEND_MS = 20_000

export type FolderRestoreDemoMagazine = {
  magazineRfid: string
  count: number
  discType?: number | null
  discTypeName?: string | null
  discSide?: number | null
  discTypeResolved?: boolean
  discTypeConflict?: boolean
}

export type FolderRestoreDemoDiscTypeOption = {
  discType: number
  name: string
  discSide: number | null
  discCap: number | null
}

export type FolderRestoreDemoTargetMount = {
  libId: number
  deviceName: string
  deviceIp: string
  devicePort: string
  deviceType: string
}

export type FolderRestoreDemoTargetSite = {
  siteCode: string
  siteName: string
  siteHost: string
  sitePort: number
  mounts: FolderRestoreDemoTargetMount[]
}

export type FolderRestoreDemoFile = {
  fileName: string
  displayName: string
  folderPath: string
  magazineRfid: string
}

export type FolderRestoreDemoEntry = {
  docType: "file" | "folder"
  folderId: number | null
  displayName: string
  fileName: string
  folderPath: string
}

export type FolderRestoreDemoDirectory = {
  items: FolderRestoreDemoEntry[]
  currentFolderId: number
  currentFolderPath: string
  parentFolderId: number | null
  page: number
  hasMore: boolean
}

const DEMO_PAGE_SIZE = 5

const DEMO_FOLDERS: Array<{ folderId: number; name: string; path: string; parentId: number | null }> = [
  { folderId: 1, name: "模拟目录", path: "/模拟目录", parentId: null },
  { folderId: 2, name: "子目录1", path: "/模拟目录/子目录1", parentId: 1 },
  { folderId: 3, name: "子目录2", path: "/模拟目录/子目录2", parentId: 1 },
  { folderId: 4, name: "子目录3", path: "/模拟目录/子目录3", parentId: 1 },
  { folderId: 5, name: "更深", path: "/模拟目录/子目录3/更深", parentId: 4 },
  { folderId: 6, name: "子目录4", path: "/模拟目录/子目录4", parentId: 1 },
]

const MAGAZINES: FolderRestoreDemoMagazine[] = [
  {
    magazineRfid: "emx96",
    count: 4,
    discType: 6,
    discTypeName: "BD 100GB",
    discSide: 1,
    discTypeResolved: true,
    discTypeConflict: false,
  },
  {
    magazineRfid: "emx97",
    count: 3,
    discType: null,
    discTypeName: null,
    discSide: null,
    discTypeResolved: false,
    discTypeConflict: true,
  },
  {
    magazineRfid: "emx98",
    count: 5,
    discType: 6,
    discTypeName: "BD 100GB",
    discSide: 1,
    discTypeResolved: true,
    discTypeConflict: false,
  },
  {
    magazineRfid: "emx99",
    count: 2,
    discType: null,
    discTypeName: null,
    discSide: null,
    discTypeResolved: false,
    discTypeConflict: false,
  },
]

const DISC_TYPE_OPTIONS: FolderRestoreDemoDiscTypeOption[] = [
  { discType: 1, name: "CD 700MB", discSide: 1, discCap: 734003200 },
  { discType: 2, name: "DVD 4.7GB", discSide: 1, discCap: 4700000000 },
  { discType: 6, name: "BD 100GB", discSide: 1, discCap: 100000000000 },
  { discType: 8, name: "BD 200GB Double Side", discSide: 2, discCap: 100000000000 },
]

const TARGET_SITES: FolderRestoreDemoTargetSite[] = [
  {
    siteCode: "DEMO-A",
    siteName: "上海业务系统A",
    siteHost: "10.10.1.11",
    sitePort: 3000,
    mounts: [
      {
        libId: 1,
        deviceName: "模拟光盘库A",
        deviceIp: "10.10.1.21",
        devicePort: "2002",
        deviceType: "gen3_library",
      },
    ],
  },
  {
    siteCode: "DEMO-B",
    siteName: "上海业务系统B",
    siteHost: "10.10.1.12",
    sitePort: 3000,
    mounts: [
      {
        libId: 2,
        deviceName: "模拟光盘库B",
        deviceIp: "10.10.1.22",
        devicePort: "2002",
        deviceType: "gen3_library",
      },
    ],
  },
]

const FILES: FolderRestoreDemoFile[] = [
  { fileName: "a01.dat", displayName: "a01.dat", folderPath: "/模拟目录", magazineRfid: "emx96" },
  { fileName: "a02.dat", displayName: "a02.dat", folderPath: "/模拟目录", magazineRfid: "emx96" },
  { fileName: "a03.dat", displayName: "a03.dat", folderPath: "/模拟目录/子目录1", magazineRfid: "emx96" },
  { fileName: "a04.dat", displayName: "a04.dat", folderPath: "/模拟目录/子目录1", magazineRfid: "emx96" },
  { fileName: "b01.dat", displayName: "b01.dat", folderPath: "/模拟目录/子目录2", magazineRfid: "emx97" },
  { fileName: "b02.dat", displayName: "b02.dat", folderPath: "/模拟目录/子目录2", magazineRfid: "emx97" },
  { fileName: "b03.dat", displayName: "b03.dat", folderPath: "/模拟目录/子目录2", magazineRfid: "emx97" },
  { fileName: "c01.dat", displayName: "c01.dat", folderPath: "/模拟目录/子目录3", magazineRfid: "emx98" },
  { fileName: "c02.dat", displayName: "c02.dat", folderPath: "/模拟目录/子目录3", magazineRfid: "emx98" },
  { fileName: "c03.dat", displayName: "c03.dat", folderPath: "/模拟目录/子目录3", magazineRfid: "emx98" },
  { fileName: "c04.dat", displayName: "c04.dat", folderPath: "/模拟目录/子目录3/更深", magazineRfid: "emx98" },
  { fileName: "c05.dat", displayName: "c05.dat", folderPath: "/模拟目录/子目录3/更深", magazineRfid: "emx98" },
  { fileName: "d01.dat", displayName: "d01.dat", folderPath: "/模拟目录/子目录4", magazineRfid: "emx99" },
  { fileName: "d02.dat", displayName: "d02.dat", folderPath: "/模拟目录/子目录4", magazineRfid: "emx99" },
]

export function isFolderRestoreDemoEnabled(): boolean {
  if (typeof window === "undefined") return false
  return new URLSearchParams(window.location.search).get("folderRestoreDemo") === "1"
}

export function folderRestoreDemoMagazines(): FolderRestoreDemoMagazine[] {
  return MAGAZINES.map((m) => ({ ...m }))
}

export function folderRestoreDemoDiscTypeOptions(): FolderRestoreDemoDiscTypeOption[] {
  return DISC_TYPE_OPTIONS.map((item) => ({ ...item }))
}

export function folderRestoreDemoTargetSites(): FolderRestoreDemoTargetSite[] {
  return TARGET_SITES.map((s) => ({ ...s }))
}

export function folderRestoreDemoFiles(): FolderRestoreDemoFile[] {
  return FILES.map((f) => ({ ...f }))
}

export function folderRestoreDemoRootFolderId(): number {
  return 1
}

export function folderRestoreDemoDirectory(
  browseFolderId: number,
  page: number,
): FolderRestoreDemoDirectory {
  const current =
    DEMO_FOLDERS.find((f) => f.folderId === browseFolderId) ?? DEMO_FOLDERS[0]
  const folders: FolderRestoreDemoEntry[] = DEMO_FOLDERS.filter(
    (f) => f.parentId === current.folderId,
  ).map((f) => ({
    docType: "folder",
    folderId: f.folderId,
    displayName: f.name,
    fileName: f.name,
    folderPath: f.path,
  }))
  const files: FolderRestoreDemoEntry[] = FILES.filter((f) => f.folderPath === current.path).map(
    (f) => ({
      docType: "file",
      folderId: current.folderId,
      displayName: f.displayName,
      fileName: f.fileName,
      folderPath: f.folderPath,
    }),
  )
  const all = [...folders, ...files]
  const safePage = Math.max(1, page)
  const start = (safePage - 1) * DEMO_PAGE_SIZE
  return {
    items: all.slice(start, start + DEMO_PAGE_SIZE),
    currentFolderId: current.folderId,
    currentFolderPath: current.path,
    parentFolderId: current.parentId,
    page: safePage,
    hasMore: start + DEMO_PAGE_SIZE < all.length,
  }
}

export function folderRestoreDemoFileTotal(): number {
  return FILES.length
}

export function folderRestoreDemoSitePaths(): Record<
  string,
  { defaultPath: string; mounts: Array<{ id: string; name: string; path: string }> }
> {
  return {
    "DEMO-A": {
      defaultPath: "/data/restore-a",
      mounts: [{ id: "nas-a", name: "网盘-A", path: "/nas/a" }],
    },
    "DEMO-B": {
      defaultPath: "/data/restore-b",
      mounts: [{ id: "nas-b", name: "网盘-B", path: "/nas/b" }],
    },
  }
}
