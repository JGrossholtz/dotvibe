import test from 'node:test';
import assert from 'node:assert/strict';

test('DV-331 · consolidate across batches without creating references for technical details or invented IDs', async () => {
  const { consolidate } = await import('../dist/packages/core/functional.js');
  const facts = Array.from({ length: 110 }, (_, i) => ({ id: i + 1, observation: 'Observations ' + i }));
  const progress = [];
  const result = await consolidate(facts, async group => {
    if ('observation' in group[0]) {
      const first = group[0].id;
      return first + ' | Playback | A listener starts track ' + first + '.\n999 | Unknown | Forged.\ninvalid';
    }
    return group.map(g => g.id).join(', ') + ' | Playback | Listeners can start a track.';
  }, state => progress.push({ ...state }));
  assert.equal(result.length, 1);
  assert.ok(result[0].ids.length > 1);
  assert.ok(result[0].ids.every(id => id <= 110));
  assert.equal(result[0].area, 'Playback');
  assert.equal(progress.at(-1).requirements, 1);
  assert.equal(progress.at(-1).done, progress.at(-1).total);
  assert.ok(progress.at(-1).rejected >= 2);
  assert.deepEqual(await consolidate(facts, async () => '', () => {}), []);
});

test('DV-345 · an empty second pass cannot erase valid drafts', async () => {
  const { consolidate } = await import('../dist/packages/core/functional.js');
  const input = Array.from({length:50},(_,i)=>({id:i+1,observation:'Fact '+i}));
  await assert.rejects(consolidate(input, async rows => 'observation' in rows[0]
    ? rows[0].id+' | Orders | Customer can view order '+rows[0].id : '', () => {}), /requirements/);
});
