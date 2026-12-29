/**
 * Test ES module default import (mjs).
 */
import FireOnce from '../../src/fire-once/fire-once.js';

describe('FireOnce ESM import', () => {
    it('exports FireOnce static API cleanly', () => {
        expect(typeof FireOnce.fire).toBe('function');
        expect(typeof FireOnce.once).toBe('function');
        expect(typeof FireOnce.wrap).toBe('function');
        expect(typeof FireOnce.cancel).toBe('function');
        expect(typeof FireOnce.cancelAll).toBe('function');
        expect(typeof FireOnce.flush).toBe('function');
        expect(typeof FireOnce.isPending).toBe('function');
        expect(typeof FireOnce.isActive).toBe('function');
        expect(typeof FireOnce.getRemainingMs).toBe('function');
        expect(typeof FireOnce.getActiveIdentifiers).toBe('function');
        expect(FireOnce.getVersion()).toBe('0.1.0');
        expect(globalThis.FireOnce).toBeUndefined();
    });
});
