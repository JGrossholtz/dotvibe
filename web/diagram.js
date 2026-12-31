import { escape, icon } from './ui.js'

const symbols = ['list', 'code', 'search', 'check', 'layers', 'document']
const width = 232
const height = 162
const gap = 182
const laneHeight = 86

export function stepIcon(index) {
  return symbols[index % symbols.length]
}

// Keep the first link between neighbors straight. Route other links above
// the cards and returns below them, reusing lanes for disjoint intervals.
function links(nodes, exits) {
  const straight = new Set()
  const above = []
  const below = []
  const routes = []
  for (const exit of exits) {
    const from = nodes.get(exit.source)
    const to = nodes.get(exit.target)
    if (!to) continue
    const route = { exit, from, to, side: 0 }
    routes.push(route)
    if (to.index === from.index + 1 && !straight.has(from)) {
      straight.add(from)
      continue
    }
    const lanes = from.index < to.index ? above : below
    const left = Math.min(from.index, to.index)
    const right = Math.max(from.index, to.index)
    let lane = lanes.findIndex(ranges => ranges.every(([a, b]) => right < a || left > b))
    if (lane === -1) lane = lanes.push([]) - 1
    lanes[lane].push([left, right])
    route.side = lanes === above ? -1 : 1
    route.lane = lane
  }
  return { routes, above: above.length, below: below.length }
}

function wire({ from, to, side, lane }, center, iconSpace) {
  if (!side) {
    const start = from.x + width / 2
    const end = to.x - to.w / 2
    return { x: (start + end) / 2, y: center - 10, path: `M${start} ${center} H${end}`, tipX: end, angle: 0 }
  }
  const direction = from.index < to.index ? 1 : -1
  const offset = from === to ? 94 : 36 + lane * 12 % 60
  const start = from.x + direction * offset
  const end = to.x - direction * Math.min(offset, to.w / 2 - 12)
  const y = center + side * (height / 2 + laneHeight * (lane + 0.5)) - (side < 0 ? iconSpace : 0)
  const path = `M${start} ${center + side * height / 2} V${y} H${end} V${center + side * to.h / 2}`
  return { x: (start + end) / 2, y, path, tipX: end, angle: -side * 90 }
}

function place(element, x, y) {
  element.style.left = x + 'px'
  element.style.top = y + 'px'
}

export function drawDiagram(flow, steps, graph, selected, markers) {
  const nodes = new Map()
  const diagram = document.createElement('div')
  diagram.className = 'diagram'
  const hasEnd = graph.transitions.some(exit => exit.target === 'end')
  let iconSpace = 0
  for (const [index, step] of steps.entries()) {
    const items = markers(step)
    if (items.icons.length) iconSpace = 46
    nodes.set(step.id, { index, x: index * (width + gap) + width / 2, w: width, h: height, items })
  }
  if (hasEnd) nodes.set('end', { index: steps.length, x: steps.length * (width + gap) + 35, w: 70, h: 36 })
  const { routes, above, below } = links(nodes, graph.transitions)
  const center = above * laneHeight + iconSpace + height / 2
  diagram.style.width = (steps.length * (width + gap) + (hasEnd ? 70 : -gap)) + 'px'
  diagram.style.height = (height + iconSpace + (above + below) * laneHeight) + 'px'

  const wires = []
  for (const route of routes) {
    const { exit, to, side } = route
    const { x, y, path, tipX, angle } = wire(route, center, iconSpace)
    const tipY = center + side * to.h / 2
    const active = selected === exit.id
    wires.push(`<g data-item="${exit.id}" class="${active ? 'active' : ''}">
      <path d="${path}" class="hit"/><path d="${path}" class="line"/>
      <path transform="translate(${tipX} ${tipY}) rotate(${angle})" d="M0 0 -9 -5 -9 5Z" fill="currentColor"/></g>`)
    const label = document.createElement('button')
    label.className = 'edge' + (side ? ' branch' : '')
    label.dataset.item = exit.id
    label.title = exit.condition || 'Set condition'
    label.setAttribute('aria-label', 'Transition: ' + label.title)
    label.setAttribute('aria-pressed', active)
    label.innerHTML = `<span>${escape(label.title)}</span>`
    place(label, x, y)
    diagram.append(label)
  }
  diagram.insertAdjacentHTML('afterbegin', `<svg class="wires" aria-hidden="true">${wires.join('')}</svg>`)
  for (const [index, step] of steps.entries()) {
    const { x, items } = nodes.get(step.id)
    const left = x - width / 2
    const top = center - height / 2
    if (items.icons.length) {
      const row = document.createElement('div')
      row.className = 'step-icons'
      row.dataset.step = step.id
      row.append(...items.icons)
      place(row, left, top - iconSpace)
      diagram.append(row)
    }
    const card = document.createElement('button')
    const title = step.title || 'Untitled step'
    card.className = 'step tint-' + (index % symbols.length)
    card.dataset.item = step.id
    card.setAttribute('aria-label', `Step ${index + 1}: ${title}`)
    card.setAttribute('aria-pressed', step.id === selected)
    card.innerHTML = `<span class="card-top">
      <span class="symbol">${icon(stepIcon(index), 19)}</span>
      <span class="step-number">Step ${String(index + 1).padStart(2, '0')}</span>
      ${graph.entry === step.id ? '<span class="entry">Start</span>' : ''}
      </span><strong>${escape(title)}</strong>
      <span class="preview">${escape(step.prompt || 'Add instructions for this step')}</span>`
    card.append(...items.card.filter(Boolean))
    place(card, left, top)
    diagram.append(card)
  }
  if (hasEnd) {
    diagram.insertAdjacentHTML('beforeend', `<span class="end">${icon('flag', 15)}End</span>`)
    place(diagram.lastElementChild, nodes.get('end').x - 35, center - 18)
  }
  flow.replaceChildren(diagram)
}
