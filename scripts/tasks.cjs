// Task evidence: scripts six marketer tasks end to end against the built app and counts what a person would have to do.
// Usage: npm run build && node scripts/tasks.cjs     exits 1 if a task cannot be finished or takes more actions than recorded in MOST_ACTIONS
// "est. seconds" is a keystroke-level-model estimate for a practised user, not a measurement of people:
//   pointing and clicking 1.3 s, choosing from a dropdown 2.6 s, each typed character or key 0.28 s, plus 1.35 s of thinking per action.
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '../dist/index.html');

function counter(page) {
  const a = { clicks: 0, selects: 0, keys: 0, chars: 0, hovers: 0 };
  return {
    a,
    click: async (sel, o) => { a.clicks++; await page.click(sel, o); await page.waitForTimeout(120); },
    hoverClick: async (hover, sel) => { a.hovers++; await hover(); a.clicks++; await page.click(sel); await page.waitForTimeout(120); },
    select: async (sel, value) => { a.selects++; await page.selectOption(sel, value); await page.waitForTimeout(120); },
    type: async (text) => { a.chars += text.length; await page.keyboard.type(text); await page.waitForTimeout(80); },
    fill: async (sel, text) => { a.clicks++; a.chars += text.length; await page.fill(sel, text); await page.waitForTimeout(80); },
    press: async (k) => { a.keys++; await page.keyboard.press(k); await page.waitForTimeout(150); },
    summary: () => ({ actions: a.clicks + a.selects + a.keys, clicks: a.clicks, dropdowns: a.selects, keys: a.keys, typed: a.chars, est_seconds: Math.round(a.clicks * 2.65 + a.selects * 3.95 + (a.keys + a.chars) * 0.28 + a.keys * 1.35) }),
  };
}
// Errors a person can see: badges on steps, plus the count in the top bar.
const errorsOnCanvas = async page => (await page.$$eval('.react-flow__node .jn-badge.e', e => e.length)) + Number(await page.getAttribute('.topbar [data-errors]', 'data-errors'));
const addAfter = async (c, page, search) => { await c.click('.addbtn >> nth=-1'); await c.type(search); await c.press('Enter'); };

