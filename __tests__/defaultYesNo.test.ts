// Copyright 2026 Qore Technologies, s.r.o.
import { describe, expect, it } from 'vitest';
import { defaultYesNo } from '../src/components/form/engine/readFirst';
import { DEFAULT_REQRAFT_LABELS } from '../src/helpers/reqraftLabels';

const uses = DEFAULT_REQRAFT_LABELS.formEngine.usesDefault;

describe('a default the form says under its boxes', () => {
  it('says a yes/no field as a statement about it, never "Uses Yes for Enabled?"', () => {
    expect(uses('Yes', 'Enabled?', true)).toBe('Enabled');
    expect(uses('No', 'Enabled?', false)).toBe('Not enabled');
    expect(uses('No', 'SSL only', false)).toBe('Not SSL only');
  });

  it('says any other field as a statement about it, never "Uses Simulate for Default mode"', () => {
    expect(uses('Qore', 'Language')).toBe('Language: Qore');
    expect(uses('Simulate', 'Default mode')).toBe('Default mode: Simulate');
    expect(uses('Qore')).toBe('Uses Qore');
    // a yes/no value with no field to name is the value
    expect(uses('Yes', undefined, true)).toBe('Uses Yes');
  });

  it('takes a yes/no value only from a yes/no field that holds true or false', () => {
    expect(defaultYesNo({ type: 'bool', value: true } as never, { type: 'bool' } as never)).toBe(true);
    expect(defaultYesNo({ type: 'boolean', value: false } as never, { type: 'boolean' } as never)).toBe(false);
    expect(defaultYesNo({ type: 'string', value: 'yes' } as never, { type: 'string' } as never)).toBeUndefined();
    expect(defaultYesNo({ type: 'bool', value: '$config:x' } as never, { type: 'bool' } as never)).toBeUndefined();
    expect(defaultYesNo(undefined, undefined)).toBeUndefined();
  });
});
