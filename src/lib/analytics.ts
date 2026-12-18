// Sample analytics, derived from one simulated traveler-level log.
//
// Nothing here is real data. A deterministic population of travelers is walked through the journey, one at a time, and
// every figure the app shows (step counts, connection traffic, message funnel, bookings, revenue, lift, split results,
// daily trend) is a tally over that same walk. Totals therefore reconcile by construction; tests/analytics.property.test.ts
// checks that they do.
import type { Journey, JNode } from './types';
import { defOf, segmentSize, eventVolume } from './catalog';
import { PREDICTIVE } from './data';

export interface NodeStats {
  entered: number; current: number; exited?: number; branch?: Record<string, number>;
  sent?: number; delivered?: number; opened?: number; clicked?: number; bounced?: number; unsub?: number;
  /** bookings attributed to this step: last message delivered before the booking (message steps), or travelers arriving already booked (goal steps) */
  converted?: number; revenue?: number; convRate?: number;
}
export interface SplitArm { id: string; label: string; control: boolean; entered: number; bookings: number; rate: number; expectedShare: number; /** difference in booking rate against the control (or first) path, on simulated travelers */ vsBase: { diff: number; ci: [number, number]; significant: boolean } | null }
export interface SplitReport {
  nodeId: string; arms: SplitArm[];
  /** sample ratio mismatch: is the observed split consistent with the intended one? null when the split has no fixed ratio (bandit) */
  srm: { chi2: number; p: number; ok: boolean } | null;
}
export interface Totals {
  /** everyone assigned on entry: treated + holdout */
  entered: number; treated: number; holdout: number; control: number;
  sent: number; active: number;
  /** bookings by treated travelers, analysed by assignment whether or not a message reached them */
  conversions: number; holdoutConversions: number; unattributed: number;
  revenue: number; unattributedRevenue: number;
  convRate: number; controlRate: number;
  /** relative lift of treated over holdout, and the absolute difference in booking rate with its 95% interval */
  lift: number; diff: number; ci: [number, number]; significant: boolean; confidence: number;
  incremental: number; incrementalCi: [number, number];
  series: { entered: number; converted: number }[];
  /** each simulated traveler stands for this many (1 unless the audience is larger than MAX_SIMULATED) */
  weight: number;
  /** travelers actually simulated; every statistical test and interval is computed on these, never on scaled counts */
  simulated: number;
}
export interface Stats { byNode: Record<string, NodeStats>; edgeFlow: Record<string, number>; totals: Totals; splits: SplitReport[] }

export const hash = (str: string) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h); };
export const rnd = (seed: number) => { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const mulberry = (a: number) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const CHANNEL_RATES: Record<string, [number, number, number]> = { // delivered, opened | delivered, clicked | delivered
  email: [0.982, 0.41, 0.064], push: [0.91, 0.088, 0.055], sms: [0.97, 0.9, 0.071], whatsapp: [0.95, 0.83, 0.16], chat_apps: [0.95, 0.78, 0.13],
  in_app: [1, 0.62, 0.11], web_push: [0.88, 0.06, 0.035], onsite: [1, 0.48, 0.04], content_card: [1, 0.33, 0.07],
};
/** How many simulated travelers at most; beyond this each one stands for several. Chosen by measurement, see docs/findings.md. */
export let MAX_SIMULATED = 100000;
/** For measurements only. */
export const setMaxSimulated = (n: number) => { MAX_SIMULATED = n; };

/** Travelers entering through one trigger over `days`. */
export function entryVolume(n: JNode, j: Journey, days: number): number {
  const c = n.data.config; const r = rnd(hash(n.data.kind + n.data.label) + j.seed)(); const scale = days / 30;
  let base: number;
  if (n.data.kind === 'trigger_segment') base = segmentSize(c.segment) * (c.cadence === 'once' ? 0.92 : 0.18) * scale;
  else if (n.data.kind === 'trigger_event') base = eventVolume(c.event) * 0.32 * scale * (c.propFilters?.length ? 0.7 : 1);
  else if (n.data.kind === 'trigger_audience_change') base = segmentSize(c.segment) * 0.03 * scale;
  else base = 26000 * scale;
  return Math.max(0, Math.round(base * (0.85 + r * 0.3)));
}

/** Split whole units by shares with the largest-remainder method, so parts always add up to the total. */
export function apportion(total: number, shares: number[]): number[] {
  const sum = shares.reduce((a, b) => a + Math.max(0, b), 0);
  if (!(sum > 0) || !(total > 0)) return shares.map(() => 0);
  const raw = shares.map(s => (Math.max(0, s) / sum) * total); const out = raw.map(Math.floor);
  let left = Math.round(total) - out.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - Math.floor(v), i] as const).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out;
}

