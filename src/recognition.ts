export const models = [
  { id: 'yolo', label: 'YOLOv8s 基线' },
  { id: 'vlm-zero-shot', label: 'Qwen 零样本' },
  { id: 'vlm-lora', label: 'Qwen LoRA 微调' },
] as const

export type ModelId = (typeof models)[number]['id']

export interface CharacterBox {
  x: number
  y: number
  width: number
  height: number
  label: string
  line: number
  needsReview?: boolean
  confidence?: number
}

export interface LineReview {
  line: number
  message: string
}

export interface RecognitionResult {
  text: string
  boxes: CharacterBox[]
  reviews: LineReview[]
  retake?: string
}

export const endpoint = import.meta.env.VITE_RECOGNITION_URL?.trim()
export const maxFileSize = 15 * 1024 * 1024
export const imageFormats = 'image/jpeg,image/png,image/webp'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isFraction(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= 1
}

function parseResult(data: unknown): RecognitionResult {
  if (!isRecord(data) || typeof data.text !== 'string') {
    throw new Error('模型返回的结果格式有误，请重试。')
  }
  if (!data.text.trim()) {
    const advice = typeof data.retake === 'string' && data.retake.trim()
    throw new Error(advice || '没有识读到盲文。请用侧光照亮凸点，拍清楚后再试。')
  }

  const lineCount = data.text.split(/\r\n|\n|\r/).length
  function isLine(value: unknown): value is number {
    return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < lineCount
  }
  const boxes = Array.isArray(data.boxes) ? data.boxes.filter((box): box is CharacterBox =>
    isRecord(box) && typeof box.label === 'string' && isLine(box.line) &&
    isFraction(box.x) && isFraction(box.y) && isFraction(box.width) && isFraction(box.height) &&
    box.width > 0 && box.height > 0 && box.x + box.width <= 1.00001 && box.y + box.height <= 1.00001,
  ) : []
  const reviews = Array.isArray(data.reviews) ? data.reviews.filter((review): review is LineReview =>
    isRecord(review) && isLine(review.line) && typeof review.message === 'string' && !!review.message.trim(),
  ) : []
  return {
    text: data.text,
    boxes,
    reviews,
    retake: typeof data.retake === 'string' && data.retake.trim() ? data.retake : undefined,
  }
}

export async function recognize(file: File, model: ModelId, signal: AbortSignal) {
  if (!endpoint) throw new Error('演示模式下可以预览照片，请使用下方示例体验转写。')

  const body = new FormData()
  body.append('image', file)
  body.append('model', model)
  const timeout = AbortSignal.timeout(60_000)
  let response: Response
  try {
    response = await fetch(endpoint, { method: 'POST', body, signal: AbortSignal.any([signal, timeout]) })
  } catch (error) {
    if (signal.aborted) throw error
    if (timeout.aborted) throw new Error('识读超时，请稍后重试。')
    throw new Error('暂时无法连接识读服务。请检查网络后重试。')
  }
  if (!response.ok) {
    if (response.status === 503 || response.status === 422) {
      const error = await response.json().catch(() => null)
      if (isRecord(error) && typeof error.detail === 'string' && error.detail.trim()) {
        throw new Error(error.detail)
      }
    }
    const message = response.status === 413 ? '图片超出服务大小限制，请缩小后重试。'
      : response.status === 422 ? '服务无法读取这张照片，请换一张清晰的盲文照片。'
        : '识读服务暂时无法处理这张照片，请稍后重试。'
    throw new Error(message)
  }
  let data: unknown
  try {
    data = await response.json()
  } catch {
    if (timeout.aborted) throw new Error('识读超时，请稍后重试。')
    throw new Error('模型返回的结果格式有误，请重试。')
  }
  return parseResult(data)
}
