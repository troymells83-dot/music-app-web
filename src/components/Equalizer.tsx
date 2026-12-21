import { useState } from 'react'
import { BAND_COUNTS, EQ_PRESETS, createBands, formatFrequency, presetBands } from '../lib/frequency'
import type { AppSettings, Band, FilterType } from '../types'

type Props = { settings: AppSettings; onChange: (value: AppSettings) => void }

export function Equalizer({ settings, onChange }: Props) {
  const [editing, setEditing] = useState<number | null>(null)
  const bands = settings.bands
  const update = (patch: Partial<AppSettings>) => onChange({ ...settings, ...patch })
  const updateBand = (index: number, patch: Partial<Band>) => {
    const next = [...bands]
    next[index] = { ...next[index], ...patch }
    update({ bands: next, preset: 'Custom' })
  }
  const points = bands.map((band, index) => {
    const x = bands.length < 2 ? 0 : (index / (bands.length - 1)) * 100
    const y = 50 - (band.gain / 12) * 44
    return `${x},${y}`
  }).join(' ')
  const frequenciesText = ['32', '64', '125', '250', '500', '1k', '2k', '4k', '8k', '16k']

  return (
    <section className="panel overflow-hidden p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><p className="eyebrow">ЗВУКОВАЯ СЦЕНА</p><h2 className="section-title mt-1">Эквалайзер</h2></div>
        <div className="flex gap-2">
          <button className="quiet-button" onClick={() => update({ bands: createBands(settings.bandCount), preset: 'Flat' })}>Сбросить</button>
          <button className={`quiet-button ${settings.preset === 'Bypass' ? 'text-lime' : ''}`} onClick={() => update({ preset: settings.preset === 'Bypass' ? 'Custom' : 'Bypass' })}>
            {settings.preset === 'Bypass' ? 'A/B: обработка' : 'A/B: bypass'}
          </button>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {Object.keys(EQ_PRESETS).map((preset) => (
            <button key={preset} onClick={() => update({ preset, bands: presetBands(settings.bandCount, preset) })}
              className={`rounded-full border px-3 py-1.5 text-xs transition ${settings.preset === preset ? 'border-lime bg-lime text-canvas' : 'border-line text-muted hover:border-white/30 hover:text-white'}`}>{preset}</button>
          ))}
        </div>
        <div className="flex items-center gap-1 rounded-full border border-line p-1">
          {BAND_COUNTS.map((count) => <button key={count} className={`rounded-full px-3 py-1 text-xs ${settings.bandCount === count ? 'bg-[#292c32] text-white' : 'text-muted'}`} onClick={() => update({ bandCount: count, bands: createBands(count), preset: 'Flat' })}>{count}</button>)}
        </div>
      </div>

      <div className="relative mt-6 h-24 overflow-hidden rounded-xl border border-line bg-[#101115]">
        {[20, 50, 80].map((v) => <div key={v} className="absolute inset-x-0 border-t border-dashed border-white/[0.07]" style={{ top: `${v}%` }} />)}
        <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox="0 0 100 100" preserveAspectRatio="none" aria-label="АЧХ эквалайзера">
          <defs><linearGradient id="eqGradient" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="#c5f467" stopOpacity=".23" /><stop offset="1" stopColor="#c5f467" stopOpacity="0" /></linearGradient></defs>
          <polygon points={`0,50 ${points} 100,50`} fill="url(#eqGradient)" />
          <polyline points={points} fill="none" stroke="#c5f467" strokeWidth="1.4" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>

      <div className="mt-3 flex min-h-44 items-end justify-around gap-1">
        {bands.map((band, index) => (
          <div className="flex h-44 min-w-0 flex-1 flex-col items-center justify-end gap-2" key={`${settings.bandCount}-${index}`}>
            <span className="text-[10px] tabular-nums text-lime">{band.gain > 0 ? '+' : ''}{band.gain.toFixed(0)}</span>
            <div className="relative flex h-28 w-full justify-center">
              <div className="absolute top-1/2 h-px w-full bg-white/10" />
              <input aria-label={`${Math.round(band.frequency)} Hz, усиление`} className="eq-range absolute top-1/2 h-24 w-1 -translate-y-1/2 cursor-pointer appearance-none bg-[#383b41] [writing-mode:vertical-lr] [direction:rtl]"
                type="range" min="-12" max="12" step=".5" value={band.gain}
                onChange={(event) => updateBand(index, { gain: Number(event.target.value) })}
                onDoubleClick={() => updateBand(index, { gain: 0 })} />
            </div>
            <button className="truncate text-[9px] text-muted hover:text-white" onClick={() => setEditing(index)} title="Настроить полосу">
              {formatFrequency(band.frequency, settings.unit).replace(' Hz', '').replace(' kHz', 'k')}
            </button>
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted"><span>{frequenciesText[0]} Hz</span><span>{frequenciesText[4]} Hz</span><span>20 kHz</span></div>
      <p className="mt-3 text-xs text-muted">Двойное нажатие на ползунок — сброс полосы в 0 dB. Нажмите на частоту для точной настройки.</p>

      {editing !== null && bands[editing] && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setEditing(null) }}>
          <div className="modal-card w-full max-w-sm">
            <div className="flex items-start justify-between"><div><p className="eyebrow">ТОЧНАЯ НАСТРОЙКА</p><h3 className="mt-1 text-xl font-semibold">Полоса {editing + 1}</h3></div><button className="icon-button" onClick={() => setEditing(null)} aria-label="Закрыть">×</button></div>
            <label className="field-label mt-6">Центральная частота · {formatFrequency(bands[editing].frequency, settings.unit)}
              <input className="mt-2 w-full" type="range" min="20" max="20000" step="1" value={bands[editing].frequency} onChange={(e) => updateBand(editing, { frequency: Number(e.target.value) })} />
            </label>
            <label className="field-label mt-5">Q-фактор · {bands[editing].q.toFixed(1)}
              <input className="mt-2 w-full" type="range" min=".1" max="10" step=".1" value={bands[editing].q} onChange={(e) => updateBand(editing, { q: Number(e.target.value) })} />
            </label>
            <label className="field-label mt-5">Тип фильтра
              <select className="field-input mt-2" value={bands[editing].type} onChange={(e) => updateBand(editing, { type: e.target.value as FilterType })}>
                <option value="peaking">Пиковый (peaking)</option><option value="lowshelf">Низкая полка</option><option value="highshelf">Высокая полка</option><option value="lowpass">Low-pass</option><option value="highpass">High-pass</option>
              </select>
            </label>
            <button className="primary-button mt-6 w-full" onClick={() => setEditing(null)}>Готово</button>
          </div>
        </div>
      )}
    </section>
  )
}
