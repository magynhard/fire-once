const fs = require('fs');
const path = require('path');
const vm = require('vm');

const bundles = [
    'dist/fire-once.js',
    'dist/fire-once.min.js',
];

function loadBrowserBundle(relativePath) {
    const code = fs.readFileSync(path.resolve(__dirname, '..', relativePath), 'utf8');
    const context = {
        Array,
        Date,
        Map,
        Object,
        Number,
        TypeError,
        RangeError,
        Error,
        Symbol,
        Math,
        Infinity,
        setTimeout,
        clearTimeout,
        console,
    };
    context.globalThis = context;
    vm.createContext(context);
    vm.runInContext(`${code}\nthis.FireOnce = FireOnce;`, context);
    return context;
}

describe('dist browser bundles', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it('does not attach FireOnce to globalThis in Node.js CommonJS environment', () => {
        expect(globalThis.FireOnce).toBeUndefined();
    });

    for (const bundlePath of bundles) {
        it(`loads and works in an isolated browser-like vm context: ${bundlePath}`, () => {
            const context = loadBrowserBundle(bundlePath);
            const { FireOnce } = context;

            expect(context.globalThis.FireOnce).toBe(FireOnce);
            expect(FireOnce.getVersion()).toBe('0.1.0');
            expect(FireOnce.TYPES).toEqual(['both', 'start', 'end', 'debounce']);

            const results = [];
            expect(FireOnce.fire('vm_both', () => results.push(1), { period: 200 })).toBe(true);
            expect(FireOnce.fire('vm_both', () => results.push(2), { period: 200 })).toBe(false);
            expect(FireOnce.isPending('vm_both')).toBe(true);
            expect(FireOnce.isActive('vm_both')).toBe(true);
            expect(FireOnce.getActiveIdentifiers()).toEqual(['vm_both']);
            expect(FireOnce.getRemainingMs('vm_both')).toBe(200);

            vi.advanceTimersByTime(200);
            expect(results).toEqual([1, 2]);
            expect(FireOnce.isPending('vm_both')).toBe(false);

            FireOnce.fire('vm_end', () => results.push('end'), { period: 100, type: 'end' });
            expect(FireOnce.flush('vm_end')).toBe(true);
            expect(results).toEqual([1, 2, 'end']);

            const wrapped = FireOnce.wrap((v) => results.push(v), { period: 100, type: 'debounce', max_wait: 200 });
            expect(wrapped('wrapped')).toBe(false);
            expect(wrapped.isPending()).toBe(true);
            expect(wrapped.flush()).toBe(true);
            expect(results).toEqual([1, 2, 'end', 'wrapped']);

            expect(FireOnce.once('vm_once', () => results.push('once'))).toBe(true);
            expect(FireOnce.once('vm_once', () => results.push('never'))).toBe(false);
            expect(FireOnce.getRemainingMs('vm_once')).toBe(Infinity);
            expect(FireOnce.cancel('vm_once')).toBe(true);

            const caught = [];
            FireOnce.fire('vm_err', () => { throw new Error('vm-boom'); }, {
                period: 50,
                on_error: (err) => caught.push(err.message),
            });
            expect(caught).toEqual(['vm-boom']);

            FireOnce.fire('vm_cancel', () => results.push('never'), { period: 100, type: 'debounce' });
            expect(FireOnce.cancel('vm_cancel')).toBe(true);
            vi.advanceTimersByTime(200);
            expect(results).toEqual([1, 2, 'end', 'wrapped', 'once']);
        });

        it(`attaches globalThis.FireOnce even when module exists globally and avoids leaking FIRE_ONCE_MAX_TIMER_DELAY: ${bundlePath}`, () => {
            const code = fs.readFileSync(path.resolve(__dirname, '..', bundlePath), 'utf8');
            const context = {
                Array,
                Date,
                Map,
                Object,
                Number,
                TypeError,
                RangeError,
                Error,
                Symbol,
                Math,
                Infinity,
                performance: { now: () => Date.now() },
                module: { exports: {} },
                setTimeout,
                clearTimeout,
                console,
            };
            context.globalThis = context;
            vm.createContext(context);
            vm.runInContext(code, context);

            expect(context.globalThis.FireOnce).toBeDefined();
            expect(context.globalThis.FireOnce.getVersion()).toBe('0.1.0');
            expect(vm.runInContext('typeof FIRE_ONCE_MAX_TIMER_DELAY', context)).toBe('undefined');
        });

        it(`falls back to window.FireOnce when globalThis is unavailable: ${bundlePath}`, () => {
            const code = fs.readFileSync(path.resolve(__dirname, '..', bundlePath), 'utf8');
            const win = {};
            const context = {
                Array,
                Date,
                Map,
                Object,
                Number,
                TypeError,
                RangeError,
                Error,
                Symbol,
                Math,
                Infinity,
                globalThis: undefined,
                window: win,
                setTimeout,
                clearTimeout,
                console,
            };
            vm.createContext(context);
            vm.runInContext(code, context);

            expect(win.FireOnce).toBeDefined();
            expect(win.FireOnce.getVersion()).toBe('0.1.0');
        });
    }
});
