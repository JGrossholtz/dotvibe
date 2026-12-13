import { chromium } from 'playwright';
import { existsSync, mkdirSync } from 'node:fs';
import { delimiter, join } from 'node:path';
import { randomUUID } from 'node:crypto';

const installed = process.env.PATH.split(delimiter).flatMap(dir =>
  ['google-chrome', 'chromium', 'chromium-browser', 'chrome.exe'].map(name => join(dir, name)));
const executablePath = [process.env.DOTVIBE_BROWSER, chromium.executablePath(), ...installed]
  .find(path => path && existsSync(path));
export const browserOptions = { skip: !executablePath && 'Install Playwright Chromium or specify DOTVIBE_BROWSER' };

export async function browserLab(t, label, downloadsPath) {
  const browser = await chromium.launch({ executablePath, downloadsPath });
  t.after(() => browser.close());
  const run = join('.vibe', '.local', 'runs', label + '-' + randomUUID());
  const snapshot = async (page, name) => {
    mkdirSync(run, { recursive: true });
    await page.screenshot({path: join(run, name + '.png'), animations: 'disabled'});
    t.diagnostic('Synthetic browser capture ' + run + '/' + name);
  };
  return { browser, snapshot, run };
}