const TASKS = {
  'Build abandoned-checkout recovery from blank': async (page, c, out) => {
    await c.click('button:has-text("Blank journey")'); await page.waitForTimeout(400);
    out.errors_shown_before_any_input = await errorsOnCanvas(page);
    await c.click('.entry-picker button:has-text("Event trigger")');
    await page.waitForSelector('aside.inspector'); await c.select('aside.inspector select >> nth=0', 'booking_abandoned');
    await addAfter(c, page, 'delay'); await c.select('aside.inspector select >> nth=0', 'hours');
    await addAfter(c, page, 'push');
    await addAfter(c, page, 'wait'); await c.fill('aside.inspector input[type=number] >> nth=0', '24'); await c.select('aside.inspector select >> nth=-1', 'hours');
    await c.click('.addbtn >> nth=-1'); await c.type('email'); await c.press('Enter');
    await c.fill('input[aria-label="Journey name"]', 'Abandoned checkout recovery');
    out.steps_built = await page.$$eval('.react-flow__node', e => e.length); out.errors_at_end = await errorsOnCanvas(page);
  },
  'Start a weekly audience journey from blank (non-event entry)': async (page, c, out) => {
    await c.click('button:has-text("Blank journey")'); await page.waitForTimeout(400);
    out.errors_shown_before_any_input = await errorsOnCanvas(page);
    await c.click('.entry-picker button:has-text("Audience entry")');
    await page.waitForSelector('aside.inspector'); await c.select('aside.inspector select >> nth=0', 'seg_lapsed'); await c.click('aside.inspector button:has-text("Weekly")');
    out.steps_built = await page.$$eval('.react-flow__node', e => e.length); out.errors_at_end = await errorsOnCanvas(page);
  },
  'Add a German translation to an email': async (page, c) => {
    await c.click('tr:has-text("Abandoned checkout")'); await page.waitForSelector('.react-flow__node'); await page.waitForTimeout(500);
    await page.click('[aria-label="Fit to screen"]'); await page.waitForTimeout(500); // setup, not counted
    await c.click('[data-testid="node-email"] >> nth=0'); await page.waitForTimeout(450);
    await c.click('aside.inspector button:has-text("Edit message content")'); await c.select('select[aria-label="Add translation"]', 'de'); await c.click('.modal-h button.primary');
  },
  'Insert a wait between two messages': async (page, c) => {
    await c.click('tr:has-text("Abandoned checkout")'); await page.waitForSelector('.react-flow__node'); await page.waitForTimeout(500);
    await page.click('[aria-label="Fit to screen"]'); await page.waitForTimeout(500);
    const edge = await page.evaluate(() => { const l = [...document.querySelectorAll('.react-flow__edge')].find(e => /Email: similar stays to Retarget/.test(e.getAttribute('aria-label') || '')); const p = l.querySelector('path'); const m = p.getPointAtLength(p.getTotalLength() / 2); const r = l.closest('svg').getBoundingClientRect(); const ctm = p.getScreenCTM(); return { x: m.x * ctm.a + ctm.e, y: m.y * ctm.d + ctm.f }; });
    await c.hoverClick(() => page.mouse.move(edge.x, edge.y), '.edge-plus'); await c.type('delay'); await c.press('Enter');
  },
  'Find out why a traveler did not enter': async (page, c, out) => {
    await c.click('tr:has-text("Lapsed traveler win-back")'); await page.waitForSelector('.react-flow__node'); await page.waitForTimeout(400);
    await c.click('.topbar .seg button >> nth=1'); await c.click('button:has-text("Run simulation")');
    out.reason_shown = (await page.textContent('.sidepanel .callout.warn')).includes('isn’t in the entry segment');
  },
  'Publish with approval': async (page, c, out) => {
    await c.click('tr:has-text("Flight → hotel cross-sell")'); await page.waitForSelector('.react-flow__node'); await page.waitForTimeout(400);
    await c.click('.topbar button.primary'); await c.click('.modal-f button:has-text("Request approval")'); await c.click('.modal-f button:has-text("Simulate approval")'); await c.click('.modal-f button:has-text("Publish now")');
    await page.waitForTimeout(300); out.status = (await page.textContent('.topbar .pill')).trim();
  },
};

const MOST_ACTIONS = {
  'Build abandoned-checkout recovery from blank': 15,
  'Start a weekly audience journey from blank (non-event entry)': 4,
  'Add a German translation to an email': 5,
  'Insert a wait between two messages': 3,
  'Find out why a traveler did not enter': 3,
  'Publish with approval': 5,
};

(async () => {
  const browser = await chromium.launch(); const rows = [];
  for (const [name, run] of Object.entries(TASKS)) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    await page.goto(URL); await page.waitForSelector('.react-flow__node');
    if (await page.$('[aria-label="Back to all journeys"]')) { await page.click('[aria-label="Back to all journeys"]'); await page.waitForSelector('.home'); }
    const c = counter(page); const out = {}; const t0 = Date.now();
    try { await run(page, c, out); rows.push({ task: name, ...c.summary(), ...out }); } catch (e) { rows.push({ task: name, failed: String(e.message).split('\n')[0].slice(0, 90) }); }
    await page.close();
  }
  await browser.close();
  console.table(rows);
  // A task that can no longer be finished, or that now takes more actions than recorded here, fails the run.
  const worse = rows.filter(r => r.failed || r.actions > MOST_ACTIONS[r.task]).map(r => r.failed ? `${r.task}: ${r.failed}` : `${r.task}: ${r.actions} actions, was ${MOST_ACTIONS[r.task]}`);
  if (worse.length) { console.error('Tasks got harder:\n  ' + worse.join('\n  ')); process.exit(1); }
})();
