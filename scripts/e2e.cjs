// Browser regression: drives the built app the way a marketer would and checks what they would see.
// Usage: npm run build && node scripts/e2e.cjs               all checks once; exits 1 if any fails or the page logs an error
//        node scripts/e2e.cjs --sessions=150                 repeats the step-insertion check in that many fresh sessions and reports
//                                                            the failure rate (an intermittent fault shows as a rate, not as one pass)
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '../dist/index.html');
const SESSIONS = Number((process.argv.find(a => a.startsWith('--sessions=')) || '').split('=')[1] || 0);
const res = []; const ok = (n, c, d = '') => { res.push({ check: n, result: c ? 'PASS' : 'FAIL', detail: String(d).slice(0, 110) }); };

async function sessions(b, N) {
  let bad = 0;
  for (let i = 0; i < N; i++) {
    const c = await b.newContext({ viewport: { width: 1440, height: 900 } }); const p = await c.newPage();
    await p.goto(url); await p.waitForSelector('.react-flow__node'); await p.waitForTimeout(700);
    const ec = () => p.$$eval('.react-flow__edge-journey', e => e.length); const e0 = await ec();
    await p.click('[data-testid="node-delay"]'); await p.keyboard.press('Delete'); await p.waitForTimeout(300);
    await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
    await p.click('[data-testid="node-delay"]'); await p.keyboard.press('Control+k'); await p.keyboard.type('Add SMS'); await p.waitForTimeout(200); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
    const e1 = await ec(); if (e1 !== e0 + 1) { bad++; console.log(`session ${i}: connections ${e0} -> ${e1}`); }
    await c.close();
  }
  console.log(`${bad}/${N} fresh sessions failed to draw the connections of a newly inserted step`);
  return bad;
}

