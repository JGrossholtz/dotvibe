import assert from 'node:assert/strict';
import test from 'node:test';
import { browserLab, browserOptions } from './browser.mjs';
import { base, content, leaf, linkRecords, nested, rule, specLab } from './specs.mjs';

const button = (root, name) => root.getByRole('button', { name, exact: true });
const fits = node => node.scrollWidth <= node.clientWidth + 1;

async function open(t, lab, width, duringMount) {
  await lab.start(['--offline']);
  const { browser, snapshot } = await browserLab(t, 'AG-233');
  const page = await browser.newPage({ viewport: { width, height: 900 } });
  page.setDefaultTimeout(7500);
  const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', req => { if (!req.url().startsWith('http://127.0.0.1:')) external.push(req.resourceType()); });
  t.after(() => {
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
  });
  await page.goto(lab.invoke(['view']).url);
  await page.getByRole('heading', { name: 'Kanban', exact: true }).waitFor();
  assert.equal(await button(page, 'Specs').count(), 1);
  if (duringMount) {
    // Deliver navigation after the initial render and just before subscription.
    await page.evaluate(hash => {
      const subscribe = window.addEventListener;
      window.addEventListener = function (event, ...args) {
        if (event === 'hashchange' && document.querySelector('button[aria-label="Specs"][aria-pressed="true"]')) {
          window.addEventListener = subscribe;
          history.replaceState(null, '', hash);
          window.dispatchEvent(new HashChangeEvent('hashchange'));
        }
        return subscribe.call(this, event, ...args);
      };
    }, duringMount);
  }
  await button(page, 'Specs').press('Enter');
  const reader = page.getByRole('region', { name: 'Specification reader' });
  const capture = async name => {
    assert.ok(await page.locator('body').evaluate(fits));
    assert.ok(await reader.evaluate(fits));
    await snapshot(page, name);
  };
  return { page, reader, capture };
}

test('MT-DOC-001 · reopen a keyboard search after a move without changing the URL', browserOptions, async t => {
  const lab = specLab(t);
  lab.commit();
  const { page, reader, capture } = await open(t, lab, 1280);
  const search = page.getByRole('searchbox', { name: 'Find a specification or requirement' });
  await button(page, 'Collapse Print').press('Space');
  await button(page, 'Expand Print').press('Space');
  await search.fill('paper margin');
  await page.getByRole('link', { name: /Printable area/ }).press('Enter');
  const heading = reader.getByRole('heading', { name: /Printable area/ });
  await heading.waitFor();
  assert.equal(await heading.evaluate(el => el === document.activeElement), true);
  assert.equal(await reader.locator('strong').filter({ hasText: '13 mm' }).count(), 1);
  await reader.getByText('13 mm', { exact: true }).waitFor();
  const url = page.url();
  assert.ok(url.includes('#spec=' + leaf + '&revision=working&requirement=' + rule));
  assert.ok(!url.includes('connect=') && !url.includes('paper.md'));
  await button(reader, 'Markdown').click();
  assert.equal(await reader.getByRole('region', { name: 'Source Markdown' }).textContent(), lab.original);
  const raw = lab.move();
  lab.commit();
  await page.reload();
  await reader.getByText('18 mm', { exact: true }).waitFor();
  await reader.getByRole('link', { name: 'Preview', exact: true }).waitFor();
  await reader.getByText('docs/specs/print/setup.md', { exact: true }).waitFor();
  assert.equal(page.url(), url);
  await capture('spec-document');
  await button(reader, 'Markdown').click();
  assert.equal(await reader.getByRole('region', { name: 'Source Markdown' }).textContent(), raw);
  await button(page, 'Kanban').click();
  assert.equal(new URL(page.url()).hash, '');
});

test('read legacy rows and untrusted Markdown on a narrow screen without requesting embedded resources', browserOptions, async t => {
  const lab = specLab(t);
  lab.put('edges/bleed.md', nested, leaf, 'Bleed and printer settings for full color printing');
  lab.put(lab.first, leaf, base, 'Paper setup', content() + [
    '<img src="https://invalid.example/test" onerror="alert(1)">',
    '', '[unsafe](javascript:alert(2)) ![sample](https://invalid.example/paper.png)', '',
    '[Parent](base.md) [broken](%e)', ''
  ].join('\n'));
  lab.commit();
  const { reader, page, capture } = await open(t, lab, 360);
  await reader.getByRole('cell', { name: 'DV-PRINT-01' }).waitFor();
  await button(page, 'Browse specifications').click();
  const number = page.getByRole('link', { name: /Bleed and printer/ }).locator('small');
  assert.equal(await number.evaluate(el => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return range.getClientRects().length;
  }), 1);
  await page.getByRole('searchbox', { name: 'Find a specification or requirement' }).fill(rule);
  await page.getByRole('link', { name: /Printable area/ }).click();
  await reader.getByText('13 mm', { exact: true }).waitFor();
  assert.equal(await reader.locator('img, script, iframe, a[href^="javascript:"]').count(), 0);
  await reader.getByText('unsafe', { exact: false }).first().waitFor();
  await capture('spec-phone');
  await reader.getByRole('link', { name: 'Parent', exact: true }).click();
  await reader.getByRole('cell', { name: 'DV-PRINT-01' }).waitFor();
  assert.ok(page.url().includes('spec=' + base));
});

