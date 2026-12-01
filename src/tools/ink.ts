export const SHEET_W = 1000
export const SHEET_H = 740
export type Point = [number, number, number, number?]
export type InkTool = 'pen' | 'pencil' | 'eraser'
export type Stroke = { id?: string; tool: InkTool; color: string; size: number; points: Point[] }
export function inkPoint(x: number, y: number, pressure: number, tilt: number): Point {
  const clip = (value: number, max: number) =>
    Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0))
  return [
    Math.round(clip(x, SHEET_W) * 10) / 10,
    Math.round(clip(y, SHEET_H) * 10) / 10,
    Math.round(clip(pressure || 0.5, 1) * 100) / 100,
    Math.round(clip(tilt, 90)),
  ]
}
function width(stroke: Stroke, p: Point) {
  return (
    Math.max(0.3, stroke.size) *
    (stroke.tool === 'eraser' ? 3.5 : 0.35 + 1.2 * p[2]) *
    (stroke.tool === 'pencil' ? 1 + (p[3] || 0) / 120 : 1)
  )
}
export function paintPart(ctx: CanvasRenderingContext2D, stroke: Stroke, from: number) {
  ctx.globalCompositeOperation = stroke.tool === 'eraser' ? 'destination-out' : 'source-over'
  ctx.globalAlpha = stroke.tool === 'pencil' ? 0.62 : 1
  ctx.fillStyle = stroke.color
  ctx.strokeStyle = stroke.color
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (let i = from; i < stroke.points.length; i++) {
    const p = stroke.points[i],
      prior = stroke.points[i - 1]
    if (!p || !Number.isFinite(p[0] + p[1])) continue
    const w = width(stroke, p)
    ctx.beginPath()
    if (!prior) {
      ctx.arc(p[0], p[1], w / 2, 0, Math.PI * 2)
      ctx.fill()
    } else {
      ctx.lineWidth = (w + width(stroke, prior)) / 2
      ctx.moveTo(prior[0], prior[1])
      ctx.lineTo(p[0], p[1])
      ctx.stroke()
    }
  }
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
}
export function drawPaper(ctx: CanvasRenderingContext2D, grid: boolean) {
  ctx.fillStyle = '#fffefa'
  ctx.fillRect(0, 0, SHEET_W, SHEET_H)
  if (!grid) return
  ctx.lineWidth = 1
  ctx.strokeStyle = '#d6ded6'
  ctx.beginPath()
  for (let x = 0; x < SHEET_W; x += 25) {
    ctx.moveTo(x, 0)
    ctx.lineTo(x, SHEET_H)
  }
  for (let y = 0; y < SHEET_H; y += 25) {
    ctx.moveTo(0, y)
    ctx.lineTo(SHEET_W, y)
  }
  ctx.stroke()
}

// Older sheets stored vectors without stroke IDs. Assign repeatable IDs on the
// first edit so every tab refers to the same legacy strokes.
export function identifyStrokes(strokes: Stroke[]): Stroke[] {
  return strokes.map((stroke, index) => (stroke.id ? stroke : { ...stroke, id: 'legacy-' + index }))
}
export type InkChange = { remove: string[]; append: Stroke[] }
export function applyInkChanges(current: Stroke[], changes: InkChange[]): Stroke[] {
  const byId = new Map(identifyStrokes(current).map((s) => [s.id!, s]))
  for (const change of changes) {
    for (const id of change.remove) byId.delete(id)
    for (const stroke of change.append) byId.set(stroke.id!, stroke)
  }
  return [...byId.values()]
}
