import { useEffect, useRef } from 'react'

type Props = { analyzer?: AnalyserNode; mode: 'bars' | 'mirror' | 'wave' }

export function Visualizer({ analyzer, mode }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    if (!canvas || !context) return
    let frame = 0
    let active = true
    const paint = () => {
      if (!active) return
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      const ratio = window.devicePixelRatio || 1
      if (canvas.width !== width * ratio || canvas.height !== height * ratio) {
        canvas.width = width * ratio
        canvas.height = height * ratio
      }
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      context.clearRect(0, 0, width, height)
      const data = new Uint8Array(analyzer ? (mode === 'wave' ? analyzer.fftSize : analyzer.frequencyBinCount) : 64)
      if (analyzer) {
        if (mode === 'wave') analyzer.getByteTimeDomainData(data)
        else analyzer.getByteFrequencyData(data)
      } else {
        data.forEach((_, i) => { data[i] = Math.max(4, 18 + Math.sin(i * 0.7 + performance.now() / 520) * 13 + Math.cos(i * 0.22) * 9) })
      }
      if (mode === 'wave') {
        context.beginPath()
        context.lineWidth = 2
        context.strokeStyle = '#c5f467'
        data.forEach((value, i) => {
          const x = (i / (data.length - 1)) * width
          const y = ((value / 255) * 0.72 + 0.14) * height
          if (i === 0) context.moveTo(x, y)
          else context.lineTo(x, y)
        })
        context.stroke()
      } else {
        const bars = 56
        const gap = 4
        const barWidth = Math.max(2, (width - gap * (bars - 1)) / bars)
        for (let i = 0; i < bars; i++) {
          const value = data[Math.min(data.length - 1, Math.floor(Math.pow(i / bars, 1.65) * data.length))] / 255
          const barHeight = Math.max(3, value * height * 0.82)
          const x = i * (barWidth + gap)
          context.fillStyle = `rgba(197, 244, 103, ${0.38 + value * 0.62})`
          if (mode === 'mirror') {
            context.fillRect(x, height / 2 - barHeight, barWidth, barHeight)
            context.fillRect(x, height / 2 + 5, barWidth, barHeight)
          } else context.fillRect(x, height - barHeight, barWidth, barHeight)
        }
      }
      frame = requestAnimationFrame(paint)
    }
    paint()
    return () => { active = false; cancelAnimationFrame(frame) }
  }, [analyzer, mode])

  return <canvas ref={canvasRef} className="h-full w-full" aria-label="Визуализатор аудиоспектра" />
}
