// Offline Media Storage using IndexedDB for Switch
export interface VaultMediaItem {
  id: string
  name: string
  type: 'song' | 'video'
  mimeType: string
  blob: Blob
  size: number
  addedAt: number
  title?: string
  artist?: string
}

const DB_NAME = 'SwitchMediaVault'
const STORE_NAME = 'media'
const DB_VERSION = 1

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported'))
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' })
        store.createIndex('type', 'type', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

export async function saveMediaToVault(item: VaultMediaItem): Promise<void> {
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      const req = store.put(item)
      req.onsuccess = () => resolve()
      req.onerror = () => reject(req.error)
    })
  } catch (err) {
    console.warn('Failed to save to media vault:', err)
  }
}

export async function getAllVaultMedia(type?: 'song' | 'video'): Promise<VaultMediaItem[]> {
  try {
    const db = await openDB()
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const store = tx.objectStore(STORE_NAME)
      const req = store.getAll()
      req.onsuccess = () => {
        let results = (req.result || []) as VaultMediaItem[]
        if (type) {
          results = results.filter((item) => item.type === type)
        }
        resolve(results)
      }
      req.onerror = () => reject(req.error)
    })
  } catch (err) {
    console.warn('Failed to get from media vault:', err)
    return []
  }
}
