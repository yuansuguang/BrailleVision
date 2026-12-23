import { useRef, useState, type CSSProperties, type DragEvent } from 'react'
import type { ExampleId } from '../examples'
import type { CharacterBox } from '../recognition'
import { Icon } from './Icon'

export interface Photo {
  url: string
  name: string
  ratio: number
  example?: ExampleId
  file?: File
}

export function ImageFrame({ photo, boxes, activeLine, showBoxes }: {
  photo: Photo
  boxes: CharacterBox[]
  activeLine: number | null
  showBoxes: boolean
}) {
  return <div className="photo-frame" style={{ '--photo-ratio': photo.ratio } as CSSProperties}>
    <img src={photo.url} alt={photo.example ? `合成的英文盲文纸页，${photo.example === 'clear' ? '光照均匀' : '右侧有阴影'}` : '用于识读的盲文纸页'} draggable={false} />
    <div className="photo-boxes" aria-hidden="true">
      {boxes.map((box, index) => (showBoxes || box.line === activeLine) && (
        <span className={`character-box${box.line === activeLine ? ' is-active' : ''}${box.needsReview === true ? ' needs-review' : ''}`}
          key={index} style={{
            left: `${box.x * 100}%`, top: `${box.y * 100}%`,
            width: `${box.width * 100}%`, height: `${box.height * 100}%`,
          }}>{box.line === activeLine && showBoxes ? box.label : null}</span>
      ))}
    </div>
  </div>
}

export function PreviewPanel({ photo, boxes, activeLine, onFile, onUpload, onCamera, onZoom }: {
  photo: Photo | null
  boxes: CharacterBox[]
  activeLine: number | null
  onFile: (file: File) => void
  onUpload: () => void
  onCamera: () => void
  onZoom: (showBoxes: boolean) => void
}) {
  const [showBoxes, setShowBoxes] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)

  function enter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (!event.dataTransfer.types.includes('Files')) return
    dragDepth.current += 1
    setDragging(true)
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    const file = event.dataTransfer.files[0]
    if (file) onFile(file)
  }

  return <section className="panel preview-panel" aria-labelledby="photo-heading">
    <div className="panel-heading">
      <h2 id="photo-heading"><Icon name="image" />原图预览</h2>
      <label className="toggle-label">
        <input type="checkbox" role="switch" checked={showBoxes && boxes.length > 0}
          disabled={boxes.length === 0} onChange={(event) => setShowBoxes(event.target.checked)} />
        <span className="toggle-track" aria-hidden="true" />
        字符框
      </label>
    </div>
    <div className={`preview-stage${dragging ? ' is-dragging' : ''}${photo ? '' : ' is-empty'}${photo?.example ? ' is-example' : ''}`}
      onDragEnter={enter} onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        event.preventDefault()
        dragDepth.current = Math.max(0, dragDepth.current - 1)
        if (!dragDepth.current) setDragging(false)
      }} onDrop={drop}>
      {photo ? <>
        <ImageFrame photo={photo} boxes={boxes} activeLine={activeLine} showBoxes={showBoxes} />
        {photo.example && <span className="photo-label"><span />合成示例</span>}
        <button type="button" className="icon-button zoom-button" onClick={() => onZoom(showBoxes)} aria-label="放大原图">
          <Icon name="expand" />
        </button>
      </> : <button type="button" className="empty-photo" onClick={onUpload}>
        <span className="empty-icon"><Icon name="image" size={26} /></span>
        <strong>上传或拖入盲文照片</strong>
        <span>也可以从下方选择一张示例</span>
      </button>}
      {dragging && <div className="drop-message"><Icon name="upload" />松开即可载入照片</div>}
    </div>
    <div className="source-actions">
      <div className="button-group">
        <button type="button" className="button primary" onClick={onCamera}><Icon name="camera" />拍照</button>
        <button type="button" className="button secondary" onClick={onUpload}><Icon name="upload" />上传图片</button>
      </div>
      <span className="file-note">{photo?.file ? <span title={photo.name}>{photo.name}</span> : 'JPG / PNG / WebP，最大 15 MB'}</span>
    </div>
  </section>
}
