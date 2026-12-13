import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { browserLab, browserOptions } from '../test/browser.mjs';

const correction = 'c1bc260ea2bede6820609ce49e0ca1bc6d834cc3';

test('DV-025 · read the same project result by keyboard from the ticket and the specification', browserOptions, async t => {
  const { browser, snapshot } = await browserLab(t, 'UT-READER-009');
  for (const [width, record] of [[1280, 'DV-205'], [360, 'SPEC-I18N-001'], [360, 'DV-205']]) {
    const page = await browser.newPage({ viewport: { width, height: 860 }, offline: true });
    const network = [];
    page.on('request', request => { if (/^https?:/.test(request.url())) network.push(request.resourceType()); });
    await page.goto('about:blank#' + record);
    await page.setContent(readFileSync(new URL('../dotvibe.html', import.meta.url), 'utf8'));
    const list = page.locator('.projectChecks');
    await list.locator(':scope > summary').press('Enter');
    const card = list.locator('[data-commit="' + correction + '"]');
    await card.locator('summary').press('Space');
    assert.match(await card.innerText(), /native-DV-205-c1bc260ea2be-catalog/);
    assert.ok((await card.innerText()).includes(correction));
    assert.deepEqual(network, []);
    const problems = await list.evaluate(element => [...element.querySelectorAll('.runRecord')].flatMap(item => {
      const flags = [];
      if (getComputedStyle(item).position === 'sticky') flags.push('overlapping cards');
      if (item.scrollWidth > item.clientWidth + 1) flags.push('wide card');
      return flags;
    }));
    assert.deepEqual(problems, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await card.evaluate(item => item.scrollIntoView({ block: 'start' }));
    await snapshot(page, 'project-checks-' + record + '-' + width);
    await page.close();
  }
});
