export type FilterType = 'peaking' | 'lowshelf' | 'highshelf' | 'lowpass' | 'highpass'
export type Band = { frequency: number; gain: number; q: number; type: FilterType }
export type Track = {
  id: string
  name: string
  artist: string
  src: string
  duration?: number
  kind: 'audio' | 'video'
  file?: File
  cover?: string
}
export type Playlist = { id: string; name: string; trackIds: string[] }
export type AppSettings = {
  bands: Band[]
  bandCount: 5 | 10 | 31
  preset: string
  bass: number
  bassFrequency: number
  limiter: boolean
  unit: 'auto' | 'hz' | 'khz'
  volume: number
}
