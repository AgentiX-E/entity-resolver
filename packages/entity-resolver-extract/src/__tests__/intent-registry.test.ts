/**
 * Custom intent registration.
 *
 * A caller-defined intent may omit synonyms entirely — the registry has to
 * accept it and still route by name, and the keyword scan has to walk past it
 * without assuming an alias list exists.
 */
import { describe, it, expect } from 'vitest';
import { registerIntent, resolveIntent, lookupIntent } from '../context/intent-context.js';

describe('registerIntent', () => {
  it('registers an intent that declares no synonyms', () => {
    registerIntent({ name: 'ticket', fields: [] });

    expect(lookupIntent('ticket')?.name).toBe('ticket');
  });

  it('resolves a custom intent by name and by synonym', () => {
    registerIntent({ name: 'shipment', fields: [], synonyms: ['发货', 'shipment'] });

    expect(resolveIntent('shipment', 'anything')?.intentName).toBe('shipment');
    expect(resolveIntent('发货', 'anything')?.intentName).toBe('shipment');
  });

  it('keeps scanning past an intent with no synonyms', () => {
    registerIntent({ name: 'noalias', fields: [] });

    // The hint matches nothing, so resolution falls through to the keyword
    // scan, which walks every registered intent — including `noalias`.
    const resolved = resolveIntent('no-such-intent', 'リマインダー');
    expect(resolved?.intentName).toBe('reminder');
  });
});