/* ---- statistics ---- */
function lnGamma(x: number): number {
  const c = [76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
  let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t); let s = 1.000000000190015;
  for (let i = 0; i < 6; i++) s += c[i] / ++y;
  return -t + Math.log(2.5066282746310005 * s / x);
}
/** Upper tail of the chi-squared distribution: P(X >= x) with k degrees of freedom. */
export function chi2Tail(x: number, k: number): number {
  if (!(x > 0) || !(k > 0)) return 1;
  const a = k / 2, z = x / 2;
  if (z < a + 1) { let sum = 1 / a, term = sum; for (let n = 1; n < 500; n++) { term *= z / (a + n); sum += term; if (Math.abs(term) < Math.abs(sum) * 1e-12) break; } return Math.max(0, 1 - sum * Math.exp(-z + a * Math.log(z) - lnGamma(a))); }
  let b = z + 1 - a, c = 1e300, d = 1 / b, h = d;
  for (let i = 1; i < 500; i++) { const an = -i * (i - a); b += 2; d = an * d + b; if (Math.abs(d) < 1e-300) d = 1e-300; c = b + an / c; if (Math.abs(c) < 1e-300) c = 1e-300; d = 1 / d; const del = d * c; h *= del; if (Math.abs(del - 1) < 1e-12) break; }
  return Math.min(1, Math.exp(-z + a * Math.log(z) - lnGamma(a)) * h);
}
/** Sample ratio mismatch check. `ok` is false when a split this lopsided would happen by chance less than once in a thousand. */
export function srmCheck(observed: number[], expectedShares: number[]): { chi2: number; p: number; ok: boolean } {
  const n = observed.reduce((a, b) => a + b, 0); const s = expectedShares.reduce((a, b) => a + b, 0);
  if (!(n > 0) || !(s > 0) || observed.length < 2) return { chi2: 0, p: 1, ok: true };
  let chi2 = 0; let df = -1;
  observed.forEach((o, i) => { const e = (expectedShares[i] / s) * n; if (e > 0) { chi2 += (o - e) ** 2 / e; df++; } else if (o > 0) chi2 = Infinity; });
  const p = chi2 === Infinity ? 0 : chi2Tail(chi2, Math.max(1, df));
  return { chi2, p, ok: p >= 0.001 };
}
/** Difference between two booking rates with a 95% interval (normal approximation). */
export function rateDiff(b1: number, n1: number, b0: number, n0: number): { diff: number; ci: [number, number]; significant: boolean } {
  if (!(n1 > 0) || !(n0 > 0)) return { diff: 0, ci: [0, 0], significant: false };
  const p1 = b1 / n1, p0 = b0 / n0; const se = Math.sqrt((p1 * (1 - p1)) / n1 + (p0 * (1 - p0)) / n0);
  const diff = p1 - p0; const ci: [number, number] = [diff - 1.96 * se, diff + 1.96 * se];
  return { diff, ci, significant: ci[0] > 0 || ci[1] < 0 };
}

/* ---- the walk ---- */
const K_CH = 1, K_DELAY = 2, K_WAIT = 3, K_GOAL = 4, K_EXIT = 5, K_JUMP = 6, K_SPLIT = 7, K_ENTRY = 8, K_OTHER = 0;

