// Progressive MediaSource Extensions (MSE) feeder for fragmented MP4 (fMP4) looping video backdrops.
// WebKitGTK's progressive HTTP source stalls on ISO fMP4 past the first fragment; MSE streams every
// fragment smoothly with bounded memory and seamless looping.

export function attachMseStream(
  videoEl: HTMLVideoElement,
  url: string,
  mimeCodec: string,
  totalSize: number,
  onReadyPlay?: () => void,
  onError?: (reason: string) => void
): () => void {
  let cancelled = false
  const abortCtrl = new AbortController()
  const ms = new MediaSource()
  const objectUrl = URL.createObjectURL(ms)

  videoEl.src = objectUrl

  let pumpTimer: number | null = null
  let pumping = false
  let nextOffset = 0
  let startedPlayback = false

  const CHUNK_SIZE = 2 * 1024 * 1024

  const cleanup = () => {
    cancelled = true
    abortCtrl.abort()
    if (pumpTimer !== null) {
      window.clearInterval(pumpTimer)
      pumpTimer = null
    }
    try {
      if (ms.readyState === 'open') {
        ms.endOfStream()
      }
    } catch {
      // Ignore cleanup errors
    }
    try {
      if (videoEl.src === objectUrl) {
        videoEl.removeAttribute('src')
        videoEl.load()
      }
    } catch {
      // Ignore
    }
    try {
      URL.revokeObjectURL(objectUrl)
    } catch {
      // Ignore
    }
  }

  const waitUpdateEnd = (sb: SourceBuffer) =>
    new Promise<void>((resolve, reject) => {
      if (!sb.updating) {
        resolve()
        return
      }
      const onDone = () => {
        sb.removeEventListener('updateend', onDone)
        sb.removeEventListener('error', onErr)
        resolve()
      }
      const onErr = (ev: Event) => {
        sb.removeEventListener('updateend', onDone)
        sb.removeEventListener('error', onErr)
        reject(ev)
      }
      sb.addEventListener('updateend', onDone)
      sb.addEventListener('error', onErr)
    })

  const startFeed = async () => {
    try {
      if (cancelled || ms.readyState !== 'open') return

      let sb: SourceBuffer
      try {
        sb = ms.addSourceBuffer(mimeCodec)
      } catch {
        const videoOnly = mimeCodec.split(',')[0]
        sb = ms.addSourceBuffer(videoOnly.endsWith('"') ? videoOnly : `${videoOnly}"`)
      }

      const appendChunk = async (): Promise<boolean> => {
        if (cancelled || ms.readyState !== 'open' || nextOffset >= totalSize) return false
        const end = Math.min(nextOffset + CHUNK_SIZE - 1, totalSize - 1)
        const res = await fetch(url, {
          headers: { Range: `bytes=${nextOffset}-${end}` },
          signal: abortCtrl.signal
        })
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`)
        }
        const buf = await res.arrayBuffer()
        if (cancelled || !buf.byteLength) return false

        await waitUpdateEnd(sb)
        if (cancelled || ms.readyState !== 'open') return false

        try {
          await new Promise<void>((resolve, reject) => {
            const onEnd = () => {
              sb.removeEventListener('updateend', onEnd)
              sb.removeEventListener('error', onErr)
              resolve()
            }
            const onErr = (e: Event) => {
              sb.removeEventListener('updateend', onEnd)
              sb.removeEventListener('error', onErr)
              reject(e)
            }
            sb.addEventListener('updateend', onEnd)
            sb.addEventListener('error', onErr)
            sb.appendBuffer(buf)
          })
        } catch (err: any) {
          if (err?.name === 'QuotaExceededError' && sb.buffered.length > 0) {
            const cur = videoEl.currentTime || 0
            const removeEnd = Math.max(0, cur - 10)
            if (removeEnd > sb.buffered.start(0) + 1) {
              await waitUpdateEnd(sb)
              sb.remove(sb.buffered.start(0), removeEnd)
              await waitUpdateEnd(sb)
              sb.appendBuffer(buf)
              await waitUpdateEnd(sb)
            } else {
              throw err
            }
          } else {
            throw err
          }
        }

        nextOffset += buf.byteLength
        if (!startedPlayback) {
          startedPlayback = true
          onReadyPlay?.()
        }
        return true
      }

      for (let i = 0; i < 3 && nextOffset < totalSize && !cancelled; i++) {
        await appendChunk()
      }

      const pumpLoop = async () => {
        if (cancelled || pumping || ms.readyState !== 'open' || sb.updating) return
        pumping = true
        try {
          if (nextOffset >= totalSize) {
            if (ms.readyState === 'open') {
              await waitUpdateEnd(sb)
              ms.endOfStream()
            }
            if (pumpTimer !== null) {
              window.clearInterval(pumpTimer)
              pumpTimer = null
            }
            return
          }

          let bufferedAhead = 0
          const cur = videoEl.currentTime || 0
          for (let i = 0; i < sb.buffered.length; i++) {
            const s = sb.buffered.start(i)
            const e = sb.buffered.end(i)
            if (cur >= s - 1 && cur <= e) {
              bufferedAhead = e - cur
              break
            }
          }
          if (sb.buffered.length === 0 || bufferedAhead < 22) {
            await appendChunk()
          }
        } catch (err: any) {
          if (!cancelled && err?.name !== 'AbortError') {
            onError?.(err?.message || 'MSE pump error')
          }
        } finally {
          pumping = false
        }
      }

      pumpTimer = window.setInterval(() => {
        void pumpLoop()
      }, 450)
    } catch (err: any) {
      if (!cancelled && err?.name !== 'AbortError') {
        onError?.(err?.message || 'Failed to stream fMP4 video')
      }
    }
  }

  ms.addEventListener(
    'sourceopen',
    () => {
      void startFeed()
    },
    { once: true }
  )

  return cleanup
}
