import { useCallback, useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'

/** Camera capture and QR decoding only. Decoded text is passed to onCode. */
export function useQrScanner(onCode) {
  const videoRef = useRef(null)
  const stream = useRef(null)
  const timer = useRef(null)
  const session = useRef(0)
  const callback = useRef(onCode)
  const [active, setActive] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { callback.current = onCode }, [onCode])

  const stop = useCallback(() => {
    session.current += 1
    clearTimeout(timer.current)
    stream.current?.getTracks().forEach((t) => t.stop())
    stream.current = null
    setActive(false)
  }, [])

  const start = useCallback(async () => {
    stop()
    const mine = session.current
    setError('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Camera access needs HTTPS (or localhost) and a supported browser.')
      return
    }
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      // The user may have stopped or left while the permission prompt was open.
      if (mine !== session.current || !videoRef.current) { media.getTracks().forEach((t) => t.stop()); return }
      stream.current = media
      const video = videoRef.current
      video.srcObject = media
      await video.play()
      setActive(true)
      const canvas = document.createElement('canvas')
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      const tick = () => {
        if (mine !== session.current) return
        if (video.videoWidth) {
          canvas.width = video.videoWidth
          canvas.height = video.videoHeight
          ctx.drawImage(video, 0, 0)
          const code = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height)
          if (code?.data) callback.current(code.data)
        }
        timer.current = setTimeout(tick, 250)
      }
      tick()
    } catch (e) {
      stop()
      setError(e.name === 'NotAllowedError' ? 'Camera permission was denied.' : 'The camera could not be started.')
    }
  }, [stop])

  useEffect(() => stop, [stop])
  return { videoRef, active, error, start, stop }
}
