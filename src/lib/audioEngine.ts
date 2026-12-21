import type { AppSettings, Band } from '../types'

export class AudioEngine {
  context?: AudioContext
  analyzer?: AnalyserNode
  private filters: BiquadFilterNode[] = []
  private bass?: BiquadFilterNode
  private compressor?: DynamicsCompressorNode
  private output?: GainNode
  private source?: MediaElementAudioSourceNode
  private connectedElement?: HTMLMediaElement
  private fallback = false

  attach(element: HTMLMediaElement, settings: AppSettings): boolean {
    if (this.connectedElement === element) return !this.fallback
    this.disconnect()
    try {
      const AudioContextConstructor = window.AudioContext
      if (!AudioContextConstructor) return false
      const context = new AudioContextConstructor()
      const source = context.createMediaElementSource(element)
      const analyzer = context.createAnalyser()
      analyzer.fftSize = 2048
      analyzer.smoothingTimeConstant = 0.82
      const bass = context.createBiquadFilter()
      bass.type = 'lowshelf'
      bass.frequency.value = settings.bassFrequency
      const compressor = context.createDynamicsCompressor()
      compressor.threshold.value = -5
      compressor.knee.value = 6
      compressor.ratio.value = 12
      compressor.attack.value = 0.003
      compressor.release.value = 0.18
      const output = context.createGain()
      this.context = context
      this.source = source
      this.analyzer = analyzer
      this.bass = bass
      this.compressor = compressor
      this.output = output
      this.connectedElement = element
      this.applySettings(settings)
      source.connect(bass)
      analyzer.connect(compressor)
      compressor.connect(output)
      output.connect(context.destination)
      void context.resume().catch(() => undefined)
      return true
    } catch {
      this.fallback = true
      return false
    }
  }

  applySettings(settings: AppSettings, bands: Band[] = settings.bands) {
    if (!this.context || !this.bass || !this.compressor) return
    const context = this.context
    this.bass.frequency.setTargetAtTime(settings.bassFrequency, context.currentTime, 0.03)
    const bypass = settings.preset === 'Bypass'
    this.bass.gain.setTargetAtTime(bypass ? 0 : settings.bass * 0.18, context.currentTime, 0.03)
    this.compressor.threshold.setTargetAtTime(settings.limiter && !bypass ? -5 : 0, context.currentTime, 0.03)
    this.compressor.ratio.setTargetAtTime(bypass ? 1 : 12, context.currentTime, 0.03)
    this.compressor.knee.setTargetAtTime(bypass ? 0 : 6, context.currentTime, 0.03)
    this.filters.forEach((filter) => filter.disconnect())
    this.filters = (bypass ? [] : bands).map((band) => {
      const filter = context.createBiquadFilter()
      filter.type = band.type
      filter.frequency.value = band.frequency
      filter.Q.value = band.q
      filter.gain.value = band.gain
      return filter
    })
    if (!this.source || !this.bass || !this.analyzer) return
    this.bass.disconnect()
    if (this.filters.length) {
      this.bass.connect(this.filters[0])
      this.filters.forEach((filter, index) => filter.connect(this.filters[index + 1] ?? this.analyzer!))
    } else this.bass.connect(this.analyzer)
  }

  async resume() {
    try {
      if (this.context?.state !== 'running') await this.context?.resume()
    } catch {
      this.fallback = true
    }
  }

  reduction(): number {
    return this.compressor && Number.isFinite(this.compressor.reduction) ? this.compressor.reduction : 0
  }

  disconnect() {
    this.source?.disconnect()
    this.filters.forEach((filter) => filter.disconnect())
    this.bass?.disconnect()
    this.analyzer?.disconnect()
    this.compressor?.disconnect()
    this.output?.disconnect()
    this.context?.close().catch(() => undefined)
    this.context = undefined
    this.analyzer = undefined
    this.source = undefined
    this.connectedElement = undefined
    this.filters = []
    this.fallback = false
  }
}

export const audioEngine = new AudioEngine()
