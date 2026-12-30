import { icon } from './ui.js'

export function setupCanvas(canvas) {
  const viewport = canvas.querySelector('.viewport')
  const flow = canvas.querySelector('.flow')
  const tools = document.createElement('div')
  tools.className = 'zoom'
  tools.innerHTML = `
    <button class="icon" aria-label="Zoom out" title="Zoom out">${icon('minus')}</button>
    <button class="icon scale" aria-label="Reset zoom" title="Reset zoom"></button>
    <button class="icon" aria-label="Zoom in" title="Zoom in">${icon('plus')}</button>
    <button class="icon" aria-label="Fit workflow" title="Fit workflow">${icon('fit')}</button>`
  canvas.append(tools)
  const [out, reset, zoomIn, fit] = tools.children
  let zoom = 1

  function resize(value) {
    const center = (viewport.scrollLeft + viewport.clientWidth / 2) / zoom
    const middle = (viewport.scrollTop + viewport.clientHeight / 2) / zoom
    zoom = value
    flow.style.zoom = zoom
    reset.textContent = Math.round(zoom * 100) + '%'
    out.disabled = zoom <= 0.25
    zoomIn.disabled = zoom >= 1.5
    viewport.scrollLeft = center * zoom - viewport.clientWidth / 2
    viewport.scrollTop = middle * zoom - viewport.clientHeight / 2
    flow.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  out.onclick = () => resize(Math.max(0.25, zoom - 0.1))
  reset.onclick = () => resize(1)
  zoomIn.onclick = () => resize(Math.min(1.5, zoom + 0.1))
  fit.onclick = () => resize(Math.min(1, (viewport.clientWidth - 3) / flow.offsetWidth,
    (viewport.clientHeight - 3) / flow.offsetHeight))
  resize(1)

  // Keep native touch scrolling. Dragging the background pans with a mouse.
  let drag
  viewport.onpointerdown = event => {
    if (event.pointerType !== 'mouse' || event.button || event.target.closest('button,[data-item]')) return
    drag = { x: event.clientX, y: event.clientY, left: viewport.scrollLeft, top: viewport.scrollTop }
    viewport.setPointerCapture(event.pointerId)
  }
  viewport.onpointermove = event => {
    if (!drag || !viewport.hasPointerCapture(event.pointerId)) return
    viewport.scrollLeft = drag.left + drag.x - event.clientX
    viewport.scrollTop = drag.top + drag.y - event.clientY
  }
  viewport.onclick = event => {
    if (drag && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 4) event.stopPropagation()
    drag = null
  }
  viewport.onpointercancel = () => { drag = null }
}