(async () => {
  const b = await chromium.launch();
  if (SESSIONS) { const bad = await sessions(b, SESSIONS); await b.close(); process.exit(bad ? 1 : 0); }
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
  let p = await ctx.newPage(); const errs = [];
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url); await p.waitForSelector('.react-flow__node'); await p.waitForTimeout(900);
  const edgeCount = () => p.$$eval('.react-flow__edge-journey', e => e.length);
  const errCount = async () => { const t = await p.textContent('[data-tip="Journey checks"]'); return t; };
  // 2. delete key
  const e0 = await edgeCount();
  await p.click('[data-testid="node-delay"]'); await p.keyboard.press('Delete'); await p.waitForTimeout(300);
  const e1 = await edgeCount(); const t1 = await errCount();
  ok('delete-key heals chain', e1 === e0 - 1, `${e0}->${e1} checks=${t1}`);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  ok('single undo restores node+edges', (await edgeCount()) === e0 && (await p.$$('[data-testid="node-delay"]')).length === 1, `${await edgeCount()}`);
  // 3. cmdk add
  await p.click('[data-testid="node-delay"]'); await p.keyboard.press('Control+k'); await p.keyboard.type('Add SMS'); await p.waitForTimeout(200); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  ok('cmdk add inserts between', (await edgeCount()) === e0 + 1 && !/error/.test(await errCount()), `${await edgeCount()} ${await errCount()}`);
  await p.keyboard.press('Control+z'); await p.waitForTimeout(300);
  // 5. handle hit test on an unconnected output (goal node bottom)
  await p.click('[aria-label="Fit to screen"]'); await p.waitForTimeout(500);
  const hit = await p.evaluate(() => { const h = [...document.querySelectorAll('.react-flow__handle.source')].find(x => { const btn = x.parentElement?.querySelector('.addbtn'); return !!btn; }); if (!h) return 'nohandle'; const r = h.getBoundingClientRect(); const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height * 0.8); return el?.className?.toString() || 'null'; });
  ok('output dot clickable below centre', /handle/.test(hit), hit);
  // 4. jump arrow
  await p.fill('input[aria-label="Search steps"] >> nth=0', 'jump'); await p.click('[data-testid="palette-jump"]'); await p.waitForTimeout(400);
  const sel = await p.$('aside.inspector select'); 
  const opts = await sel.$$eval('option', o => o.map(x => x.value).filter(Boolean)); await sel.selectOption(opts[2]); await p.waitForTimeout(400);
  ok('jump arrow drawn', (await p.$$('.react-flow__edge-jump')).length >= 1);
  await p.keyboard.press('Escape'); await p.fill('input[aria-label="Search steps"] >> nth=0', '');
  // 8. weights
  await p.fill('input[aria-label="Search steps"] >> nth=0', 'random'); await p.click('[data-testid="palette-ab_split"]'); await p.waitForTimeout(400);
  const w = await p.$$('aside.inspector input[aria-label$="percentage"]');
  await w[0].fill('150'); await w[1].fill('-60'); await p.waitForTimeout(200);
  const v0 = await w[0].inputValue(), v1 = await w[1].inputValue();
  ok('weights clamped', v0 === '100' && v1 === '0', `${v0} ${v1}`);
  await p.fill('input[aria-label="Search steps"] >> nth=0', '');
  // 6. add condition menu flips
  await p.fill('input[aria-label="Search steps"] >> nth=0', 'if'); await p.click('[data-testid="palette-condition"]'); await p.waitForTimeout(300);
  for (let i = 0; i < 3; i++) { await p.click('aside.inspector button:has-text("Add condition")'); await p.waitForTimeout(150); await p.click('.menu button >> nth=0'); await p.waitForTimeout(150); }
  await p.evaluate(() => document.querySelector('aside.inspector .insp-b').scrollTop = 99999); await p.waitForTimeout(150);
  await p.click('aside.inspector button:has-text("Add condition")'); await p.waitForTimeout(200);
  const mb = await p.$eval('.menu', m => { const r = m.getBoundingClientRect(); return [r.top, r.bottom, innerHeight]; });
  ok('menu stays in viewport', mb[0] >= 0 && mb[1] <= mb[2], JSON.stringify(mb));
  await p.keyboard.press('Escape');
  await p.fill('input[aria-label="Search steps"] >> nth=0', '');
  // 14. labels in webhook inspector
  await p.fill('input[aria-label="Search steps"] >> nth=0', 'webhook'); await p.click('[data-testid="palette-webhook"]'); await p.waitForTimeout(300);
  const unl = await p.$$eval('aside.inspector input, aside.inspector select, aside.inspector textarea', els => els.filter(e => !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || (e.id && document.querySelector(`label[for="${e.id}"]`)))).map(e => e.outerHTML.slice(0, 80)));
  ok('webhook fields labelled', unl.length === 0, JSON.stringify(unl));
  await p.fill('input[aria-label="Search steps"] >> nth=0', '');
  // 12. composer dialog
  await p.keyboard.press('Escape'); await p.click('[aria-label="Fit to screen"]'); await p.waitForTimeout(500);
  await p.click('[data-testid="node-email"] >> nth=0', { force: true }); await p.waitForTimeout(500);
  await p.click('aside.inspector button:has-text("Edit message content")'); await p.waitForTimeout(400);
  const inDlg = await p.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));
  for (let i = 0; i < 80; i++) await p.keyboard.press('Tab');
  const stillIn = await p.evaluate(() => !!document.activeElement?.closest('[role=dialog]'));
  // 9. translations validated: add DE, clear subject
  await p.selectOption('select[aria-label="Add translation"]', 'de'); await p.waitForTimeout(300);
  await p.fill('#f-subject', ''); await p.waitForTimeout(200);
  await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('composer focus trapped + Esc closes', inDlg && stillIn && !(await p.$('.composer')), `${inDlg} ${stillIn}`);
  await p.click('aside.inspector [role=tab]:has-text("Checks")'); const chk = await p.textContent('aside.inspector .insp-b');
  ok('DE translation validated', /\[DE\] Email subject is empty/.test(chk), chk.slice(0, 120));
  // 13. settings drawer
  await p.click('[aria-label="Journey settings"]'); await p.waitForTimeout(300);
  for (let i = 0; i < 40; i++) await p.keyboard.press('Tab');
  const setIn = await p.evaluate(() => !!document.activeElement?.closest('.drawer'));
  const unlS = await p.$$eval('.drawer input, .drawer select, .drawer textarea', els => els.filter(e => !(e.getAttribute('aria-label') || e.getAttribute('aria-labelledby') || (e.id && document.querySelector(`label[for="${e.id}"]`)))).length);
  const tabsOverlap = await p.$$eval('.settings-nav button', bs => { const r = bs.map(b => b.getBoundingClientRect()); return r.some((x, i) => i && x.left < r[i - 1].right - 1); });
  await p.keyboard.press('Escape'); await p.waitForTimeout(200);
  ok('settings trap + labels + tabs', setIn && unlS === 0 && !tabsOverlap && !(await p.$('.drawer')), `${setIn} unl=${unlS} overlap=${tabsOverlap}`);
  // 1. bad import
  await p.click('[aria-label="More actions"]'); await p.click('.menu button:has-text("Import JSON")'); await p.waitForTimeout(200);
  await p.fill('textarea[aria-label="Journey JSON"]', '{"nodes":[{"id":"a","type":"journey","position":{"x":0,"y":0},"data":{"kind":"email","label":"X"}}],"edges":[{"id":"e1","source":"a","target":"ghost"}]}');
  await p.click('button:has-text("Replace canvas")'); await p.waitForTimeout(600);
  const crashed = !!(await p.$('text=Something went wrong'));
  await p.reload(); await p.waitForTimeout(1200);
  ok('bad import survives + reload', !crashed && !(await p.$('text=Something went wrong')));
  // 11 home keyboard row menu
  await p.goto(url); await p.waitForTimeout(800);
  if (await p.$('[aria-label="Back to all journeys"]')) { await p.click('[aria-label="Back to all journeys"]'); await p.waitForTimeout(400); }
  await p.focus('button[aria-label^="Actions for"] >> nth=1'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  const menuOpen = !!(await p.$('.menu')); const stillHome = !!(await p.$('.home'));
  ok('row menu via keyboard', menuOpen && stillHome);
  await p.keyboard.press('Escape');
  // 10 archive live confirm
  const liveRow = await p.$('tr:has(.st-live) button[aria-label^="Actions for"]'); await liveRow.click(); await p.click('.menu button:has-text("Archive")'); await p.waitForTimeout(200);
  ok('archive live asks confirmation', !!(await p.$('[role=dialog]:has-text("Archive")')));
  await p.keyboard.press('Escape');
  // 7 approval reset
  await p.click('tr:has-text("Welcome & app onboarding")'); await p.waitForTimeout(800);
  await p.click('button[aria-label="Review & publish"], button[aria-label="Publish"]'); await p.waitForTimeout(300);
  await p.click('button:has-text("Simulate approval")'); await p.waitForTimeout(200); await p.click('.modal-f button:has-text("Cancel")'); await p.waitForTimeout(200);
  await p.click('[aria-label="Fit to screen"]'); await p.waitForTimeout(400); await p.click('[data-testid="node-email"] >> nth=0', { force: true }); await p.waitForTimeout(450); await p.fill('aside.inspector input[aria-label="Step name"]', 'Renamed email'); await p.waitForTimeout(200);
  await p.click('button[aria-label="Review & publish"], button[aria-label="Publish"]'); await p.waitForTimeout(300);
  ok('approval reset after edit', !!(await p.$('.modal-f button:has-text("Request approval")')), await p.textContent('.modal-f'));
  await p.keyboard.press('Escape');
  // 17 1024
  await p.setViewportSize({ width: 1024, height: 768 }); await p.goto(url); await p.waitForTimeout(400);
  await p.click(`tr:has-text("Pre-trip upsell")`); await p.waitForTimeout(900);
  const tb = await p.evaluate(() => { const t = document.querySelector('.topbar'); const kids = [...t.querySelectorAll('button, input, .pill, .seg, .avatars')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()).filter(r => r.width); let ov = 0; for (let i = 0; i < kids.length; i++) for (let k = i + 1; k < kids.length; k++) { const a = kids[i], c = kids[k]; if (a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1 && !(a.left >= c.left && a.right <= c.right) && !(c.left >= a.left && c.right <= a.right)) ov++; } return { sw: t.scrollWidth, cw: t.clientWidth, ov }; });
  ok('1024 topbar fits', tb.sw <= tb.cw && tb.ov === 0, JSON.stringify(tb));
  await p.click('[aria-label="Fit to screen"]'); await p.waitForTimeout(400); await p.click(`[data-testid="node-email"] >> nth=0`); await p.waitForTimeout(500); await p.click('aside.inspector button:has-text("Edit message content")'); await p.waitForTimeout(500);
  ok('1024 composer shows tokens/test', await p.isVisible('text=Preview as traveler') && await p.isVisible('text=Send a test'));
  // --- this round: execution contract, measurement, personalisation, blank journeys ---
  // a fresh session: the checks above replaced the first sample journey with an imported one
  await ctx.close(); const ctx2 = await b.newContext({ viewport: { width: 1440, height: 900 } }); p = await ctx2.newPage();
  p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
  await p.goto(url); await p.waitForSelector('.react-flow__node'); await p.waitForTimeout(700);
  if (await p.$('[aria-label="Back to all journeys"]')) { await p.click('[aria-label="Back to all journeys"]'); await p.waitForSelector('.home'); }
  await p.click('button:has-text("Blank journey")'); await p.waitForSelector('.entry-picker');
  const blank = { nodes: await p.$$eval('.react-flow__node', e => e.length), checks: (await p.textContent('[data-tip="Journey checks"]')).trim(), choices: await p.$$eval('.entry-picker button', e => e.length) };
  await p.click('.entry-picker button:has-text("Audience entry")'); await p.waitForTimeout(400);
  ok('blank journey opens on a choice of entry types', blank.nodes === 0 && blank.choices === 6 && blank.checks === 'No steps yet' && !(await p.$('.entry-picker')) && (await p.$$('.react-flow__node')).length === 1, JSON.stringify(blank));
  await p.click('[aria-label="Back to all journeys"]'); await p.waitForSelector('.home');
  await p.click('tr:has-text("Abandoned checkout")'); await p.waitForSelector('.react-flow__node'); await p.waitForTimeout(600);
  // personalisation: a misspelt field is reported in the editor before it can be sent
  await p.click('[aria-label="Fit to screen"]'); await p.waitForTimeout(500);
  await p.click('[data-testid="node-email"] >> nth=0'); await p.waitForTimeout(500); await p.click('aside.inspector button:has-text("Edit message content")'); await p.waitForTimeout(500);
  const subject = await p.inputValue('#f-subject');
  await p.fill('#f-subject', 'Hi {{frist_name}}'); await p.waitForTimeout(300);
  const callout = (await p.textContent('.cmp-c .callout.err').catch(() => '')) || '';
  await p.fill('#f-subject', subject); await p.waitForTimeout(200); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  ok('unknown field in copy is reported before sending', /would not receive this message/.test(callout) && /frist_name/.test(callout), callout);
  // measurement: lift against the holdout, with an interval
  await p.keyboard.press('Escape'); await p.keyboard.press('3'); await p.waitForSelector('#incrementality');
  const inc = await p.textContent('#incrementality');
  ok('performance shows lift against the holdout with an interval', /holdout/i.test(inc) && /95% interval/.test(inc), inc.slice(0, 100));
  await p.keyboard.press('1'); await p.waitForTimeout(300);
  // versioning: publishing a change says what happens to travelers already in the journey
  await p.click('[data-testid="node-delay"]'); await p.keyboard.press('Delete'); await p.waitForTimeout(300);
  await p.click('button[aria-label="Publish changes"]'); await p.waitForTimeout(400);
  const impact = (await p.textContent('.modal .callout >> nth=-1')).trim();
  await p.click('.modal button:has-text("Move to next step")'); await p.waitForTimeout(200);
  const impact2 = (await p.textContent('.modal .callout >> nth=-1')).trim();
  ok('publish says what happens to travelers in flight', /travelers are in the journey now/.test(impact) && /exit/.test(impact) && impact2 !== impact, impact);
  await p.keyboard.press('Escape');
  console.table(res); if (errs.length) console.log('Errors logged by the page:', errs);
  const failed = res.filter(r => r.result === 'FAIL').length;
  console.log(`${res.length - failed}/${res.length} checks passed, ${errs.length} page errors`);
  await b.close(); process.exit(failed || errs.length ? 1 : 0);
})();