test('compare exact historical documents and return to the moved requirement', browserOptions, async t => {
  const lab = specLab(t);
  const a = lab.commit();
  lab.move();
  const b = lab.commit();
  const { page, reader, capture } = await open(t, lab, 1280);
  await page.getByRole('searchbox').fill(rule);
  await page.getByRole('link', { name: /Printable area/ }).press('Enter');
  await reader.getByText('18 mm', { exact: true }).waitFor();
  const url = page.url();
  assert.equal(await button(reader, 'History').count(), 1);
  await button(reader, 'History').click();
  const diff = reader.getByRole('region', { name: 'Specification diff' });
  await diff.waitFor();
  assert.equal(await diff.textContent(), lab.spec(['compare', leaf, a, b]).patch);
  await reader.getByText(rule + ' · Changed', { exact: true }).waitFor();
  await capture('spec-diff');
  const from = reader.getByRole('combobox', { name: 'From revision' });
  await from.selectOption(b);
  await diff.waitFor({ state: 'hidden' });
  await reader.getByRole('combobox', { name: 'To revision' }).selectOption(a);
  await diff.waitFor();
  assert.match(await diff.textContent(), /^\+Keep \*\*13 mm/m);
  await reader.getByRole('link', { name: 'Open revision 1' }).click();
  await reader.getByText('13 mm', { exact: true }).waitFor();
  assert.ok(page.url().includes('revision=' + a));
  await page.goto(url);
  await reader.getByText('18 mm', { exact: true }).waitFor();
});

test('historical links follow the selected tree even when another document reuses a path', browserOptions, async t => {
  const lab = specLab(t);
  lab.put('base.md', base, null, 'Print', '[Paper sizes](paper.md#req-paper-001)\n');
  const first = lab.commit();
  lab.move();
  lab.put(lab.first, 'SPEC-COLOR-001', null, 'Color');
  lab.put('base.md', base, null, 'Print', '[Paper sizes](print/setup.md)\n', 2);
  lab.commit();
  const { page, reader } = await open(t, lab, 1280);
  await page.goto(page.url().split('#')[0] + '#spec=' + base + '&revision=1');
  const link = reader.getByRole('link', { name: 'Paper sizes', exact: true });
  await reader.getByText(first.slice(0, 12), { exact: true }).waitFor();
  assert.equal(await link.getAttribute('href'), '#spec=' + leaf + '&revision=' + first + '&requirement=' + rule);
  await link.click();
  await reader.getByText('13 mm', { exact: true }).waitFor();
  assert.ok(page.url().includes('revision=' + first));
});

test('open current tests and tickets without losing the specification or its anchor', browserOptions, async t => {
  const lab = specLab(t);
  lab.commit();
  linkRecords(lab);
  const { reader, page, capture } = await open(t, lab, 1280);
  await reader.getByRole('cell', { name: 'DV-PRINT-01' }).waitFor();
  assert.equal(await button(reader, 'Related').count(), 1);
  await button(reader, 'Related').click();
  await reader.getByText('No linked tickets or tests').waitFor();
  await reader.getByRole('checkbox', { name: 'Include child records' }).check();
  await reader.getByRole('button', { name: /MT-PAPER-001/ }).waitFor();
  await page.getByRole('searchbox').fill(rule);
  await page.getByRole('link', { name: /Printable area/ }).press('Enter');
  await reader.getByText('13 mm', { exact: true }).waitFor();
  const url = page.url();
  await button(reader, 'Related').click();
  assert.equal(await reader.getByRole('checkbox').count(), 0);
  await reader.getByRole('button', { name: /MT-PAPER-001/ }).click();
  await reader.getByText('Print a page').waitFor();
  await page.setViewportSize({ width: 360, height: 900 });
  await capture('spec-related');
  await reader.getByRole('button', { name: /Verify paper margins/ }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('Verify paper margins', { exact: true }).first().waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(page.url(), url);
  await reader.getByText('Print a page').waitFor();
});

test('reopen a specification link with a fresh viewer grant after a worker restart', browserOptions, async t => {
  const lab = specLab(t);
  const a = lab.commit();
  const old = await lab.start(['--offline']);
  const anchor = '#spec=' + leaf + '&revision=working&requirement=' + rule;
  const url = old.status.url + '/' + anchor;
  lab.invoke(['stop']);
  await old.closed;
  lab.move();
  lab.commit();
  const worker = await lab.start(['--offline']);
  const { browser } = await browserLab(t, 'AG-233');
  for (const address of ['https://example.invalid/' + anchor, url + '&connect=old', url + '&spec=' + base,
    url + '&version=VER-A', url + '&a=b', '#spec=../invalid', '#spec=' + leaf + '&revision=main']) {
    assert.equal(lab.invoke(['view', '--link', address], 1).code, 'usage');
  }
  for (const [link, hash, width] of [[url, anchor, '18 mm'], [anchor.replace('working', a), anchor.replace('working', a), '13 mm']]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(7500);
    const next = lab.invoke(['view', '--link', link]).url;
    assert.ok(next.startsWith(worker.status.url + '/#connect='));
    await page.goto(next);
    await page.getByText(width, { exact: true }).waitFor();
    assert.equal(page.url(), worker.status.url + '/' + hash);
    assert.ok(!page.url().includes('connect='));
  }
});

test('retain a historical link received as the specification reader mounts', browserOptions, async t => {
  const lab = specLab(t);
  const old = lab.commit();
  lab.move();
  lab.commit();
  const hash = '#spec=' + leaf + '&revision=' + old + '&requirement=' + rule;
  const { reader, page } = await open(t, lab, 1280, hash);
  await page.waitForURL(url => url.hash === hash);
  await reader.getByText('13 mm', { exact: true }).waitFor();
  assert.equal(await reader.locator('.spec-file').textContent(), 'docs/specs/paper.md');
});
