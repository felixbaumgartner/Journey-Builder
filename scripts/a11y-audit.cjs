// Accessibility audit: runs axe-core against the built app in its main states, light and dark.
// Usage: npm run build && node scripts/a11y-audit.cjs   (exits 1 if any serious/critical violation is found)
const { chromium } = require('playwright');
const path = require('path');
const AXE = require.resolve('axe-core/axe.min.js');
const URL = 'file://' + path.resolve(__dirname, '../dist/index.html');

const STATES = [
  ['home', async p => { await p.click('[aria-label="Back to all journeys"]'); }],
  ['templates dialog', async p => { await p.click('[aria-label="Back to all journeys"]'); await p.click('button:has-text("New journey")'); }],
  ['blank journey (entry picker)', async p => { await p.click('[aria-label="Back to all journeys"]'); await p.click('button:has-text("Blank journey")'); await p.waitForSelector('.entry-picker'); }],
  ['builder', async () => {}],
  ['inspector (if/else)', async p => { await p.click('[data-testid="node-condition"] >> nth=0'); }],
  ['composer (push)', async p => { await p.click('[data-testid="node-push"] >> nth=0'); await p.waitForTimeout(500); await p.click('aside.inspector button:has-text("Edit message content")'); }],
  ['settings drawer', async p => { await p.click('[aria-label="Journey settings"]'); }],
  ['publish dialog', async p => { await p.click('[data-testid="node-delay"] >> nth=0'); await p.fill('aside.inspector input[aria-label="Step name"]', 'Wait a bit'); await p.keyboard.press('Escape'); await p.click('button[aria-label="Publish changes"]'); }],
  ['test mode', async p => { await p.keyboard.press('2'); await p.click('button:has-text("Run simulation")'); }],
  ['performance mode', async p => { await p.keyboard.press('3'); }],
  ['command palette', async p => { await p.keyboard.press('Control+k'); }],
];

(async () => {
  const browser = await chromium.launch(); let serious = 0; const rows = [];
  for (const theme of ['light', 'dark']) for (const [name, go] of STATES) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' });
    await page.goto(URL); await page.waitForSelector('.react-flow__node'); await page.waitForTimeout(400);
    await go(page); await page.waitForTimeout(600);
    await page.addScriptTag({ path: AXE });
    const res = await page.evaluate(() => window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }));
    for (const v of res.violations) {
      if (v.impact === 'serious' || v.impact === 'critical') serious += v.nodes.length;
      rows.push({ theme, state: name, rule: v.id, impact: v.impact, count: v.nodes.length, example: v.nodes[0].target.join(' ').slice(0, 90), why: (v.nodes[0].failureSummary || '').split('\n')[1]?.trim().slice(0, 140) });
    }
    if (!res.violations.length) rows.push({ theme, state: name, rule: '—', impact: 'pass', count: 0 });
    await page.close();
  }
  // every step type's settings panel, and every channel's message editor
  for (const theme of ['light', 'dark']) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, colorScheme: theme, reducedMotion: 'reduce' });
    await page.goto(URL); await page.waitForSelector('.react-flow__node'); await page.waitForTimeout(300);
    await page.click('[aria-label="Back to all journeys"]'); await page.click('button:has-text("Blank journey")'); await page.waitForSelector('.entry-picker'); await page.waitForTimeout(300);
    await page.addScriptTag({ path: AXE });
    const kinds = await page.$$eval('[data-testid^="palette-"]', els => els.map(e => e.dataset.testid.slice(8)));
    const audit = async (name, selector) => {
      const res = await page.evaluate(sel => window.axe.run(document.querySelector(sel), { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }), selector);
      for (const v of res.violations) { if (v.impact === 'serious' || v.impact === 'critical') serious += v.nodes.length; rows.push({ theme, state: name, rule: v.id, impact: v.impact, count: v.nodes.length, example: v.nodes[0].target.join(' ').slice(0, 90), why: (v.nodes[0].failureSummary || '').split('\n')[1]?.trim().slice(0, 140) }); }
      if (!res.violations.length) rows.push({ theme, state: name, rule: '—', impact: 'pass', count: 0 });
    };
    for (const k of kinds) {
      await page.click(`[data-testid="palette-${k}"]`); await page.waitForSelector('aside.inspector'); await page.waitForTimeout(120);
      await audit(`panel: ${k}`, 'aside.inspector');
      const edit = await page.$('aside.inspector button:has-text("Edit message content")');
      if (edit) { await edit.click(); await page.waitForSelector('.composer'); await page.waitForTimeout(200); await audit(`editor: ${k}`, '.modal.xl'); await page.keyboard.press('Escape'); await page.waitForTimeout(150); }
    }
    await page.close();
  }
  await browser.close();
  const quiet = process.argv.includes('--failures');
  for (const r of rows) if (!quiet || r.impact !== 'pass') console.log(`${r.theme.padEnd(5)} ${r.state.padEnd(22)} ${String(r.impact).padEnd(9)} ${r.rule.padEnd(28)} ×${r.count}  ${r.example || ''}${r.why ? '  | ' + r.why : ''}`);
  console.log(`\n${rows.length} audits, ${rows.filter(r => r.impact !== 'pass').length} violation groups, ${serious} serious/critical elements`);
  process.exit(serious ? 1 : 0);
})();
