import assert from 'node:assert/strict';
import test from 'node:test';
import { expectedPage } from '../dist/packages/core/print/checks.js';
import { print } from '../templates/print/layout.mjs';

test('DV-283 · a standalone printable SVG has the selected physical size and all four margins', () => {
  for (const [size, width, height] of [['Letter', 216, 279], ['A4', 210, 297], ['A5', 148, 210]]) {
    for (const margin of [20, 50]) {
      const printed = print(size, margin);
      assert.ok(printed.startsWith('<svg xmlns="http://www.w3.org/2000/svg" width="' + width + 'mm" height="' + height + 'mm"'));
      assert.ok(printed.includes('viewBox="0 0 ' + width + ' ' + height + '"'));
      assert.ok(printed.includes('x="' + margin + '" y="' + margin + '" width="' + (width - 2 * margin) +
        '" height="' + (height - 2 * margin) + '"'));
      assert.equal(printed, expectedPage({ size, margin }));
    }
  }
});
