import { useEffect, useRef, useState } from 'react'
import { CameraDialog, Dialog } from './components/Dialogs'
import { BrandMark, Icon } from './components/Icon'
import { ImageFrame, PreviewPanel, type Photo } from './components/PreviewPanel'
import { ResultPanel, type ResultState } from './components/ResultPanel'
import { exampleImage, exampleResult, examples, type ExampleId } from './examples'
import { endpoint, imageFormats, maxFileSize, recognize, type ModelId } from './recognition'

const firstModel: ModelId = 'yolo'
const initialMessage = '拍照或上传一张盲文纸页，转写结果会显示在这里。'
const demoMessage = '照片已载入。请使用下方示例体验转写和原图核对。'

function samplePhoto(id: ExampleId): Photo {
  return {
    url: exampleImage(id), example: id, ratio: 1200 / 640,
    name: examples.find((sample) => sample.id === id)!.title,
  }
}

export function App() {
  const [photo, setPhoto] = useState<Photo | null>(() => endpoint ? null : samplePhoto('clear'))
  const [model, setModel] = useState<ModelId>(firstModel)
  const currentModel = useRef<ModelId>(firstModel)
  const [result, setResult] = useState<ResultState>(() => endpoint
    ? { kind: 'idle', message: initialMessage }
    : { kind: 'success', data: exampleResult('clear', firstModel), demo: true })
  const [fileError, setFileError] = useState('')
  const [activeLine, setActiveLine] = useState<number | null>(null)
  const [dialog, setDialog] = useState<'guide' | 'zoom' | 'camera' | null>(null)
  const [zoomBoxes, setZoomBoxes] = useState(false)
  const upload = useRef<HTMLInputElement>(null)
  const nativeCamera = useRef<HTMLInputElement>(null)
  const job = useRef<AbortController | null>(null)
  const selection = useRef(0)
  const objectUrl = useRef<string | null>(null)
  const boxes = result.kind === 'success' ? result.data.boxes : []

  useEffect(() => () => {
    selection.current++
    job.current?.abort()
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
  }, [])

  async function run(source: Photo, selectedModel: ModelId) {
    job.current?.abort()
    setActiveLine(null)
    if (!endpoint && !source.example) {
      setResult({ kind: 'idle', message: demoMessage })
      return
    }
    const controller = new AbortController()
    job.current = controller
    const { signal } = controller
    setResult({ kind: 'loading' })
    try {
      if (!endpoint && source.example) {
        await new Promise<void>((resolve) => {
          const timer = window.setTimeout(resolve, 360)
          signal.addEventListener('abort', () => { window.clearTimeout(timer); resolve() }, { once: true })
        })
        if (!signal.aborted) {
          setResult({ kind: 'success', data: exampleResult(source.example, selectedModel), demo: true })
        }
        return
      }

      let file = source.file
      if (!file) {
        const image = await fetch(source.url, { signal })
        if (!image.ok) throw new Error('示例图片无法载入，请刷新后重试。')
        file = new File([await image.blob()], `${source.example}.webp`, { type: 'image/webp' })
      }
      const data = await recognize(file, selectedModel, signal)
      if (!signal.aborted) setResult({ kind: 'success', data, demo: false })
    } catch (error) {
      if (!signal.aborted) setResult({
        kind: 'error', message: error instanceof Error ? error.message : '请确认照片清晰后再试。',
      })
    }
  }

  function selectExample(id: ExampleId) {
    selection.current++
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = null
    setFileError('')
    const source = samplePhoto(id)
    setPhoto(source)
    void run(source, currentModel.current)
  }

  async function selectFile(file: File) {
    const ticket = ++selection.current
    setFileError('')
    if (!imageFormats.split(',').includes(file.type) && (file.type || !/\.(jpe?g|png|webp)$/i.test(file.name))) {
      setFileError('请选择 JPG、PNG 或 WebP 图片。')
      return
    }
    if (file.size > maxFileSize) {
      setFileError('图片超过 15 MB，请缩小后重新上传。')
      return
    }
    const url = URL.createObjectURL(file)
    const image = new Image()
    image.src = url
    try {
      await image.decode()
    } catch {
      URL.revokeObjectURL(url)
      if (ticket === selection.current) setFileError('无法打开这张图片，请换一张照片。')
      return
    }
    if (ticket !== selection.current) {
      URL.revokeObjectURL(url)
      return
    }
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current)
    objectUrl.current = url
    const source = { url, name: file.name, ratio: image.naturalWidth / image.naturalHeight, file }
    setPhoto(source)
    void run(source, currentModel.current)
  }

  function changeModel(next: ModelId) {
    if (next === currentModel.current) return
    currentModel.current = next
    setModel(next)
    if (photo) void run(photo, next)
  }

  function openCamera() {
    if (typeof navigator.mediaDevices?.getUserMedia === 'function') setDialog('camera')
    else nativeCamera.current?.click()
  }

  function fileInput(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (file) void selectFile(file)
  }

  return <>
    <a className="skip-link" href="#workspace">跳到识读工作台</a>
    <header className="site-header">
      <div className="shell header-inner">
        <a href="#top" className="brand" aria-label="BrailleVision 首页">
          <BrandMark /><span>Braille<span className="brand-second">Vision</span></span>
        </a>
        <nav className="main-nav" aria-label="主导航">
          <a className="nav-current" href="#workspace" aria-current="page">识读工作台</a>
          <button type="button" onClick={() => setDialog('guide')}>拍摄指南</button>
        </nav>
        <span className="mode-indicator"><i />{endpoint ? '模型接口模式' : '演示模式'}</span>
      </div>
    </header>

    <main className="shell" id="top">
      <section className="intro" aria-labelledby="page-title">
        <div>
          <p className="eyebrow"><span aria-hidden="true" />纸质英文盲文</p>
          <h1 id="page-title">拍照识读盲文</h1>
          <p className="intro-description">拍摄或上传一张盲文纸页，<br className="mobile-break" />对照原图逐行核对转写结果。</p>
        </div>
        <div className="braille-motif" aria-hidden="true">
          {['1345', '1245', '135', '245', '1', '1235', '125', '145'].map((dots, i) =>
            <span className="motif-cell" key={i}>{['1', '2', '3', '4', '5', '6'].map((dot) =>
              <i className={dots.includes(dot) ? 'is-raised' : ''} key={dot} />)}</span>)}
        </div>
      </section>

      <div id="workspace" className="workspace" tabIndex={-1}>
        <input type="file" ref={upload} accept={imageFormats} hidden onChange={(event) => fileInput(event.currentTarget)} />
        <input type="file" ref={nativeCamera} accept="image/*" capture="environment" hidden
          onChange={(event) => fileInput(event.currentTarget)} />
        {fileError && <div className="file-error" role="alert"><Icon name="warning" />{fileError}
          <button type="button" className="icon-button" aria-label="关闭图片提示" onClick={() => setFileError('')}><Icon name="close" /></button>
        </div>}
        <PreviewPanel photo={photo} boxes={boxes} activeLine={activeLine}
          onFile={(file) => void selectFile(file)} onUpload={() => upload.current?.click()} onCamera={openCamera}
          onZoom={(value) => { setZoomBoxes(value); setDialog('zoom') }} />
        <ResultPanel state={result} model={model} onModel={changeModel} activeLine={activeLine} onLine={setActiveLine}
          onRetry={() => { if (photo) void run(photo, currentModel.current) }} />
      </div>

      <section className="resources" aria-labelledby="examples-heading">
        <div className="example-picker">
          <div className="example-intro">
            <h2 id="examples-heading">试用示例</h2>
            <p>选一张纸页开始识读</p>
          </div>
          <div className="example-options">
            {examples.map((sample) => {
              const selected = sample.id === photo?.example
              return <button type="button" className="example-button" key={sample.id} aria-pressed={selected}
                onClick={() => selectExample(sample.id)}>
                <img src={exampleImage(sample.id)} alt="" width="68" height="46" />
                <span className="example-copy"><strong>{sample.title}</strong><span>{sample.detail}</span></span>
                <span className="example-state"><Icon name={selected ? 'check' : 'arrow'} size={15} /></span>
              </button>
            })}
          </div>
        </div>
        <button type="button" className="quick-tip" onClick={() => setDialog('guide')}>
          <span className="tip-icon"><Icon name="sun" size={21} /></span>
          <span><strong>用侧光照出凸点</strong><span>纸面放平，让光从一侧照过来。</span></span>
          <Icon name="arrow" size={16} />
        </button>
      </section>

      <footer className="footer">
        <span><strong>BrailleVision</strong><span className="footer-divider" />深度学习基础与应用课程项目</span>
        <span>支持单栏、非缩写英文盲文（UEB）</span>
      </footer>
    </main>

    {dialog === 'guide' && <Dialog title="怎么拍更清楚" onClose={() => setDialog(null)}>
      <ol className="guide-list">
        <li><strong>单页放平</strong><p>选纸张正面，拍入完整的一栏盲文，留出四周边缘。</p></li>
        <li><strong>从侧面打光</strong><p>把灯放在纸张一侧，利用浅阴影显出凸点。避开手或手机投下的阴影。</p></li>
        <li><strong>对准纸面再拍</strong><p>保持相机与纸面平行，等凸点对焦后再按快门。发现漏行或问号时，先对照原图，必要时重拍。</p></li>
      </ol>
      <div className="dialog-actions"><button type="button" className="button primary" onClick={() => setDialog(null)}>返回工作台</button></div>
    </Dialog>}
    {dialog === 'zoom' && photo && <Dialog title={photo.name} wide onClose={() => setDialog(null)}>
      <div className="zoom-stage"><ImageFrame photo={photo} boxes={boxes} activeLine={activeLine} showBoxes={zoomBoxes} /></div>
    </Dialog>}
    {dialog === 'camera' && <CameraDialog onClose={() => setDialog(null)}
      onPhoto={(file) => { setDialog(null); void selectFile(file) }}
      onUpload={() => { setDialog(null); upload.current?.click() }} />}
  </>
}
