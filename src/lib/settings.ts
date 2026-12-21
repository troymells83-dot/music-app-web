import { createBands } from './frequency'
import type { AppSettings, Playlist } from '../types'

const SETTINGS_KEY = 'music-studio-settings-v1'
const PLAYLISTS_KEY = 'music-studio-playlists-v1'
const fallbackMemory = new Map<string, string>()

function readStored(key: string) {
  try {
    return window.localStorage.getItem(key) ?? fallbackMemory.get(key) ?? null
  } catch {
    return fallbackMemory.get(key) ?? null
  }
}

function writeStored(key: string, value: string) {
  fallbackMemory.set(key, value)
  try {
    window.localStorage.setItem(key, value)
  } catch {
    // Keep an in-memory copy if storage is disabled or full.
  }
}

export const defaultSettings: AppSettings = {
  bands: createBands(10),
  bandCount: 10,
  preset: 'Flat',
  bass: 18,
  bassFrequency: 90,
  limiter: true,
  unit: 'auto',
  volume: 0.8,
}

export function loadSettings(): AppSettings {
  try {
    const stored = readStored(SETTINGS_KEY)
    if (!stored) return defaultSettings
    const parsed = JSON.parse(stored) as Partial<AppSettings>
    return { ...defaultSettings, ...parsed, bands: Array.isArray(parsed.bands) ? parsed.bands : defaultSettings.bands }
  } catch {
    return defaultSettings
  }
}

export function saveSettings(settings: AppSettings) {
  try {
    writeStored(SETTINGS_KEY, JSON.stringify(settings))
  } catch {
    // Private browsing modes may reject storage writes; the app remains usable.
  }
}

export function loadPlaylists(): Playlist[] {
  try {
    const stored = readStored(PLAYLISTS_KEY)
    return stored ? JSON.parse(stored) as Playlist[] : []
  } catch {
    return []
  }
}

export function savePlaylists(playlists: Playlist[]) {
  try {
    writeStored(PLAYLISTS_KEY, JSON.stringify(playlists))
  } catch {
    // Playlist persistence is best-effort where localStorage is unavailable.
  }
}
