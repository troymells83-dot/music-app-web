import { useCallback, useEffect, useRef, useState } from 'react'
import { Equalizer } from './components/Equalizer'
import { Visualizer } from './components/Visualizer'
import { audioEngine } from './lib/audioEngine'
import { loadLibrary, saveLibrary } from './lib/library'
import { loadPlaylists, loadSettings, savePlaylists, saveSettings } from './lib/settings'
import { deleteRecording, listRecordings, saveRecording, type Recording } from './lib/recordings'
import type { AppSettings, Playlist, Track } from './types'

type VisualMode = 'bars' | 'mirror' | 'wave'
type NativeRecorder = { start: (options?: { video?: boolean }) => Promise<void>; stop: () => Promise<Blob | void> }
declare global { interface Window { NATIVE_RECORDER?: NativeRecorder } }
const paths: Record<string, string> = {
  play: 'M8 5v14l11-7z', pause: 'M7 5h4v14H7zm6 0h4v14h-4z', next: 'M6 5v14l10-7zm12 0h2v14h-2z', prev: 'M18 5v14L8 12zm-12 0h2v14H6z',
  plus: 'M12 5v14M5 12h14', upload: 'M12 16V4m-5 5 5-5 5 5M4 20h16', music: 'M9 18V5l12-2v13M9 18c0 1.1-1.6 2-3.5 2S2 19.1 2 18s1.6-2 3.5-2S9 16.9 9 18zm12-2c0 1.1-1.6 2-3.5 2S14 16.9 14 16s1.6-2 3.5-2 3.5.9 3.5 2z',
  video: 'M15 10l5-3v10l-5-3M4 5h11v14H4z', close: 'M18 6 6 18M6 6l12 12', repeat: 'M17 1l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 23l-4-4 4-4m14-2v2a4 4 0 0 1-4 4H3',
  shuffle: 'm18 14 4 4-4 4m0-20 4 4-4 4M2 18h2.5a5 5 0 0 0 4-2l7-10a5 5 0 0 1 4-2H22M2 6h2.5a5 5 0 0 1 4 2l1 1m4 6 1 1a5 5 0 0 0 4 2H22',
  volume: 'M11 5 6 9H2v6h4l5 4zm4 4a5 5 0 0 1 0 6m3-9a9 9 0 0 1 0 12', clock: 'M12 8v4l3 2m6-2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  record: 'M20 12a8 8 0 1 1-16 0 8 8 0 0 1 16 0zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z', settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm0-6v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42',
}
function Icon({ name, size = 18, className = '' }: { name: string; size?: number; className?: string }) {
  const filled = name === 'play' || name === 'pause'
  return <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] ?? paths.music} /></svg>
}
function timeText(seconds: number) {
  return Number.isFinite(seconds) ? `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}` : '0:00'
}
function makeTrack(file: File): Track {
  return { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, name: file.name.replace(/\.[^.]+$/, ''), artist: file.type.startsWith('video/') ? 'Локальное видео' : 'Локальная библиотека', src: URL.createObjectURL(file), kind: file.type.startsWith('video/') || /\.(mp4|webm|mkv|mov)$/i.test(file.name) ? 'video' : 'audio', file }
}
function toVtt(text: string) {
  return `WEBVTT\n\n${text.replace(/^\uFEFF/, '').replace(/\r/g, '').replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2').replace(/^\s+/, '')}`
}

