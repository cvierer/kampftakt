/**
 * Mod-Zonen: reine Geometrie ohne Owlbear-Abfragen.
 * Unterstützt Kreis und Rechteck, auch gedreht und skaliert.
 */

/** Owlbear: Rechteck ab linker oberer Ecke, Kreis um `position`. */
export function isZoneShape(item) {
  return (
    item?.type === 'SHAPE' &&
    (item.shapeType === 'CIRCLE' || item.shapeType === 'RECTANGLE')
  )
}

/**
 * @param {{ x: number, y: number }} point Szenenkoordinaten
 * @param {any} shape Owlbear-Shape
 * @returns {boolean}
 */
export function isPointInZone(point, shape) {
  if (!isZoneShape(shape)) return false
  const sx = Number(shape.scale?.x ?? 1)
  const sy = Number(shape.scale?.y ?? 1)
  if (!sx || !sy) return false
  const rad = (-(Number(shape.rotation) || 0) * Math.PI) / 180
  const dx = point.x - shape.position.x
  const dy = point.y - shape.position.y
  /* In das ungedrehte, unskalierte System der Form zurückrechnen. */
  const x = (dx * Math.cos(rad) - dy * Math.sin(rad)) / sx
  const y = (dx * Math.sin(rad) + dy * Math.cos(rad)) / sy
  const w = Number(shape.width) || 0
  const h = Number(shape.height) || 0
  if (w <= 0 || h <= 0) return false
  if (shape.shapeType === 'RECTANGLE') return x >= 0 && x <= w && y >= 0 && y <= h
  return (x / (w / 2)) ** 2 + (y / (h / 2)) ** 2 <= 1
}
