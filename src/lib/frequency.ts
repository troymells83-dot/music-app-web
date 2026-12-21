import type { AppSettings, Band } from '../types'

export const BAND_COUNTS = [5, 10, 31] as const
export const EQ_PRESETS: Record<string, number[]> = {
  Flat: [],
  'Bass Boost': [6, 5, 3, 1, 0, 0, 0, 0, 0, 0],
  Rock: [4, 3, -1, -3, 1, 3, 5, 5, 4, 4],
  Electronic: [5, 4, 1, 0, -2, 2, 1, 3, 4, 5],
  Vocal: [-3, -2, 0, 2, 4, 4, 3, 1, 0, -1],
  Cinema: [4, 2, 0, -1, 2, 3, 1, -1, 2, 3],
  Custom: [],
}

export function frequencies(count: number, sampleRate = 48000): number[] {
  const max = Math.min(20000, sampleRate / 2)
  const min = 32
  return Array.from({ length: count }, (_, i) =>
    Math.round(min * Math.pow(max / min, i / Math.max(1, count - 1))),
  )
}

export function formatFrequency(value: number, unit: AppSettings['unit']): string {
  if (unit === 'hz' || (unit === 'auto' && value < 1000)) return `${Math.round(value)} Hz`
  return `${(value / 1000).toFixed(value >= 10000 ? 0 : 1)} kHz`
}

export function createBands(count: number): Band[] {
  return frequencies(count).map((frequency) => ({ frequency, gain: 0, q: 1, type: 'peaking' }))
}

export function presetBands(count: number, preset: string): Band[] {
  const base = createBands(count)
  const values = EQ_PRESETS[preset] ?? []
  if (!values.length) return base
  return base.map((band, i) => {
    const position = (i / Math.max(1, count - 1)) * (values.length - 1)
    const left = Math.floor(position)
    const fraction = position - left
    const gain = (values[left] ?? 0) * (1 - fraction) + (values[left + 1] ?? values[left] ?? 0) * fraction
    return { ...band, gain }
  })
}
