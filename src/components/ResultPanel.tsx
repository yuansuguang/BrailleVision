import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { models, type ModelId, type RecognitionResult } from '../recognition'
import { Icon } from './Icon'

export type ResultState =
  | { kind: 'idle'; message: string }
  | { kind: 'loading' }
  | { kind: 'error'; message: string }
  | { kind: 'success'; data: RecognitionResult; demo: boolean }

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const focused = document.activeElement
    const field = document.createElement('textarea')
    field.className = 'clipboard-field'
    field.value = text
    field.readOnly = true
    document.body.append(field)
    try {
      field.select()
      if (!document.execCommand('copy')) throw new Error('clipboard unavailable')
    } finally {
      field.remove()
      if (focused instanceof HTMLElement) focused.focus()
    }
  }
}

export function ResultPanel({ state, model, onModel, activeLine, onLine, onRetry }: {
  state: ResultState
  model: ModelId
  onModel: (model: ModelId) => void
  activeLine: number | null
  onLine: (line: number | null) => void
  onRetry: () => void
}) {
  const [edited, setEdited] = useState<string | null>(null)
  const [editing, setEditing] = useState(false)
  const [viewRevision, setViewRevision] = useState(false)
  const [feedback, setFeedback] = useState('')
  const editor = useRef<HTMLTextAreaElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const copyRun = useRef(0)
  const result = state.kind === 'success' ? state.data : null
  const usingEdits = editing || (viewRevision && edited !== null)
  const output = usingEdits ? edited ?? result?.text : result?.text
  const lines = result?.text.split(/\r\n|\n|\r/) ?? []
  const reviewCount = new Set(result?.reviews.map((review) => review.line)).size

  useLayoutEffect(() => {
    copyRun.current++
    setEdited(null)
    setEditing(false)
    setViewRevision(false)
    setFeedback('')
  }, [result])

  useEffect(() => {
    if (editing) editor.current?.focus()
  }, [editing])

  useEffect(() => {
    if (!feedback) return
    const timer = window.setTimeout(() => setFeedback(''), 2600)
    return () => window.clearTimeout(timer)
  }, [feedback])

  async function copy() {
    if (!output?.trim()) return
    const run = ++copyRun.current
    setFeedback('')
    try {
      await copyText(output)
      if (run === copyRun.current) setFeedback('已复制')
    } catch {
      if (run === copyRun.current) setFeedback('复制失败，请手动选中文本。')
    }
  }

  function toggleEditor() {
    setFeedback('')
    setEditing(!editing)
    setViewRevision(true)
    if (editing) editButton.current?.focus()
  }

  function resultBody(): ReactNode {
    if (state.kind === 'loading') return <div className="skeleton" aria-hidden="true"><i /><i /><i /></div>
    if (state.kind === 'error') return <div className="result-placeholder is-error" role="alert">
      <span className="empty-icon"><Icon name="warning" size={22} /></span>
      <strong>这张照片暂时无法转写</strong>
      <p>{state.message}</p>
      <button className="button secondary" type="button" onClick={onRetry}>重试识读</button>
    </div>
    if (!result) return <div className="result-placeholder">
      <span className="empty-icon"><Icon name="text" size={22} /></span>
      <strong>等待转写</strong>
      <p>{state.kind === 'idle' && state.message}</p>
    </div>
    if (editing) return <>
      <textarea ref={editor} aria-label="修订转写文本" className="transcript-editor" lang="en"
        spellCheck={false} value={output} onChange={(event) => setEdited(event.target.value)} />
      <p className="editor-note">修订仅用于核对，原始转写会保留。</p>
    </>
    if (usingEdits) return <pre className="edited-text" lang="en">{edited || '空文本'}</pre>
    return <ol className="transcript-lines">
      {lines.map((line, index) => {
        const flagged = result.reviews.some((review) => review.line === index)
        const highlighted = activeLine === index
        const canLocate = result.boxes.some((box) => box.line === index)
        const content = <>
          <span className="line-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
          <span className="line-text" lang="en">{line.split(/(\?)/).map((part, i) => part === '?'
            ? <mark key={i}>?</mark> : part)}</span>
          {flagged && <span className="line-warning" role="img" aria-label="待复核"><Icon name="warning" size={16} /></span>}
        </>
        return <li key={index}>
          {canLocate ? <button type="button" className="transcript-line" aria-pressed={highlighted}
            title={`在原图定位第 ${index + 1} 行`} onClick={() => onLine(highlighted ? null : index)}>{content}</button>
            : <div className="transcript-line">{content}</div>}
        </li>
      })}
    </ol>
  }

  return <section className="panel result-panel" aria-labelledby="result-heading">
    <div className="panel-heading">
      <h2 id="result-heading"><Icon name="text" />转写结果</h2>
      <div className="model-select">
        <select aria-label="识读模型" value={model} onChange={(event) => onModel(event.target.value as ModelId)}>
          {models.map((item) => <option value={item.id} key={item.id}>{item.label}</option>)}
        </select>
        <Icon name="chevron" size={13} />
      </div>
    </div>
    <div className="result-content" aria-busy={state.kind === 'loading'}>
      {result && <div className="transcript-heading">
        <span>{usingEdits ? '修订文本' : state.kind === 'success' && state.demo ? '示例转写' : '原始转写'}</span>
        {edited !== null && !editing
          ? <button type="button" className="text-button" onClick={() => {
            setFeedback('')
            setViewRevision(!viewRevision)
          }}>{viewRevision ? '查看原始转写' : '查看修订文本'}</button>
          : <span>{!usingEdits && `${lines.length} 行`}</span>}
      </div>}
      {resultBody()}
      {result && !usingEdits && <div className={reviewCount || result.retake ? 'review-note needs-review' : 'review-note'}>
        <Icon name={reviewCount || result.retake ? 'warning' : 'check'} size={17} />
        <div>{reviewCount || result.retake ? <>
          {result.reviews.map((review, index) => <p key={index}>{review.message}</p>)}
          {result.retake && <p>{result.retake}</p>}
        </> : model !== 'vlm-zero-shot' && <p>可对照原图核对每一行。</p>}
          {model === 'vlm-zero-shot' && <p>零样本模型可能补写原图中没有的内容，请逐行核对。</p>}
        </div>
      </div>}
    </div>
    <div className="result-actions">
      <div className="button-group">
        <button type="button" className="button primary" disabled={!output?.trim()} onClick={() => void copy()}>
          <Icon name={feedback === '已复制' ? 'check' : 'copy'} />
          {feedback === '已复制' ? '已复制' : '复制文本'}
        </button>
        <button ref={editButton} type="button" className="button secondary" disabled={!result}
          onClick={toggleEditor}><Icon name={editing ? 'check' : 'edit'} />{editing ? '完成修订' : '修订'}</button>
      </div>
      <span className="sr-only" role="status">{feedback || (state.kind === 'loading' ? '正在识读照片' :
        result ? `转写完成，共 ${lines.length} 行${reviewCount ? `，${reviewCount} 行待复核` : ''}` : '')}</span>
      {feedback && feedback !== '已复制' && <span className="copy-feedback">{feedback}</span>}
    </div>
  </section>
}
