import FireOnce, { type FireOnceIdentifier, type WrappedFireOnceFunction } from '../../src/fire-once/fire-once.js';

const version: string = FireOnce.getVersion();
const types: readonly ('both' | 'start' | 'end' | 'debounce')[] = FireOnce.TYPES;

const fired: boolean = FireOnce.fire('scroll', () => {}, {
  period: 250,
  type: 'both',
  max_wait: 1000,
  on_error: (err: unknown) => { void err; },
});
const symFired: boolean = FireOnce.fire(Symbol('resize'), () => {}, { period: 100, type: 'debounce' });
const defaultFired: boolean = FireOnce.fire('default', () => {});
const onceFired: boolean = FireOnce.once('init', () => {}, { on_error: (err: unknown) => { void err; } });
const onceDefault: boolean = FireOnce.once(Symbol('init'), () => {});

const wrappedAuto: WrappedFireOnceFunction<(msg: string, count: number) => void, symbol> = FireOnce.wrap(
  (msg: string, count: number) => { void msg; void count; },
  { period: 200, type: 'debounce', max_wait: 500 }
);
const wrappedAutoRes: boolean = wrappedAuto('hello', 1);
const wrappedAutoId: symbol = wrappedAuto.identifier;
const wrappedAutoCancel: boolean = wrappedAuto.cancel();
const wrappedAutoFlush: boolean = wrappedAuto.flush();
const wrappedAutoPending: boolean = wrappedAuto.isPending();
const wrappedAutoActive: boolean = wrappedAuto.isActive();
const wrappedAutoRemaining: number = wrappedAuto.getRemainingMs();

const wrappedNamed = FireOnce.wrap(
  'save',
  function (this: { prefix: string }, value: number) { return `${this.prefix}:${value}`; },
  { period: 100, type: 'end' }
);
const ctx = { prefix: 'v', wrappedNamed };
const wrappedNamedRes: boolean = ctx.wrappedNamed(42);

const canceled: boolean = FireOnce.cancel('scroll');
const canceledAll: number = FireOnce.cancelAll();
const flushed: boolean = FireOnce.flush('scroll');
const pending: boolean = FireOnce.isPending('scroll');
const active: boolean = FireOnce.isActive('scroll');
const remaining: number = FireOnce.getRemainingMs('scroll');
const activeIds: FireOnceIdentifier[] = FireOnce.getActiveIdentifiers();
const unknownCb: () => unknown = () => 123;
const unknownFired: boolean = FireOnce.fire('unknown_cb', unknownCb, {
  period: undefined,
  type: undefined,
  max_wait: undefined,
  on_error: undefined,
});

void version;
void types;
void fired;
void symFired;
void defaultFired;
void onceFired;
void onceDefault;
void wrappedAutoRes;
void wrappedAutoId;
void wrappedAutoCancel;
void wrappedAutoFlush;
void wrappedAutoPending;
void wrappedAutoActive;
void wrappedAutoRemaining;
void wrappedNamedRes;
void canceled;
void canceledAll;
void flushed;
void pending;
void active;
void remaining;
void activeIds;
void unknownFired;

// @ts-expect-error FireOnce is static-only
new FireOnce();

// @ts-expect-error invalid identifier type
FireOnce.fire(123, () => {});

// @ts-expect-error invalid callback type
FireOnce.fire('id', 'not-a-function');

// @ts-expect-error unknown mode type
FireOnce.fire('id', () => {}, { type: 'unknown' });

// @ts-expect-error invalid period type
FireOnce.fire('id', () => {}, { period: '100' });

// @ts-expect-error invalid max_wait type
FireOnce.fire('id', () => {}, { max_wait: '500' });

// @ts-expect-error invalid on_error type
FireOnce.fire('id', () => {}, { on_error: true });

// @ts-expect-error once rejects period option
FireOnce.once('id', () => {}, { period: 100 });

// @ts-expect-error wrapped function checks argument types
wrappedAuto(123, 'wrong');

// @ts-expect-error cancel expects string or symbol
FireOnce.cancel(42);

// @ts-expect-error wrapped identifier is readonly
wrappedAuto.identifier = Symbol('other');

// @ts-expect-error getRemainingMs expects string or symbol
FireOnce.getRemainingMs(42);

// @ts-expect-error on_error does not accept null
FireOnce.fire('id', () => {}, { on_error: null });

// @ts-expect-error max_wait does not accept null
FireOnce.fire('id', () => {}, { max_wait: null });
