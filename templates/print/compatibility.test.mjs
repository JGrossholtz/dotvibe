// SPEC-PRINT-001 · Preserve caller-selected sizes, even when the default changes.
import assert from 'node:assert/strict';
import test from 'node:test';
import { layout, print, validate } from '../layout.mjs';

for (const [size, width, height] of [['Letter', 216, 279], ['A4', 210, 297], ['A5', 148, 210]]) {
  test('system - preserve explicit ' + size + ' paper', () => {
    assert.equal(print(size, 50), '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + 'mm" height="' +
      height + 'mm" viewBox="0 0 ' + width + ' ' + height + '"><rect x="50" y="50" width="' + (width - 100) +
      '" height="' + (height - 100) + '" fill="#e1f3eb" stroke="#238568" stroke-width="0.5" stroke-dasharray="3 2"/></svg>');
  });
}

test('unit - enforce the 50 mm ceiling', () => {
  assert.equal(validate(50), true);
  assert.equal(validate(51), false);
  assert.equal(validate('50'), false);
});

test('integration - reject unknown sizes without drawing', () => {
  assert.throws(() => layout('A3', 50), RangeError);
  assert.throws(() => print('constructor', 50), RangeError);
});