export default function MusicApp() {
  const [settings, setSettings] = useState<AppSettings>(loadSettings)
  const [tracks, setTracks] = useState<Track[]>([])
  const [tracksReady, setTracksReady] = useState(false)
  const [libraryAvailable, setLibraryAvailable] = useState(false)
  const [playlists, setPlaylists] = useState<Playlist[]>(loadPlaylists)
  const [currentId, setCurrentId] = useState<string | null>(null)
  const [playing, setPlaying] = useState(false)
  const [position, setPosition] = useState(0)
  const [duration, setDuration] = useState(0)
  const [shuffle, setShuffle] = useState(false)
  const [repeat, setRepeat] = useState(false)
  const [visualMode, setVisualMode] = useState<VisualMode>('bars')
  const [audioOnly, setAudioOnly] = useState(false)
  const [directMode, setDirectMode] = useState(false)
  const [streamOpen, setStreamOpen] = useState(false)
  const [streamUrl, setStreamUrl] = useState('')
  const [playlistOpen, setPlaylistOpen] = useState(false)
  const [playlistName, setPlaylistName] = useState('')
  const [sleepMinutes, setSleepMinutes] = useState(30)
  const [sleepRemaining, setSleepRemaining] = useState(0)
  const [subtitleUrl, setSubtitleUrl] = useState('')
  const [warning, setWarning] = useState('')
  const [recordingState, setRecordingState] = useState<'idle' | 'recording' | 'saving'>('idle')
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [recordingStatus, setRecordingStatus] = useState('Черновики хранятся только на этом устройстве.')
  const [recordings, setRecordings] = useState<Recording[]>([])
  const audioRef = useRef<HTMLAudioElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const videoInputRef = useRef<HTMLInputElement>(null)
  const coverInputRef = useRef<HTMLInputElement>(null)
  const subtitleInputRef = useRef<HTMLInputElement>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const recordingChunks = useRef<Blob[]>([])
  const recordingStream = useRef<MediaStream | null>(null)
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null)
  const ownedUrls = useRef(new Set<string>())
  const cleanupTimerRef = useRef<number | undefined>(undefined)
  const currentTrack = tracks.find((track) => track.id === currentId) ?? null
  const currentIndex = tracks.findIndex((track) => track.id === currentId)
  const isVideoVisible = currentTrack?.kind === 'video' && !audioOnly
  const mediaElement = isVideoVisible ? videoRef.current : audioRef.current

  const persistSettings = useCallback((next: AppSettings) => {
    setSettings(next)
    saveSettings(next)
    audioEngine.applySettings(next)
  }, [])
  const addFiles = async (files: FileList | File[]) => {
    const added = Array.from(files).map(makeTrack)
    if (!added.length) return
    const nextTracks = [...tracks, ...added]
    const nextCurrentId = currentId ?? added[0].id
    try {
      await saveLibrary(nextTracks, nextCurrentId)
      added.forEach((track) => ownedUrls.current.add(track.src))
      setTracks(nextTracks)
      setCurrentId(nextCurrentId)
    } catch (error) {
      added.forEach((track) => URL.revokeObjectURL(track.src))
      setWarning(`Не удалось сохранить библиотеку: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  const revokeUrl = (url: string) => {
    if (!ownedUrls.current.has(url)) return
    URL.revokeObjectURL(url)
    ownedUrls.current.delete(url)
  }
  const removeTrack = (track: Track) => {
    revokeUrl(track.src)
    if (track.cover) revokeUrl(track.cover)
    setTracks((old) => old.filter((item) => item.id !== track.id))
    setPlaylists((old) => {
      const next = old.map((list) => ({ ...list, trackIds: list.trackIds.filter((id) => id !== track.id) }))
      savePlaylists(next)
      return next
    })
    if (track.id === currentId) {
      const next = tracks.filter((item) => item.id !== track.id)
      setCurrentId(next[0]?.id ?? null)
      setPosition(0)
      setPlaying(false)
    }
  }
  const clearQueue = () => {
    tracks.forEach((track) => { revokeUrl(track.src); if (track.cover) revokeUrl(track.cover) })
    setTracks([])
    setCurrentId(null)
    setPlaying(false)
    setPosition(0)
  }
  const selectTrack = (track: Track) => { setCurrentId(track.id); setPosition(0); setPlaying(true); setWarning('') }
  const nextTrack = () => {
    if (!tracks.length) return
    selectTrack(shuffle ? tracks[Math.floor(Math.random() * tracks.length)] : tracks[(Math.max(0, currentIndex) + 1) % tracks.length])
  }
  const previousTrack = () => {
    if (!tracks.length) return
    if (position > 3) { setPosition(0); if (mediaElement) mediaElement.currentTime = 0; return }
    selectTrack(tracks[(Math.max(0, currentIndex - 1) + tracks.length) % tracks.length])
  }
  const togglePlay = async () => {
    if (!currentTrack) { fileInputRef.current?.click(); return }
    if (playing) { mediaElement?.pause(); setPlaying(false); return }
    await audioEngine.resume()
    try { await mediaElement?.play(); setPlaying(true) }
    catch { setWarning('Не удалось начать воспроизведение. Проверьте формат файла или нажмите Play ещё раз.') }
  }
  const addStream = async () => {
    try {
      const parsed = new URL(streamUrl.trim())
      if (!['http:', 'https:'].includes(parsed.protocol)) throw new Error('URL должен использовать HTTP или HTTPS.')
      const track: Track = { id: `${Date.now()}-stream`, name: parsed.pathname.split('/').pop() || parsed.hostname, artist: parsed.hostname, src: parsed.href, kind: /\.(mp4|webm|mkv)$/i.test(parsed.pathname) ? 'video' : 'audio' }
      const nextTracks = [...tracks, track]
      await saveLibrary(nextTracks, track.id)
      setTracks(nextTracks)
      setCurrentId(track.id)
      setPlaying(true)
      setStreamUrl('')
      setStreamOpen(false)
    } catch (error) { setWarning(error instanceof Error ? error.message : 'Не удалось сохранить поток.') }
  }
  const createPlaylist = () => {
    const name = playlistName.trim()
    if (!name) return
    const next = [...playlists, { id: `${Date.now()}`, name, trackIds: tracks.map((track) => track.id) }]
    setPlaylists(next)
    savePlaylists(next)
    setPlaylistName('')
    setPlaylistOpen(false)
  }
  const playPlaylist = (playlist: Playlist) => {
    const selected = tracks.filter((track) => playlist.trackIds.includes(track.id))
    const selectedIds = new Set(selected.map((track) => track.id))
    tracks.filter((track) => !selectedIds.has(track.id)).forEach((track) => {
      revokeUrl(track.src)
      if (track.cover) revokeUrl(track.cover)
    })
    setTracks(selected)
    if (selected[0]) selectTrack(selected[0])
  }
  const handleSubtitle = async (file?: File) => {
    if (!file) return
    if (subtitleUrl) { URL.revokeObjectURL(subtitleUrl); ownedUrls.current.delete(subtitleUrl) }
    const contents = await file.text()
    const url = URL.createObjectURL(new Blob([/\.srt$/i.test(file.name) ? toVtt(contents) : contents], { type: 'text/vtt' }))
    ownedUrls.current.add(url)
    setSubtitleUrl(url)
  }
  const handleCover = (file?: File) => {
    if (!file || !currentTrack || !file.type.startsWith('image/')) return
    const cover = URL.createObjectURL(file)
    ownedUrls.current.add(cover)
    if (currentTrack.cover) revokeUrl(currentTrack.cover)
    setTracks((old) => old.map((track) => track.id === currentTrack.id ? { ...track, cover } : track))
  }
  const seek = (value: number) => { setPosition(value); if (mediaElement) mediaElement.currentTime = value }
  const handleEnded = () => {
    if (repeat && mediaElement) { mediaElement.currentTime = 0; void mediaElement.play(); return }
    if (tracks.length > 1) nextTrack()
    else setPlaying(false)
  }

  useEffect(() => { saveSettings(settings) }, [settings])
  useEffect(() => {
    let active = true
    void loadLibrary().then(({ tracks: restoredTracks, currentId: restoredCurrentId }) => {
      if (!active) {
        restoredTracks.forEach((track) => { if (track.file) URL.revokeObjectURL(track.src) })
        return
      }
      restoredTracks.forEach((track) => { if (track.file) ownedUrls.current.add(track.src) })
      setTracks(restoredTracks)
      setCurrentId(restoredCurrentId)
      setLibraryAvailable(true)
      setTracksReady(true)
    }).catch((error: unknown) => {
      if (!active) return
      setWarning(`Не удалось восстановить библиотеку: ${error instanceof Error ? error.message : String(error)}`)
      setTracksReady(true)
    })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!tracksReady || !libraryAvailable) return
    let active = true
    void saveLibrary(tracks, currentId).catch((error: unknown) => {
      if (active) setWarning(`Не удалось сохранить библиотеку: ${error instanceof Error ? error.message : String(error)}`)
    })
    return () => { active = false }
  }, [tracks, currentId, tracksReady, libraryAvailable])
  useEffect(() => {
    const element = isVideoVisible ? videoRef.current : audioRef.current
    if (!element || !currentTrack) { audioEngine.disconnect(); return }
    try { element.crossOrigin = /^https?:/i.test(currentTrack.src) ? 'anonymous' : '' }
    catch { setWarning('Не удалось настроить источник для DSP. Попробуйте прямой режим.') }
    if (directMode) audioEngine.disconnect()
    else if (!audioEngine.attach(element, settings)) setWarning('Web Audio API недоступен — воспроизведение продолжится без DSP.')
    audioEngine.applySettings(settings)
    element.volume = settings.volume
    if (Math.abs(element.currentTime - position) > 1) element.currentTime = position
    if (playing) void element.play().catch(() => setPlaying(false))
    else element.pause()
  }, [currentId, isVideoVisible, directMode])
  useEffect(() => {
    audioEngine.applySettings(settings)
    const element = isVideoVisible ? videoRef.current : audioRef.current
    if (element) element.volume = settings.volume
  }, [settings])
  useEffect(() => {
    const restore = () => { if (document.visibilityState === 'visible') void audioEngine.resume() }
    document.addEventListener('visibilitychange', restore)
    return () => document.removeEventListener('visibilitychange', restore)
  }, [])
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: currentTrack.name, artist: currentTrack.artist, album: 'Музыка · библиотека' })
      navigator.mediaSession.setActionHandler('play', () => { void audioEngine.resume(); void mediaElement?.play(); setPlaying(true) })
      navigator.mediaSession.setActionHandler('pause', () => { mediaElement?.pause(); setPlaying(false) })
      navigator.mediaSession.setActionHandler('previoustrack', previousTrack)
      navigator.mediaSession.setActionHandler('nexttrack', nextTrack)
      if (mediaElement && duration > 0) navigator.mediaSession.setPositionState({ duration, playbackRate: 1, position: Math.min(position, duration) })
    } catch { /* Optional platform integration. */ }
    return () => { try { ['play', 'pause', 'previoustrack', 'nexttrack'].forEach((key) => navigator.mediaSession.setActionHandler(key as MediaSessionAction, null)) } catch { /* Optional platform integration. */ } }
  }, [currentTrack, playing, duration, position])
  useEffect(() => {
    if (!sleepRemaining) return
    const timer = window.setInterval(() => setSleepRemaining((remaining) => {
      if (remaining <= 1) {
        window.clearInterval(timer)
        const element = isVideoVisible ? videoRef.current : audioRef.current
        const start = element?.volume ?? settings.volume
        let tick = 0
        const fade = window.setInterval(() => {
          tick += 1
          if (element) element.volume = Math.max(0, start * (1 - tick / 10))
          if (tick >= 10) { window.clearInterval(fade); element?.pause(); setPlaying(false); if (element) element.volume = settings.volume }
        }, 1000)
        return 0
      }
      return remaining - 1
    }), 60_000)
    return () => window.clearInterval(timer)
  }, [sleepRemaining > 0])
  useEffect(() => {
    let active = true
    void listRecordings().then((items) => { if (active) setRecordings(items) }).catch((error: unknown) => setRecordingStatus(`Хранилище недоступно: ${String(error)}`))
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (cleanupTimerRef.current) window.clearTimeout(cleanupTimerRef.current)
    const cleanup = () => {
      ownedUrls.current.forEach((url) => URL.revokeObjectURL(url))
      ownedUrls.current.clear()
      audioEngine.disconnect()
    }
    const onPageHide = (event: PageTransitionEvent) => { if (!event.persisted) cleanup() }
    window.addEventListener('pagehide', onPageHide)
    return () => {
      window.removeEventListener('pagehide', onPageHide)
      cleanupTimerRef.current = window.setTimeout(cleanup, 0)
    }
  }, [])
  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(() => {
      const element = isVideoVisible ? videoRef.current : audioRef.current
      if (element && Number.isFinite(element.currentTime)) setPosition(element.currentTime)
    }, 500)
    return () => window.clearInterval(timer)
  }, [playing, isVideoVisible])

  const startRecording = async (video: boolean) => {
    try {
      if (window.NATIVE_RECORDER) {
        await window.NATIVE_RECORDER.start({ video })
        setRecordingStatus('Запись выполняется системным рекордером устройства.')
        setRecordingState('recording')
        return
      }
      const stream = await navigator.mediaDevices.getUserMedia(video ? { audio: true, video: { facingMode: 'environment' } } : { audio: true })
      recordingStream.current = stream
      recordingChunks.current = []
      const mimeType = ['video/webm;codecs=vp9,opus', 'video/webm', 'audio/webm;codecs=opus', 'audio/webm'].find((type) => MediaRecorder.isTypeSupported(type)) ?? ''
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      recorderRef.current = recorder
      recorder.ondataavailable = (event) => { if (event.data.size) recordingChunks.current.push(event.data) }
      recorder.onstop = async () => {
        setRecordingState('saving')
        const blob = new Blob(recordingChunks.current, { type: recorder.mimeType || 'audio/webm' })
        const item: Recording = { id: `${Date.now()}`, name: `Черновик ${new Date().toLocaleString('ru-RU')}`, mimeType: blob.type, createdAt: Date.now(), blob }
        try { await saveRecording(item); setRecordings((old) => [item, ...old]); setRecordingStatus('Черновик сохранён локально в IndexedDB.') }
        catch (error) { setRecordingStatus(`Не удалось сохранить черновик: ${String(error)}`) }
        recordingStream.current?.getTracks().forEach((track) => track.stop())
        recordingStream.current = null
        setRecordingState('idle')
      }
      recorder.start(1000)
      setRecordingSeconds(0)
      setRecordingState('recording')
      setRecordingStatus('Запись активна. В обычном браузере/WebView ОС может приостановить её при выключенном экране.')
      try {
        const nav = navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> } }
        wakeLockRef.current = await nav.wakeLock?.request('screen') ?? null
      } catch { setRecordingStatus('Запись активна без Wake Lock. ОС может приостановить её при выключенном экране.') }
    } catch (error) { setRecordingStatus(`Нет доступа к микрофону/камере: ${error instanceof Error ? error.message : String(error)}`) }
  }
  const stopRecording = async () => {
    if (window.NATIVE_RECORDER && recordingState === 'recording') {
      const blob = await window.NATIVE_RECORDER.stop()
      if (blob) {
        const item: Recording = { id: `${Date.now()}`, name: `Черновик ${new Date().toLocaleString('ru-RU')}`, mimeType: blob.type, createdAt: Date.now(), blob }
        try { await saveRecording(item); setRecordings((old) => [item, ...old]) } catch (error) { setRecordingStatus(`Не удалось сохранить: ${String(error)}`) }
      }
      setRecordingState('idle')
      return
    }
    if (recorderRef.current?.state !== 'inactive') recorderRef.current?.stop()
    await wakeLockRef.current?.release().catch(() => undefined)
    wakeLockRef.current = null
  }
  useEffect(() => {
    if (recordingState !== 'recording') return
    const timer = window.setInterval(() => setRecordingSeconds((seconds) => seconds + 1), 1000)
    const onVisibility = () => setRecordingStatus(document.visibilityState === 'hidden' ? 'Вкладка в фоне. Браузер/WebView может приостановить запись при блокировке экрана.' : 'Запись активна.')
    const onPageHide = () => {
      onVisibility()
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
      void wakeLockRef.current?.release().catch(() => undefined)
      wakeLockRef.current = null
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisibility); window.removeEventListener('pagehide', onPageHide) }
  }, [recordingState])

  const currentTitle = currentTrack?.name ?? 'Ничего не играет'
  const nextSleep = () => setSleepRemaining((n) => n ? 0 : sleepMinutes || 30)

  if (!tracksReady) return <div className="grid min-h-screen place-items-center bg-canvas text-sm text-muted">Восстанавливаем библиотеку…</div>

  return <div className="min-h-screen bg-canvas text-white">
    <header className="sticky top-0 z-30 border-b border-line/80 bg-canvas/90 backdrop-blur-xl">
      <div className="mx-auto flex h-[68px] max-w-[1480px] items-center justify-between px-4 sm:px-7">
        <div className="flex items-center gap-3"><div className="grid h-9 w-9 place-items-center rounded-xl bg-lime text-canvas"><Icon name="music" size={20} /></div><span className="text-[17px] font-semibold tracking-[-.03em]">музыка<span className="text-lime">.</span></span><span className="ml-2 hidden rounded-full border border-line px-2.5 py-1 text-[10px] uppercase tracking-[.13em] text-muted sm:inline-flex">audio lab</span></div>
        <div className="flex items-center gap-2 sm:gap-3">
          <button className="quiet-button hidden sm:flex" onClick={() => setStreamOpen(true)}><Icon name="plus" size={15} /> Поток</button>
          <button className="icon-button" title="Добавить аудиофайл" onClick={() => fileInputRef.current?.click()}><Icon name="upload" /></button>
          <button className="primary-button !px-3 !py-2 sm:!px-4" onClick={() => videoInputRef.current?.click()}><Icon name="video" size={16} /><span className="hidden sm:inline"> Видео</span></button>
          <input ref={fileInputRef} type="file" accept="audio/*,.flac,.ogg,.opus,.m4a,.aac" multiple className="hidden" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = '' }} />
          <input ref={videoInputRef} type="file" accept="video/*,.mkv" multiple className="hidden" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = '' }} />
          <input ref={coverInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { handleCover(e.target.files?.[0]); e.target.value = '' }} />
        </div>
      </div>
    </header>

    <main className="mx-auto max-w-[1480px] px-4 pb-36 pt-6 sm:px-7 sm:pt-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_330px]">
        <div className="min-w-0 space-y-6">
          <section className="panel relative min-h-[330px] overflow-hidden p-5 sm:min-h-[390px] sm:p-8">
            <div className="pointer-events-none absolute -right-12 -top-32 h-72 w-72 rounded-full bg-lime/[0.09] blur-[90px]" />
            <div className="flex items-center justify-between gap-3"><div><p className="eyebrow">СЕЙЧАС В ЭФИРЕ</p><p className="mt-1 text-xs text-muted">{currentTrack ? currentTrack.kind === 'video' ? 'Видеоплеер · локальный источник' : 'Аудиоплеер · локальная библиотека' : 'Ваша музыка, без ограничений'}</p></div>
              <div className="flex items-center gap-2">
                {currentTrack?.kind === 'video' && <button className={`quiet-button !px-2.5 ${audioOnly ? 'border-lime/50 text-lime' : ''}`} onClick={() => { setAudioOnly((v) => !v); setWarning('') }}>{audioOnly ? '♫ Только звук' : '▣ Видео'}</button>}
                {currentTrack && <button className={`icon-button !h-9 !w-9 ${directMode ? 'text-lime' : ''}`} title="Прямой режим без Web Audio DSP" aria-label="Прямой режим без DSP" onClick={() => { setDirectMode((v) => !v); setWarning('') }}>↗</button>}
                <select className="mode-select" value={visualMode} onChange={(e) => setVisualMode(e.target.value as VisualMode)} aria-label="Режим визуализатора"><option value="bars">Столбцы</option><option value="mirror">Зеркало</option><option value="wave">Осциллограф</option></select>
              </div>
            </div>
            {isVideoVisible && currentTrack ? <div className="relative mt-5 aspect-video w-full overflow-hidden rounded-xl border border-line bg-black">
              <video ref={(node) => { videoRef.current = node }} key={`${currentTrack.id}-${directMode ? 'direct' : 'dsp'}-video`} src={currentTrack.src} className="h-full w-full object-contain" controls playsInline onLoadedMetadata={(event) => {
                try {
                  const audioTracks = (event.currentTarget as HTMLVideoElement & { audioTracks?: { length: number } }).audioTracks
                  if (audioTracks && audioTracks.length === 0) setWarning('Видеофайл не содержит аудиодорожку.')
                } catch {
                  setWarning('Не удалось проверить аудиодорожки этого видео.')
                }
              }} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => { setPosition(e.currentTarget.currentTime); setDuration(e.currentTarget.duration || 0) }} onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)} onEnded={handleEnded} onError={() => setWarning('Формат или источник видео не поддерживается браузером. MKV зависит от кодеков WebView.')}>
                {subtitleUrl && <track kind="subtitles" src={subtitleUrl} srcLang="ru" label="Субтитры" default />}
              </video>
              <div className="absolute bottom-3 left-3 flex gap-2"><button className="quiet-button !bg-black/60" onClick={() => subtitleInputRef.current?.click()}>CC Субтитры</button><button className="quiet-button !bg-black/60" onClick={() => { const video = videoRef.current; if (video?.requestPictureInPicture) void video.requestPictureInPicture().catch(() => setWarning('PiP не поддерживается этим устройством.')) }}>PiP</button><button className="quiet-button !bg-black/60" onClick={() => { const video = videoRef.current; if (video?.requestFullscreen) void video.requestFullscreen() }}>⛶</button></div>
              <input ref={subtitleInputRef} type="file" accept=".vtt,.srt,text/vtt,application/x-subrip" className="hidden" onChange={(e) => { void handleSubtitle(e.target.files?.[0]); e.target.value = '' }} />
            </div> : <div className="relative mt-8 flex h-[175px] items-end overflow-hidden sm:h-[210px]">
              <div className="absolute inset-x-0 bottom-5 h-32 opacity-[.19]"><Visualizer analyzer={audioEngine.analyzer} mode={visualMode} /></div>
              <div className="relative z-10 flex w-full items-end justify-between gap-4">
                <div className="flex min-w-0 items-center gap-4 sm:gap-5"><button type="button" className="album-art grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl sm:h-32 sm:w-32" title="Загрузить обложку" onClick={() => coverInputRef.current?.click()}>{currentTrack?.cover && <img src={currentTrack.cover} alt={`Обложка: ${currentTitle}`} className="absolute inset-0 h-full w-full object-cover" />}<div className="relative grid h-12 w-12 place-items-center rounded-full border border-lime/30 bg-black/35 text-lime sm:h-16 sm:w-16"><Icon name="music" size={26} /></div><span className="absolute bottom-2 right-3 text-[9px] tracking-[.16em] text-white/70">ОБЛОЖКА +</span></button>
                  <div className="min-w-0 pb-1"><p className="truncate text-xl font-semibold tracking-[-.04em] sm:text-3xl">{currentTitle}</p><p className="mt-1 truncate text-sm text-muted">{currentTrack?.artist ?? 'Добавьте файл или сетевой поток'}</p><div className="mt-3 flex items-center gap-2 text-[10px] uppercase tracking-[.13em] text-lime"><span className={`h-1.5 w-1.5 rounded-full ${playing ? 'animate-pulse bg-lime' : 'bg-white/25'}`} />{playing ? 'Воспроизведение' : 'Готов к прослушиванию'}</div></div>
                </div><div className="hidden h-24 w-[40%] max-w-64 items-end gap-1 pb-1 md:flex"><Visualizer analyzer={audioEngine.analyzer} mode={visualMode} /></div>
              </div>
            </div>}
            {currentTrack && <audio ref={(node) => { audioRef.current = node }} key={`${currentTrack.id}-${audioOnly ? 'background' : 'audio'}-${directMode ? 'direct' : 'dsp'}`} src={currentTrack.src} className="hidden" preload="metadata" playsInline onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onTimeUpdate={(e) => { setPosition(e.currentTarget.currentTime); setDuration(e.currentTarget.duration || 0) }} onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)} onEnded={handleEnded} onError={() => setWarning('Источник недоступен или формат не поддерживается. Попробуйте прямой режим.')} />}
            {warning && <p role="status" className="mt-3 rounded-lg border border-amber-400/20 bg-amber-300/[.06] px-3 py-2 text-xs text-amber-200">{warning}</p>}
            {currentTrack?.kind === 'video' && audioOnly && <p className="mt-3 text-xs text-muted">Фоновый звук: позиция сохранена. Надёжность зависит от браузера/WebView и кодека.</p>}
            <div className="mt-6"><input aria-label="Позиция воспроизведения" className="seek-range w-full" type="range" min="0" max={Math.max(duration, 1)} step=".1" value={Math.min(position, duration || position)} onChange={(e) => seek(Number(e.target.value))} /><div className="mt-1 flex justify-between text-[10px] tabular-nums text-muted"><span>{timeText(position)}</span><span>{timeText(duration)}</span></div></div>
            <div className="mt-3 flex items-center justify-between">
              <div className="flex items-center gap-1 sm:gap-2"><button className={`icon-button !h-9 !w-9 ${shuffle ? 'text-lime' : ''}`} title="Перемешать" onClick={() => setShuffle(!shuffle)}><Icon name="shuffle" size={17} /></button><button className="icon-button !h-9 !w-9" title="Предыдущий" onClick={previousTrack}><Icon name="prev" /></button><button className="play-button" onClick={() => void togglePlay()} aria-label={playing ? 'Пауза' : 'Воспроизвести'}><Icon name={playing ? 'pause' : 'play'} size={21} /></button><button className="icon-button !h-9 !w-9" title="Следующий" onClick={nextTrack}><Icon name="next" /></button><button className={`icon-button !h-9 !w-9 ${repeat ? 'text-lime' : ''}`} title="Повтор текущего трека" onClick={() => setRepeat(!repeat)}><Icon name="repeat" size={17} /></button></div>
              <div className="flex items-center gap-2"><Icon name="volume" size={16} className="hidden text-muted sm:block" /><input aria-label="Громкость" className="volume-range w-16 sm:w-24" type="range" min="0" max="1" step=".01" value={settings.volume} onChange={(e) => persistSettings({ ...settings, volume: Number(e.target.value) })} /><button className={`icon-button !h-9 !w-9 ${sleepRemaining ? 'text-lime' : ''}`} title="Таймер сна" onClick={nextSleep}><Icon name="clock" size={17} /></button></div>
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] text-muted"><span>{sleepRemaining ? `Сон через ${sleepRemaining} мин · затухание 10 с` : 'Плавное затухание включено'}</span><div className="flex items-center gap-2"><span>Таймер</span><select className="mini-select" value={sleepMinutes} onChange={(e) => setSleepMinutes(Number(e.target.value))}><option value="15">15 мин</option><option value="30">30 мин</option><option value="45">45 мин</option><option value="60">60 мин</option><option value="90">90 мин</option></select></div></div>
          </section>

          <Equalizer settings={settings} onChange={persistSettings} />
          <section className="panel p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="eyebrow">ЗАПИСЬ И ПАМЯТЬ</p><h2 className="section-title mt-1">Черновики</h2></div><span className="rounded-full border border-line px-3 py-1.5 text-[10px] text-muted">IndexedDB · локально</span></div>
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {recordingState === 'recording' ? <><button className="danger-button" onClick={() => void stopRecording()}><span className="h-2 w-2 rounded-sm bg-white" /> Остановить · {timeText(recordingSeconds)}</button><span className="flex items-center gap-2 text-xs text-rose-300"><span className="h-2 w-2 animate-pulse rounded-full bg-rose-400" /> REC</span></> : <><button className="primary-button" disabled={recordingState === 'saving'} onClick={() => void startRecording(false)}><Icon name="record" size={16} /> {recordingState === 'saving' ? 'Сохраняем…' : 'Микрофон'}</button><button className="quiet-button" disabled={recordingState === 'saving'} onClick={() => void startRecording(true)}><Icon name="video" size={16} /> Камера + микрофон</button></>}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">{recordingStatus}</p>
            {recordings.length > 0 && <div className="mt-4 divide-y divide-line border-t border-line">{recordings.map((item) => <RecordingRow key={item.id} recording={item} onDelete={async () => { try { await deleteRecording(item.id); setRecordings((old) => old.filter((value) => value.id !== item.id)) } catch (error) { setRecordingStatus(`Не удалось удалить запись: ${String(error)}`) } }} />)}</div>}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="panel p-5">
            <div className="flex items-center justify-between"><div><p className="eyebrow">ВАША БИБЛИОТЕКА</p><h2 className="section-title mt-1">Очередь <span className="ml-1 text-sm font-normal text-muted">{tracks.length}</span></h2></div><button className="icon-button !h-9 !w-9" title="Очистить очередь" onClick={clearQueue}><Icon name="close" size={17} /></button></div>
            <div className="mt-4 space-y-1">
              {tracks.length ? tracks.map((track) => <div key={track.id} className={`group flex items-center gap-3 rounded-xl px-2 py-2.5 transition ${track.id === currentId ? 'bg-lime/[.08]' : 'hover:bg-white/[.035]'}`}><button onClick={() => selectTrack(track)} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-line bg-[#1a1c21] text-muted hover:text-lime" aria-label={`Воспроизвести ${track.name}`}><Icon name={track.kind === 'video' ? 'video' : 'music'} size={17} /></button><button onClick={() => selectTrack(track)} className="min-w-0 flex-1 text-left"><span className={`block truncate text-[13px] font-medium ${track.id === currentId ? 'text-lime' : 'text-white'}`}>{track.name}</span><span className="mt-0.5 block truncate text-[10px] text-muted">{track.artist}</span></button><button className="px-1 text-muted opacity-0 transition hover:text-white group-hover:opacity-100" title="Удалить из очереди" onClick={() => removeTrack(track)}><Icon name="close" size={15} /></button></div>) : <div className="rounded-xl border border-dashed border-line px-4 py-8 text-center"><div className="mx-auto grid h-10 w-10 place-items-center rounded-xl bg-white/[.04] text-muted"><Icon name="music" size={18} /></div><p className="mt-3 text-sm font-medium">Очередь пока пуста</p><p className="mt-1 text-xs text-muted">Добавьте локальные файлы или поток</p><button className="quiet-button mt-4" onClick={() => fileInputRef.current?.click()}><Icon name="plus" size={14} /> Добавить аудио</button></div>}
            </div>
            <div className="mt-3 flex gap-2 border-t border-line pt-4"><button className="quiet-button flex-1 justify-center" onClick={() => fileInputRef.current?.click()}><Icon name="plus" size={14} /> Файлы</button><button className="quiet-button flex-1 justify-center" onClick={() => setStreamOpen(true)}><Icon name="plus" size={14} /> URL потока</button></div>
          </section>

          <section className="panel p-5">
            <div className="flex items-center justify-between"><div><p className="eyebrow">КОЛЛЕКЦИИ</p><h2 className="section-title mt-1">Плейлисты</h2></div><button className="icon-button !h-9 !w-9" title="Создать плейлист" onClick={() => setPlaylistOpen(true)}><Icon name="plus" size={18} /></button></div>
            <div className="mt-4 space-y-2">{playlists.length ? playlists.map((list) => <div key={list.id} className="flex items-center gap-3 rounded-xl bg-white/[.025] px-3 py-3"><div className="grid h-9 w-9 place-items-center rounded-lg bg-lime/[.1] text-lime"><Icon name="music" size={15} /></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{list.name}</p><p className="mt-1 text-[10px] text-muted">{list.trackIds.length} треков</p></div><button className="text-xs text-muted hover:text-lime" onClick={() => playPlaylist(list)}>▶</button></div>) : <p className="rounded-xl border border-dashed border-line px-3 py-5 text-center text-xs text-muted">Сохраняйте любимые подборки</p>}</div>
            <button className="quiet-button mt-3 w-full justify-center" onClick={() => setPlaylistOpen(true)}><Icon name="plus" size={14} /> Новый плейлист</button>
          </section>

          <section className="panel p-5">
            <div className="flex items-center justify-between"><div><p className="eyebrow">ТОЧНАЯ НАСТРОЙКА</p><h2 className="section-title mt-1">Bass Boost</h2></div><div className="bass-dial" style={{ background: `conic-gradient(#c5f467 ${settings.bass * 3.6}deg, #30333a 0deg)` }}><div>{settings.bass}<small>%</small></div></div></div>
            <input aria-label="Усиление баса" className="mt-5 w-full" type="range" min="0" max="100" value={settings.bass} onChange={(e) => persistSettings({ ...settings, bass: Number(e.target.value) })} />
            <div className="mt-4 flex items-center justify-between text-xs"><span className="text-muted">Срез низких частот</span><span className="font-medium tabular-nums">{settings.bassFrequency} Hz</span></div>
            <input aria-label="Частота среза низких частот" className="mt-2 w-full" type="range" min="40" max="250" step="1" value={settings.bassFrequency} onChange={(e) => persistSettings({ ...settings, bassFrequency: Number(e.target.value) })} />
            <div className="mt-5 flex items-center justify-between border-t border-line pt-4"><div><p className="text-xs font-medium">Clip Guard</p><p className="mt-1 text-[10px] text-muted">Лимитер · GR {Math.abs(audioEngine.reduction()).toFixed(1)} dB</p></div><button role="switch" aria-checked={settings.limiter} className={`switch ${settings.limiter ? 'switch-on' : ''}`} onClick={() => persistSettings({ ...settings, limiter: !settings.limiter })}><span /></button></div>
          </section>

          <section className="panel p-5">
            <div className="flex items-center justify-between"><div><p className="eyebrow">ОТОБРАЖЕНИЕ</p><h2 className="section-title mt-1">Частоты</h2></div><Icon name="settings" size={18} className="text-muted" /></div>
            <p className="mt-3 text-xs text-muted">Единицы для шкалы и редактора полос</p>
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-black/20 p-1">{(['auto', 'hz', 'khz'] as const).map((unit) => <button key={unit} className={`rounded-lg py-2 text-[10px] ${settings.unit === unit ? 'bg-[#2a2d32] text-white' : 'text-muted'}`} onClick={() => persistSettings({ ...settings, unit })}>{unit === 'auto' ? 'Авто' : unit === 'hz' ? 'Только Hz' : 'Только kHz'}</button>)}</div>
          </section>
        </aside>
      </div>
    </main>

    <footer className="fixed inset-x-0 bottom-0 z-20 border-t border-line/80 bg-[#101115]/95 backdrop-blur-xl"><div className="mx-auto flex h-[62px] max-w-[1480px] items-center justify-between gap-4 px-4 sm:px-7"><div className="flex min-w-0 items-center gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-lime/[.1] text-lime"><Icon name="music" size={16} /></div><div className="min-w-0"><p className="truncate text-xs font-medium">{currentTitle}</p><p className="truncate text-[10px] text-muted">{currentTrack?.artist ?? 'Плеер готов'}</p></div></div><div className="flex items-center gap-1"><button className="icon-button !h-9 !w-9" onClick={previousTrack} aria-label="Предыдущий"><Icon name="prev" size={16} /></button><button className="play-button !h-10 !w-10" onClick={() => void togglePlay()} aria-label={playing ? 'Пауза' : 'Воспроизвести'}><Icon name={playing ? 'pause' : 'play'} size={18} /></button><button className="icon-button !h-9 !w-9" onClick={nextTrack} aria-label="Следующий"><Icon name="next" size={16} /></button></div><div className="hidden w-36 items-center gap-2 text-[10px] tabular-nums text-muted sm:flex"><span>{timeText(position)}</span><div className="h-1 flex-1 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full bg-lime" style={{ width: `${duration ? Math.min(100, position / duration * 100) : 0}%` }} /></div><span>{timeText(duration)}</span></div></div></footer>

    {streamOpen && <Modal onClose={() => setStreamOpen(false)} eyebrow="СЕТЕВОЙ ИСТОЧНИК" title="Добавить поток"><label className="field-label mt-5">Прямая ссылка на аудио или видео<input autoFocus className="field-input mt-2" placeholder="https://example.com/audio.mp3" value={streamUrl} onChange={(e) => setStreamUrl(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') addStream() }} /></label><p className="mt-2 text-xs text-muted">Поток должен быть доступен браузеру и разрешать CORS для DSP.</p><div className="mt-6 flex justify-end gap-2"><button className="quiet-button" onClick={() => setStreamOpen(false)}>Отмена</button><button className="primary-button" onClick={addStream}>Добавить</button></div></Modal>}
    {playlistOpen && <Modal onClose={() => setPlaylistOpen(false)} eyebrow="ВАША МУЗЫКА" title="Новый плейлист"><label className="field-label mt-5">Название подборки<input autoFocus className="field-input mt-2" placeholder="Например, Вечерний chill" maxLength={60} value={playlistName} onChange={(e) => setPlaylistName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') createPlaylist() }} /></label><p className="mt-2 text-xs text-muted">В плейлист войдут {tracks.length} треков из текущей очереди.</p><div className="mt-6 flex justify-end gap-2"><button className="quiet-button" onClick={() => setPlaylistOpen(false)}>Отмена</button><button className="primary-button" disabled={!playlistName.trim()} onClick={createPlaylist}>Создать</button></div></Modal>}
  </div>
}

function Modal({ eyebrow, title, onClose, children }: { eyebrow: string; title: string; onClose: () => void; children: React.ReactNode }) {
  return <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}><div role="dialog" aria-modal="true" className="modal-card w-full max-w-md"><div className="flex items-start justify-between"><div><p className="eyebrow">{eyebrow}</p><h3 className="mt-1 text-xl font-semibold">{title}</h3></div><button className="icon-button" onClick={onClose} aria-label="Закрыть"><Icon name="close" size={17} /></button></div>{children}</div></div>
}
function RecordingRow({ recording, onDelete }: { recording: Recording; onDelete: () => void }) {
  const [url, setUrl] = useState('')
  useEffect(() => { const objectUrl = URL.createObjectURL(recording.blob); setUrl(objectUrl); return () => URL.revokeObjectURL(objectUrl) }, [recording])
  return <div className="flex flex-wrap items-center gap-3 py-3"><div className="grid h-9 w-9 place-items-center rounded-lg bg-white/[.04] text-lime"><Icon name={recording.mimeType.startsWith('video') ? 'video' : 'record'} size={15} /></div><div className="min-w-0 flex-1"><p className="truncate text-xs font-medium">{recording.name}</p><p className="mt-1 text-[10px] text-muted">{new Date(recording.createdAt).toLocaleString('ru-RU')} · {(recording.blob.size / 1024 / 1024).toFixed(1)} MB</p></div>{url && <>{recording.mimeType.startsWith('video') ? <video src={url} controls className="w-full max-w-xs rounded-lg" /> : <audio src={url} controls className="h-8 w-40" />}<a className="text-xs text-lime hover:underline" href={url} download={`${recording.name}.${recording.mimeType.includes('mp4') ? 'mp4' : 'webm'}`}>Скачать</a></>}<button className="text-xs text-muted hover:text-rose-300" onClick={onDelete}>Удалить</button></div>
}
