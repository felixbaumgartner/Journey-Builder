// Performance probe: loads synthetic journeys of increasing size into the built app and measures
// load time, frame times while dragging a step, and typing latency in the inspector.
// Usage: npm run build && node scripts/perf.cjs [sizes...] [--runs=3] [--budget]
//   --runs=N   repeat each size N times in a fresh page and report the median of each figure
//   --budget   exit 1 if, at 500 steps, typing is over 60 ms per key or the 95th-percentile drag frame is over 50 ms
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/index.html');
const sizes = process.argv.slice(2).filter(a => /^\d+$/.test(a)).map(Number); if (!sizes.length) sizes.push(50, 200, 500);
const arg = (k, d) => { const a = process.argv.find(x => x.startsWith('--' + k + '=')); return a ? a.split('=')[1] : d; };
const RUNS = Number(arg('runs', 1)); const BUDGET = process.argv.includes('--budget');
const median = a => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

function synth(n) {
  const kinds = ['delay', 'email', 'condition', 'push', 'wait_event', 'sms', 'update_profile'];
  const nodes = [{ id: 'n0', type: 'journey', position: { x: 0, y: 0 }, data: { kind: 'trigger_event', label: 'Start', config: { event: 'search_performed' } } }];
  const edges = []; const open = [['n0', 'next']];
  for (let i = 1; i < n; i++) {
    const kind = kinds[i % kinds.length]; const id = 'n' + i;
    nodes.push({ id, type: 'journey', position: { x: (i % 12) * 330, y: Math.floor(i / 12) * 230 }, data: { kind, label: `${kind} ${i}` } });
    const [src, h] = open.shift(); edges.push({ id: 'e' + i, source: src, sourceHandle: h, target: id });
    if (kind === 'condition') open.push([id, 'yes'], [id, 'no']); else if (kind === 'wait_event') open.push([id, 'yes'], [id, 'timeout']); else open.push([id, 'next']);
  }
  return { id: 'j_perf', name: `Perf ${n}`, description: '', status: 'draft', tags: [], folder: 'Unsorted', owner: 'u1', createdAt: 1, updatedAt: 1, nodes, edges, versions: [], comments: [], activity: [], seed: 5 };
}
const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * p))] || 0; };

(async () => {
  const browser = await chromium.launch(); const out = [];
  for (const n of sizes) { const runs = []; for (let r = 0; r < RUNS; r++) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.goto(URL); // first load seeds storage; then swap in the synthetic journey using the app's own settings shape
    await page.waitForSelector('.react-flow__node');
    await page.evaluate(([j]) => { const d = JSON.parse(localStorage.getItem('journey-studio-v3') || 'null') || { journeys: [], theme: 'light' }; const settings = d.journeys[0]?.settings; d.journeys = [{ ...j, settings }]; localStorage.setItem('journey-studio-v3', JSON.stringify(d)); sessionStorage.setItem('js-opened', '1'); }, [synth(n)]);
    await page.waitForTimeout(600); // let the app's debounced save finish before we overwrite again
    await page.evaluate(([j]) => { const d = JSON.parse(localStorage.getItem('journey-studio-v3')); const settings = d.journeys[0]?.settings; d.journeys = [{ ...j, settings }]; localStorage.setItem('journey-studio-v3', JSON.stringify(d)); }, [synth(n)]);
    await page.reload(); await page.waitForSelector('.home');
    const t0 = Date.now(); await page.click('tr >> nth=1'); await page.waitForSelector('.react-flow__node'); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const open = Date.now() - t0;
    const t1 = Date.now(); await page.keyboard.press('Shift+L'); await page.waitForTimeout(50); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); const layout = Date.now() - t1 - 50;
    await page.waitForTimeout(700);
    const mounted = await page.$$eval('.react-flow__node', e => e.length);
    // drag the first visible step and record frame times
    let box = null;
    for (const h of await page.$$('.react-flow__node')) { const b = await h.boundingBox(); if (b && b.x > 320 && b.x + b.width < 1000 && b.y > 120 && b.y + b.height < 780) { box = b; break; } }
    if (!box) box = await (await page.$('.react-flow__node')).boundingBox();
    await page.evaluate(() => { window.__f = []; let last = performance.now(); window.__run = true; (function tick() { const now = performance.now(); window.__f.push(now - last); last = now; if (window.__run) requestAnimationFrame(tick); })(); });
    await page.mouse.move(box.x + box.width / 2, box.y + box.height * 0.3); await page.mouse.down();
    for (let i = 1; i <= 60; i++) { await page.mouse.move(box.x + box.width / 2 + i * 3, box.y + box.height * 0.3 + i); await page.evaluate(() => new Promise(r => requestAnimationFrame(r))); }
    await page.mouse.up();
    const frames = (await page.evaluate(() => { window.__run = false; return window.__f; })).slice(3);
    // typing latency in the inspector's step-name field
    await page.waitForTimeout(500);
    const name = await page.$('aside.inspector input[aria-label="Step name"]'); let type = NaN;
    if (name) { await name.click(); const t2 = Date.now(); for (const ch of 'abcdefghijklmnopqrst') { await page.keyboard.type(ch); await page.evaluate(() => new Promise(r => requestAnimationFrame(r))); } type = (Date.now() - t2) / 20; }
    runs.push({ steps: n, mounted, open_ms: open, autoArrange_ms: layout, drag_p50_ms: +pct(frames, 0.5).toFixed(1), drag_p95_ms: +pct(frames, 0.95).toFixed(1), type_ms_per_key: +type.toFixed(1) });
    await page.close();
  }
    const row = {}; for (const k of Object.keys(runs[0])) row[k] = median(runs.map(x => x[k])); out.push(row);
  }
  await browser.close();
  console.table(out);
  if (RUNS > 1) console.log(`each figure is the median of ${RUNS} runs`);
  const big = out.find(r => r.steps === 500);
  if (BUDGET && big) {
    const over = [big.type_ms_per_key > 60 && `typing ${big.type_ms_per_key} ms per key (budget 60)`, big.drag_p95_ms > 50 && `drag p95 ${big.drag_p95_ms} ms (budget 50)`].filter(Boolean);
    if (over.length) { console.error('Over budget at 500 steps: ' + over.join('; ')); process.exit(1); }
    console.log(`Within budget at 500 steps: typing ${big.type_ms_per_key} ms per key (budget 60), drag p95 ${big.drag_p95_ms} ms (budget 50)`);
  }
})();