export function computeStats(j: Journey, days: number): Stats {
  const flow = j.nodes.filter(n => n.type === 'journey');
  const N = flow.length; const idx = new Map(flow.map((n, i) => [n.id, i]));
  const goalEvent = j.settings.goal.event;
  const exitOnBooking = !!goalEvent && (j.settings.goal.exitOnGoal || j.settings.exitCriteria.events.includes(goalEvent));
  const controlPct = Math.max(0, Math.min(100, j.settings.audience.controlGroupPct || 0)) / 100;

  // ---- per-step plan: outputs, where each leads, and seeded rates ----
  const kind = new Uint8Array(N); const outs: string[][] = []; const nextOf: number[][] = []; const edgeOf: (string | null)[][] = [];
  const shares: number[][] = []; const cum: number[][] = []; const cur = new Float64Array(N);
  const rate = new Float64Array(N * 4); // reach, delivered, opened|delivered, clicked|opened
  const marketing = new Uint8Array(N); const fallback = new Uint8Array(N); const goalExit = new Uint8Array(N); const waitsForGoal = new Uint8Array(N);
  const jumpTo = new Int32Array(N).fill(-1); const maxLoops = new Int32Array(N); const splitCtl: boolean[][] = []; const fixedRatio = new Uint8Array(N);
  flow.forEach((n, i) => {
    const d = defOf(n.data.kind)!; const c = n.data.config;
    const R = rnd(hash(n.data.kind + n.data.label + j.edges.findIndex(e => e.target === n.id)) + j.seed * 7);
    const o = d.outputs(c).map(x => x.id); outs.push(o);
    nextOf.push(o.map(h => { const e = j.edges.find(x => x.source === n.id && (x.sourceHandle || 'next') === h); return e && idx.has(e.target) ? idx.get(e.target)! : -1; }));
    edgeOf.push(o.map(h => j.edges.find(x => x.source === n.id && (x.sourceHandle || 'next') === h)?.id ?? null));
    let sh: number[] = o.map(() => 1 / Math.max(1, o.length)); splitCtl.push([]);
    if (d.isEntry) kind[i] = K_ENTRY;
    else if (d.isChannel) {
      kind[i] = K_CH; const [dl, op, cl] = CHANNEL_RATES[n.data.kind] || [0.95, 0.3, 0.05];
      rate[i * 4] = 0.86 + R() * 0.1; rate[i * 4 + 1] = dl; rate[i * 4 + 2] = Math.min(1, op * (0.9 + R() * 0.2)); rate[i * 4 + 3] = Math.min(0.95, (cl * (0.85 + R() * 0.3)) / Math.max(0.01, op));
      marketing[i] = c.messageType === 'transactional' ? 0 : 1; fallback[i] = c.fallback ? 1 : 0;
    } else if (n.data.kind === 'delay') { kind[i] = K_DELAY; cur[i] = 0.025 + R() * 0.035; }
    else if (n.data.kind === 'wait_event') { kind[i] = K_WAIT; cur[i] = 0.025 + R() * 0.035; const y = 0.05 + R() * 0.07; sh = [y, 1 - y]; waitsForGoal[i] = c.event === goalEvent ? 1 : 0; }
    else if (n.data.kind === 'goal') { kind[i] = K_GOAL; goalExit[i] = c.exit ? 1 : 0; }
    else if (n.data.kind === 'exit' || n.data.kind === 'move_journey') kind[i] = K_EXIT;
    else if (n.data.kind === 'jump') { kind[i] = K_JUMP; jumpTo[i] = idx.has(c.target) ? idx.get(c.target)! : -1; maxLoops[i] = Math.max(0, Number(c.maxLoops) || 0); }
    else if (n.data.kind === 'condition') { const y = 0.3 + R() * 0.4; sh = [y, 1 - y]; }
    else if (n.data.kind === 'ab_split') { kind[i] = K_SPLIT; fixedRatio[i] = 1; sh = c.variants.map((v: any) => Math.max(0, Number(v.weight) || 0)); splitCtl[i] = c.variants.map((v: any) => !!v.control); }
    else if (n.data.kind === 'experiment') { kind[i] = K_SPLIT; fixedRatio[i] = c.mode === 'bandit' ? 0 : 1; sh = c.mode === 'bandit' ? o.map((_, k) => (k === 0 ? 2 : 1)) : o.map(() => 1); splitCtl[i] = o.map(() => false); }
    else if (n.data.kind === 'predictive_split') { const b = PREDICTIVE.find(p => p.key === c.model)?.buckets.length || o.length; sh = [0.2, 0.35, 0.45].slice(0, b); while (sh.length < o.length) sh.push(0.2); }
    else if (o.length > 1 && n.data.kind !== 'webhook') sh = o.map(() => 0.4 + R());
    else if (n.data.kind === 'webhook') sh = [0.985, 0.015];
    const tot = sh.reduce((a, b) => a + b, 0) || 1; sh = sh.map(x => x / tot); shares.push(sh);
    let acc = 0; cum.push(sh.map(x => (acc += x)));
  });

  // ---- population ----
  const entries = flow.map((n, i) => (kind[i] === K_ENTRY ? i : -1)).filter(i => i >= 0);
  const volumes = entries.map(i => entryVolume(flow[i], j, days));
  const want = volumes.reduce((a, b) => a + b, 0);
  const weight = Math.max(1, Math.ceil(want / MAX_SIMULATED));
  const K = Math.round(want / weight);
  const perEntry = apportion(K, volumes);
  const D = Math.max(1, Math.min(days, 90)); const wk = [0.92, 1.0, 1.04, 1.02, 1.1, 0.86, 0.8];
  const dayCum: number[] = []; { let a = 0; for (let d = 0; d < D; d++) dayCum.push((a += wk[d % 7])); }

  // ---- tallies (in simulated travelers; multiplied by `weight` at the end) ----
  const entered = new Int32Array(N), current = new Int32Array(N), exited = new Int32Array(N), sent = new Int32Array(N), delivered = new Int32Array(N), opened = new Int32Array(N), clicked = new Int32Array(N), unsub = new Int32Array(N), conv = new Int32Array(N);
  const revenue = new Float64Array(N); const branch: Int32Array[] = outs.map(o => new Int32Array(o.length)); const armBook: Int32Array[] = outs.map(o => new Int32Array(o.length));
  const eflow = new Map<string, number>(); j.edges.forEach(e => eflow.set(e.id, 0));
  const sEntered = new Int32Array(D), sConv = new Int32Array(D);
  let treated = 0, holdout = 0, bookT = 0, bookH = 0, unattr = 0, revT = 0, revUnattr = 0;
  const p0 = 0.012 + ((j.seed * 37) % 17) / 1000; // baseline booking rate, the same for treated and holdout
  const loops = new Int32Array(N); const armsSeen: number[] = []; const jumped = new Int32Array(N);
  const seedBase = hash(`${j.seed}:${days}`);

  let t = 0;
  for (let ei = 0; ei < entries.length; ei++) for (let q = 0; q < perEntry[ei]; q++, t++) {
    const r = mulberry(seedBase + Math.imul(t + 1, 2654435761));
    const u = r();                      // latent: this traveler books if u < their booking probability
    const dr = r() * dayCum[D - 1]; let day = 0; while (dayCum[day] < dr) day++;
    sEntered[day]++;
    if (r() < controlPct) { holdout++; if (u < p0) { bookH++; } continue; }
    treated++;
    let p = p0, booked = false, last = -1, at = entries[ei], steps = 0; armsSeen.length = 0; loops.fill(0);
    while (at >= 0 && steps++ < 400) {
      entered[at]++;
      const k = kind[at]; let h = 0; // output taken
      if (booked && exitOnBooking && k !== K_GOAL && k !== K_ENTRY) { exited[at]++; break; } // exit criteria: no step acts after the booking
      if (k === K_CH) {
        if (r() >= rate[at * 4]) { if (fallback[at]) h = 1; } // unreachable: skipped, or the fallback path
        else {
          sent[at]++;
          if (r() < rate[at * 4 + 1]) {
            delivered[at]++; last = at; p += 0.0015;
            if (r() < rate[at * 4 + 2]) { opened[at]++; p += 0.005; if (r() < rate[at * 4 + 3]) { clicked[at]++; p += 0.05; } }
            if (marketing[at] && r() < 0.0019) unsub[at]++;
          }
        }
      } else if (k === K_DELAY) { if (r() < cur[at]) { current[at]++; break; } }
      else if (k === K_WAIT) {
        if (r() < cur[at]) { current[at]++; break; }
        if (waitsForGoal[at]) { if (u < p * 0.6) { booked = true; h = 0; } else h = 1; } else h = r() < shares[at][0] ? 0 : 1;
      } else if (k === K_GOAL) { if (booked) { conv[at]++; if (goalExit[at] || exitOnBooking) { exited[at]++; break; } } }
      else if (k === K_EXIT) { exited[at]++; break; }
      else if (k === K_JUMP) { if (jumpTo[at] < 0 || ++loops[at] > maxLoops[at]) { exited[at]++; break; } jumped[at]++; at = jumpTo[at]; continue; }
      else if (outs[at].length > 1) { const x = r(); const c = cum[at]; while (h < c.length - 1 && x >= c[h]) h++; if (k === K_SPLIT) armsSeen.push(at, h); }
      if (!outs[at].length) { exited[at]++; break; }
      branch[at][h]++;
      const e = edgeOf[at][h]; if (e) eflow.set(e, eflow.get(e)! + 1);
      at = nextOf[at][h];
    }
    if (at >= 0 && steps > 400) { entered[at]++; exited[at]++; } // safety stop inside an unbounded loop
    if (!booked && u < p) booked = true; // booked later, within the conversion window
    if (booked) {
      bookT++; sConv[day]++;
      const value = 380 + r() * 260; revT += value;
      if (last >= 0) { conv[last]++; revenue[last] += value; } else { unattr++; revUnattr += value; }
      for (let a = 0; a < armsSeen.length; a += 2) armBook[armsSeen[a]][armsSeen[a + 1]]++;
    }
  }

  // ---- report ----
  const W = weight; const byNode: Record<string, NodeStats> = {}; const edgeFlow: Record<string, number> = {};
  eflow.forEach((v, id) => (edgeFlow[id] = v * W));
  const splits: SplitReport[] = [];
  flow.forEach((n, i) => {
    const d = defOf(n.data.kind)!; const st: NodeStats = { entered: entered[i] * W, current: current[i] * W, exited: exited[i] * W, branch: {} };
    outs[i].forEach((h, k) => (st.branch![h] = branch[i][k] * W));
    if (kind[i] === K_JUMP) { st.branch!.jump = jumped[i] * W; edgeFlow['jump_' + n.id] = jumped[i] * W; }
    if (kind[i] === K_CH) {
      st.sent = sent[i] * W; st.delivered = delivered[i] * W; st.opened = opened[i] * W; st.clicked = clicked[i] * W; st.bounced = (sent[i] - delivered[i]) * W; st.unsub = unsub[i] * W;
      st.converted = conv[i] * W; st.revenue = Math.round(revenue[i] * W); st.convRate = delivered[i] ? conv[i] / delivered[i] : undefined;
    } else if (kind[i] === K_GOAL) { st.converted = conv[i] * W; st.convRate = entered[i] ? conv[i] / entered[i] : undefined; }
    else if (kind[i] === K_WAIT) { st.converted = branch[i][0] * W; }
    byNode[n.id] = st;
    if (kind[i] === K_SPLIT) {
      const labels = d.outputs(n.data.config);
      const bi = Math.max(0, splitCtl[i].findIndex(Boolean));
      const arms: SplitArm[] = outs[i].map((h, k) => ({ id: h, label: labels[k].label.split(' · ')[0], control: !!splitCtl[i][k], entered: branch[i][k] * W, bookings: armBook[i][k] * W, rate: branch[i][k] ? armBook[i][k] / branch[i][k] : 0, expectedShare: shares[i][k], vsBase: k === bi ? null : rateDiff(armBook[i][k], branch[i][k], armBook[i][bi], branch[i][bi]) }));
      splits.push({ nodeId: n.id, arms, srm: fixedRatio[i] ? srmCheck(Array.from(branch[i]), arms.map(a => a.expectedShare)) : null });
    }
  });
  const nT = treated * W, nH = holdout * W, bT = bookT * W, bH = bookH * W;
  const convRate = nT ? bT / nT : 0, controlRate = nH ? bH / nH : 0;
  const rd = rateDiff(bookT, treated, bookH, holdout); // on simulated travelers, not scaled counts
  const z = rd.ci[1] > rd.ci[0] ? Math.abs(rd.diff) / ((rd.ci[1] - rd.ci[0]) / 3.92) : 0;
  const totals: Totals = {
    entered: nT + nH, treated: nT, holdout: nH, control: controlPct,
    sent: sent.reduce((a, b) => a + b, 0) * W, active: current.reduce((a, b) => a + b, 0) * W,
    conversions: bT, holdoutConversions: bH, unattributed: unattr * W,
    revenue: Math.round(revT * W), unattributedRevenue: Math.round(revUnattr * W),
    convRate, controlRate, lift: controlRate ? convRate / controlRate - 1 : 0, diff: rd.diff, ci: rd.ci, significant: rd.significant,
    confidence: nH ? Math.min(0.999, 1 - 2 * (1 - normCdf(z))) : 0,
    incremental: Math.round(rd.diff * nT), incrementalCi: [Math.round(rd.ci[0] * nT), Math.round(rd.ci[1] * nT)],
    series: Array.from(sEntered, (e, d) => ({ entered: e * W, converted: sConv[d] * W })), weight: W, simulated: treated + holdout,
  };
  return { byNode, edgeFlow, totals, splits };
}
function normCdf(z: number): number { const t = 1 / (1 + 0.2316419 * Math.abs(z)); const d = 0.3989423 * Math.exp((-z * z) / 2); const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return z > 0 ? 1 - p : p; }
