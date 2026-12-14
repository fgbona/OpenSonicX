/**
 * The deterministic checks of the live tone eval. Pure functions over a normalized chain, so they
 * are tested offline (test/eval-checks.test.ts). They judge the shape of a tone by style rules
 * (gain staging, signal order, DSP budget), never by what any artist is supposed to have used.
 */

/** Requests one ask may use before it counts as wasteful. */
export const MAX_REQUESTS_PER_ASK = 3;
/** The drive used as a boost in a lead: low gain, high level. */
export const LEAD_BOOST_MAX_GAIN = 35;
export const LEAD_BOOST_MIN_VOLUME = 60;
/** An EQ band (a parameter that can go negative) stays within plus or minus this. */
export const EQ_BAND_LIMIT = 15;
/** The Matribox's DSP budget: blocks in the chain, and CAB/IR/CLONE among them. */
export const MATRIBOX_MAX_BLOCKS = 9;
export const MATRIBOX_MAX_CAB_IR_CLONE = 2;

/** Modules, as every pedal names them. A CLONE (NAM capture) stands in for the amp. */
const DRIVE = 'DRV';
const AMPS = ['AMP', 'CLONE'];
const AFTER_AMP = ['DLY', 'RVB'];
const CABS = ['CAB', 'IR'];
const GAIN_NAMES = ['gain', 'drive'];
const LEVEL_NAMES = ['volume', 'level'];

export interface EvalParam {
  readonly name: string;
  readonly value: number;
  readonly min?: number;
  readonly max?: number;
}

export interface EvalBlock {
  readonly module: string;
  readonly model: string;
  readonly on: boolean;
  readonly params: readonly EvalParam[];
}

export interface ToolCall {
  readonly name: string;
  readonly args: unknown;
  readonly ok: boolean;
  readonly text: string;
}

/** What one ask (one user message) did. */
export interface AskRun {
  readonly requests: number;
  readonly calls: readonly ToolCall[];
  /** The chain as the host has it after the ask. */
  readonly chain: readonly EvalBlock[];
}

export interface CheckContext {
  readonly rig: 'full' | 'amp-return';
  readonly pedal: 'matribox' | 'smart-box' | 'pocket-master';
  /** A lead tone: the drive in front of the amp is a boost. */
  readonly lead: boolean;
}

export type CheckResult = { readonly name: string; readonly status: 'pass' | 'fail' | 'skip'; readonly detail: string };

const result = (name: string, status: CheckResult['status'], detail = ''): CheckResult => ({ name, status, detail });
const lower = (s: string) => s.toLowerCase();
const isAmp = (b: EvalBlock) => AMPS.includes(b.module);
const param = (b: EvalBlock, names: readonly string[]) => b.params.find((p) => names.includes(lower(p.name)));

export function noCabInAmpReturn(run: AskRun, ctx: CheckContext): CheckResult {
  const name = 'no CAB/IR on with amp-return';
  if (ctx.rig !== 'amp-return') return result(name, 'skip', 'rig is full');
  const on = run.chain.filter((b) => b.on && CABS.includes(b.module));
  return on.length === 0 ? result(name, 'pass') : result(name, 'fail', on.map((b) => `${b.module} ${b.model}`).join(', '));
}

export function requestBudget(run: AskRun): CheckResult {
  const name = `at most ${MAX_REQUESTS_PER_ASK} requests, no repeated tool error`;
  const seen = new Set<string>();
  const repeated: string[] = [];
  for (const c of run.calls.filter((x) => !x.ok)) {
    const key = `${c.name}\n${c.text}`;
    if (seen.has(key)) repeated.push(c.name);
    seen.add(key);
  }
  if (run.requests > MAX_REQUESTS_PER_ASK) return result(name, 'fail', `${run.requests} requests`);
  return repeated.length > 0 ? result(name, 'fail', `repeated error from ${repeated.join(', ')}`) : result(name, 'pass', `${run.requests} requests`);
}

/** The drives and effects are placed against the first amp that is on. */
export function signalOrder(run: AskRun): CheckResult[] {
  const amp = run.chain.findIndex((b) => b.on && isAmp(b));
  if (amp < 0) return [result('drive before amp', 'skip', 'no amp on'), result('delay and reverb after amp', 'skip', 'no amp on')];
  const late = run.chain.filter((b, i) => b.on && b.module === DRIVE && i > amp);
  const early = run.chain.filter((b, i) => b.on && AFTER_AMP.includes(b.module) && i < amp);
  return [
    late.length === 0 ? result('drive before amp', 'pass') : result('drive before amp', 'fail', late.map((b) => b.model).join(', ')),
    early.length === 0 ? result('delay and reverb after amp', 'pass') : result('delay and reverb after amp', 'fail', early.map((b) => `${b.module} ${b.model}`).join(', ')),
  ];
}

export function leadBoost(run: AskRun, ctx: CheckContext): CheckResult {
  const name = `lead boost drive: Gain <= ${LEAD_BOOST_MAX_GAIN}, Volume >= ${LEAD_BOOST_MIN_VOLUME}`;
  if (!ctx.lead) return result(name, 'skip', 'not a lead');
  const amp = run.chain.findIndex((b) => b.on && isAmp(b));
  const drive = run.chain.find((b, i) => b.on && b.module === DRIVE && (amp < 0 || i < amp));
  if (!drive) return result(name, 'skip', 'no drive on');
  const gain = param(drive, GAIN_NAMES);
  const level = param(drive, LEVEL_NAMES);
  if (!gain || !level) return result(name, 'skip', `${drive.model} has no Gain/Volume`);
  const detail = `${drive.model}: Gain ${gain.value}, Volume ${level.value}`;
  return gain.value <= LEAD_BOOST_MAX_GAIN && level.value >= LEAD_BOOST_MIN_VOLUME ? result(name, 'pass', detail) : result(name, 'fail', detail);
}

export function eqWithinLimit(run: AskRun): CheckResult {
  const name = `EQ bands within +-${EQ_BAND_LIMIT}`;
  const bad = run.chain.filter((b) => b.on && b.module === 'EQ').flatMap((b) => b.params.filter((p) => (p.min ?? 0) < 0 && Math.abs(p.value) > EQ_BAND_LIMIT).map((p) => `${p.name} ${p.value}`));
  return bad.length === 0 ? result(name, 'pass') : result(name, 'fail', bad.join(', '));
}

export function matriboxBudget(run: AskRun, ctx: CheckContext): CheckResult[] {
  const blocks = `Matribox at most ${MATRIBOX_MAX_BLOCKS} blocks`;
  const cabs = `Matribox at most ${MATRIBOX_MAX_CAB_IR_CLONE} CAB/IR/CLONE`;
  if (ctx.pedal !== 'matribox') return [result(blocks, 'skip', 'not a Matribox'), result(cabs, 'skip', 'not a Matribox')];
  const n = run.chain.filter((b) => [...CABS, 'CLONE'].includes(b.module)).length;
  return [
    run.chain.length <= MATRIBOX_MAX_BLOCKS ? result(blocks, 'pass', `${run.chain.length} blocks`) : result(blocks, 'fail', `${run.chain.length} blocks`),
    n <= MATRIBOX_MAX_CAB_IR_CLONE ? result(cabs, 'pass', `${n}`) : result(cabs, 'fail', `${n}`),
  ];
}

export function runChecks(run: AskRun, ctx: CheckContext): CheckResult[] {
  return [noCabInAmpReturn(run, ctx), requestBudget(run), ...signalOrder(run), leadBoost(run, ctx), eqWithinLimit(run), ...matriboxBudget(run, ctx)];
}
