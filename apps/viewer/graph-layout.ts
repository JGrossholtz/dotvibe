import type { Graph, Position } from '../../packages/core/workflow-graph.js';

export const width = 186, height = 88;
export type Exit = { from: string; outcome: string; to: string };

export function openPosition(layout: Graph['layout']): Position {
  const occupied = Object.values(layout);
  const rows = [...new Set(occupied.map(p => p[1]))].sort((a, b) => a - b);
  for (let i = 0; ; i++) {
    const row = Math.floor(i / 4), x = 22 + (i % 4) * 292;
    const y = rows[row] ?? (rows.at(-1) ?? 30) + (row - rows.length + 1) * 195;
    if (!occupied.some(([a, b]) => Math.abs(x - a) < width + 60 && Math.abs(y - b) < height + 60)) return [x, y];
  }
}

export function connections(graph: Graph): Exit[] {
  return graph.stages.flatMap(stage => Object.entries(stage.transitions ?? {})
    .map(([outcome, to]) => ({ from: stage.id, outcome, to })));
}

// An exit's identity comes from its source and outcome. Geometry never selects a destination.
export function paths(graph: Graph) {
  const edges = connections(graph);
  const positions = Object.entries(graph.layout);
  const ports: Position[] = [], rails: { left: number; right: number; y: number }[] = [];
  function port(x: number, y: number, preferred: number) {
    const offsets = [preferred, 0, -22, 22, -44, 44, -68, 68].sort((a, b) => Math.abs(a - preferred) - Math.abs(b - preferred));
    const at = x + width / 2;
    const value = at + (offsets.find(n => !ports.some(([a, b]) => b === y && Math.abs(a - at - n) < 14)) ?? preferred);
    ports.push([value, y]);
    return value;
  }
  function freeRail(x1: number, x2: number, mid: number, min: number, max: number) {
    const left = Math.min(x1, x2), right = Math.max(x1, x2);
    const y = [0, 32, -32, 64, -64, 96, -96].map(n => mid + n).find(k =>
      k >= min && k <= max && !rails.some(r => r.left < right && r.right > left && Math.abs(r.y - k) < 30)) ?? mid;
    rails.push({ left, right, y });
    return y;
  }
  return edges.map(edge => {
    const { from, to } = edge;
    const [x, y] = graph.layout[from]!, [a, b] = graph.layout[to]!;
    const peers = edges.filter(link => link.from === from && link.to === to || link.from === to && link.to === from);
    const lane = peers.indexOf(edge), offset = (lane - (peers.length - 1) / 2) * 34;
    const nearX = Math.abs(x - a) < width, nearY = Math.abs(y - b) < height;
    const midX = (x + a + width) / 2, midY = (y + b + height) / 2;
    const others = positions.filter(([id]) => id !== from && id !== to);
    let path: string, label: Position;
    if (from === to || (nearX && nearY)) {
      const rail = y - 45 - lane * 34;
      path = 'M' + (x + width - 35) + ' ' + y + 'V' + rail + 'H' + (a + 35) + 'V' + b;
      label = [(x + a + width) / 2, rail];
    } else if (nearY && !others.some(([, [u, v]]) => u > Math.min(x, a) && u < Math.max(x, a) && Math.abs(v - y) < height)) {
      const start = x < a ? x + width : x, end = x < a ? a : a + width;
      const sy = y + height / 2 + offset, ey = b + height / 2 + offset;
      path = 'M' + start + ' ' + sy + 'C' + midX + ' ' + sy + ' ' + midX + ' ' + ey + ' ' + end + ' ' + ey;
      label = [midX, midY + offset];
    } else if (nearX && !others.some(([, [u, v]]) => v > Math.min(y, b) && v < Math.max(y, b) && Math.abs(u - x) < width)) {
      const start = y < b ? y + height : y, end = y < b ? b : b + height;
      const sx = port(x, start, offset), ex = port(a, end, offset);
      path = 'M' + sx + ' ' + start + 'C' + sx + ' ' + midY + ' ' + ex + ' ' + midY + ' ' + ex + ' ' + end;
      label = [midX + offset, midY];
    } else {
      const down = b > y + height || nearY;
      const start = y + (down ? height : 0), end = b + (down && !nearY ? 0 : height);
      const sx = port(x, start, x < a ? 48 : -48), ex = port(a, end, x < a ? -48 : 48);
      const lower = Math.max(start, end), upper = Math.min(start, end);
      const rail = nearY
        ? freeRail(sx, ex, lower + (Math.abs(a - x) > 680 ? 132 : 50) + lane * 30, lower + 18, lower + 158)
        : freeRail(sx, ex, (start + end) / 2 + offset, upper + 18, lower - 18);
      path = 'M' + sx + ' ' + start + 'V' + rail + 'H' + ex + 'V' + end;
      label = [midX, rail];
    }
    return { ...edge, path, label };
  });
}
