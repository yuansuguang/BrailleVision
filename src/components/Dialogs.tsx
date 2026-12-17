import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Icon } from './Icon'

export function Dialog({ title, children, onClose, wide = false }: {
  title: string
  children: ReactNode
  onClose: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  return <dialog ref={ref} className={wide ? 'dialog dialog-wide' : 'dialog'} aria-labelledby="dialog-title"
    onCancel={(event) => { event.preventDefault(); onClose() }}
    onClick={(event) => { if (event.target === event.currentTarget) onClose() }}>
    <div className="dialog-body">
      <header className="dialog-heading">
        <h2 id="dialog-title">{title}</h2>
        <button className="icon-button" type="button" onClick={onClose} aria-label="关闭弹窗" autoFocus>
          <Icon name="close" size={20} />
        </button>
      </header>
      {children}
    </div>
  </dialog>
}

export function CameraDialog({ onClose, onPhoto, onUpload }: {
  onClose: () => void
  onPhoto: (photo: File) => void
  onUpload: () => void
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let closed = false
    let stream: MediaStream | undefined
    const preview = video.current!
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
        if (closed) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }
        preview.srcObject = stream
        await preview.play()
      } catch {
        stream?.getTracks().forEach((track) => track.stop())
        if (!closed) setError('无法开启相机。请检查相机权限，或上传一张照片。')
      }
    }
    void start()
    return () => {
      closed = true
      stream?.getTracks().forEach((track) => track.stop())
      preview.srcObject = null
    }
  }, [])

  function capture() {
    const preview = video.current!
    if (!preview.videoWidth || !preview.videoHeight) return
    const canvas = document.createElement('canvas')
    canvas.width = preview.videoWidth
    canvas.height = preview.videoHeight
    const context = canvas.getContext('2d')
    if (!context) {
      setError('相机画面无法保存，请试试上传照片。')
      return
    }
    context.drawImage(preview, 0, 0)
    canvas.toBlob((blob) => {
      if (!video.current) return
      if (blob) onPhoto(new File([blob], '相机照片.jpg', { type: 'image/jpeg' }))
      else setError('相机画面无法保存，请试试上传照片。')
    }, 'image/jpeg', 0.94)
  }

  return <Dialog title="拍摄盲文纸页" onClose={onClose}>
    <video ref={video} className="camera-view" autoPlay muted playsInline onPlaying={() => setReady(true)} />
    <p className={error ? 'camera-error' : 'body-note'} role="status">
      {error || (ready ? '把纸页放平，保持手机或相机与纸面平行。' : '正在开启相机，请允许浏览器访问。')}
    </p>
    <div className="dialog-actions">
      <button type="button" className="button secondary" onClick={onUpload}><Icon name="upload" />上传照片</button>
      <button type="button" className="button primary" disabled={!ready || !!error} onClick={capture}>
        <Icon name="camera" />拍摄
      </button>
    </div>
  </Dialog>
}
