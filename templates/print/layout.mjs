// Print dimensions and all coordinates are in millimeters.
const sizes = { Letter: [216, 279], A4: [210, 297], A5: [148, 210] };
export const defaults = { size: 'Letter', margin: 20 };

export function validate(margin) {
  return Number.isInteger(margin) && margin >= defaults.margin && margin <= 50;
}

export function layout(size = defaults.size, margin = defaults.margin) {
  if (!Object.hasOwn(sizes, size) || !validate(margin)) throw new RangeError('Invalid page settings');
  const [width, height] = sizes[size];
  return { size, width, height, margin, innerWidth: width - 2 * margin, innerHeight: height - 2 * margin };
}

export function print(size, margin) {
  const page = layout(size, margin);
  return '<svg viewBox="0 0 ' + page.width + ' ' + page.height + '"><rect x="' + page.margin +
    '" y="' + page.margin + '" width="' + page.innerWidth + '" height="' + page.innerHeight + '"/></svg>';
}
