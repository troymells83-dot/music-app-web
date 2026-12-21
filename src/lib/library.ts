import type { Track } from '../types'

const DB_NAME = 'music-studio-library'
const TRACKS_STORE = 'tracks'
const STATE_STORE = 'state'
const CURRENT_TRACK_KEY = 'current-track'

type LibraryState = { key: string; currentId: string | null }
type StoredTrack = Omit<Track, 'cover'>
let saveQueue: Promise<void> = Promise.resolve()

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(TRACKS_STORE)) db.createObjectStore(TRACKS_STORE, { keyPath: 'id' })
      if (!db.objectStoreNames.contains(STATE_STORE)) db.createObjectStore(STATE_STORE, { keyPath: 'key' })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Не удалось открыть хранилище музыки'))
  })
}

export async function loadLibrary(): Promise<{ tracks: Track[]; currentId: string | null }> {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction([TRACKS_STORE, STATE_STORE], 'readonly')
    const tracksRequest = transaction.objectStore(TRACKS_STORE).getAll()
    const stateRequest = transaction.objectStore(STATE_STORE).get(CURRENT_TRACK_KEY)
    let tracks: StoredTrack[] = []
    let state: LibraryState | undefined

    tracksRequest.onsuccess = () => { tracks = tracksRequest.result as StoredTrack[] }
    stateRequest.onsuccess = () => { state = stateRequest.result as LibraryState | undefined }
    transaction.oncomplete = () => {
      db.close()
      resolve({
        tracks: tracks.map((track) => ({
          ...track,
          src: track.file ? URL.createObjectURL(track.file) : track.src,
        })),
        currentId: state?.currentId ?? null,
      })
    }
    transaction.onerror = () => {
      db.close()
      reject(transaction.error ?? new Error('Не удалось восстановить очередь'))
    }
    transaction.onabort = () => {
      db.close()
      reject(transaction.error ?? new Error('Восстановление очереди прервано'))
    }
  })
}

export function saveLibrary(tracks: Track[], currentId: string | null): Promise<void> {
  const storedTracks = tracks.map(({ cover: _cover, ...track }) => track)
  const save = saveQueue.then(async () => {
    await writeLibrary(storedTracks, currentId)
  })
  saveQueue = save.catch(() => undefined)
  return save
}

async function writeLibrary(tracks: StoredTrack[], currentId: string | null): Promise<void> {
  const db = await openDb()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction([TRACKS_STORE, STATE_STORE], 'readwrite')
    const tracksStore = transaction.objectStore(TRACKS_STORE)
    tracksStore.clear()
    tracks.forEach((track) => tracksStore.put(track))
    transaction.objectStore(STATE_STORE).put({ key: CURRENT_TRACK_KEY, currentId } satisfies LibraryState)
    transaction.oncomplete = () => { db.close(); resolve() }
    transaction.onerror = () => {
      db.close()
      reject(transaction.error ?? new Error('Не удалось сохранить очередь'))
    }
    transaction.onabort = () => {
      db.close()
      reject(transaction.error ?? new Error('Сохранение очереди прервано'))
    }
  })
}
