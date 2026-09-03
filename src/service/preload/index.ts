import { contextBridge, ipcRenderer } from 'electron'

const invoke = <T>(c: string, p?: unknown): Promise<{ ok: boolean; data?: T; error?: string }> =>
  ipcRenderer.invoke(c, p)

const svc = {
  unlock: (pin: string) => invoke<boolean>('svc:unlock', { pin }),
  lock: () => invoke<boolean>('svc:lock'),
  candidates: () => invoke<string[]>('svc:candidates'),
  browse: () => invoke<string | null>('svc:browse'),
  open: (path: string) => invoke<{ path: string; tables: { name: string; rows: number }[] }>('svc:open', { path }),
  tables: () => invoke<{ name: string; rows: number }[]>('svc:tables'),
  columns: (table: string) =>
    invoke<{ name: string; type: string; notnull: number; pk: number }[]>('svc:columns', { table }),
  rows: (p: unknown) => invoke<{ rows: Record<string, unknown>[]; total: number }>('svc:rows', p),
  update: (table: string, rowid: number, values: Record<string, unknown>) =>
    invoke<void>('svc:update', { table, rowid, values }),
  insert: (table: string, values: Record<string, unknown>) => invoke<number>('svc:insert', { table, values }),
  remove: (table: string, rowid: number) => invoke<void>('svc:delete', { table, rowid }),
  sql: (sql: string) =>
    invoke<{ columns: string[]; rows: Record<string, unknown>[]; changes: number; message: string }>('svc:sql', {
      sql
    }),
  backup: () => invoke<string>('svc:backup'),
  backups: () => invoke<{ name: string; size: number; at: string }[]>('svc:backups')
}

contextBridge.exposeInMainWorld('svc', svc)
export type Svc = typeof svc
