import type { CharacterBox, ModelId, RecognitionResult } from './recognition'

export const examples = [
  { id: 'clear', title: '清晰页', detail: '侧光均匀，凸点清楚' },
  { id: 'shadow', title: '阴影页', detail: '右侧有阴影，需复核' },
] as const

export type ExampleId = (typeof examples)[number]['id']
export const exampleImage = (id: ExampleId) => `${import.meta.env.BASE_URL}examples/${id}.webp`

const original = ['the garden is quiet', 'light falls on the leaves', 'we read together']

export function exampleResult(id: ExampleId, model: ModelId): RecognitionResult {
  const lines = [...original]
  if (id === 'shadow') lines[1] = 'light falls on the lea?es'
  const boxes: CharacterBox[] = []
  if (model === 'yolo') {
    lines.forEach((line, row) => {
      Array.from(line).forEach((label, column) => {
        if (label === ' ') return
        boxes.push({
          x: (262 + 26 * column) / 1200, y: (201 + 106 * row) / 640,
          width: 24 / 1200, height: 36 / 640, label, line: row,
        })
      })
    })
  }
  return {
    text: lines.join('\n'),
    boxes,
    reviews: id === 'shadow' ? [{ line: 1, message: '第 2 行尾部的凸点被阴影覆盖，请对照原图。' }] : [],
    retake: id === 'shadow' ? '重拍时从纸张另一侧补光，让右侧凸点更清楚。' : undefined,
  }
}
