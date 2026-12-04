// Copyright 2026 Qore Technologies, s.r.o.
/*
 * A picker row leads with the name a reader looks for: a field named by a word from code ("pos") that says a short
 * name of its own ("Position") is listed as "Position", with "pos" after it in the code font (`readableName`).
 */
import { describe, expect, it } from 'vitest';
import { readableName } from '../src/components/form/fields/template/TemplatePicker';
import { ITemplateNode } from '../src/helpers/templateTree';

const node = (label: string, description?: string) =>
  ({ id: label, label, description, kind: 'field', trail: [], trailIds: [] }) as unknown as ITemplateNode;

describe("a picker row's name", () => {
  it('is the short name a field says of itself, where its label is a word from code', () => {
    expect(readableName(node('pos', 'Position'), false)).toBe('Position');
    expect(readableName(node('liefertermin', 'Delivery date'), false)).toBe('Delivery date');
    expect(readableName(node('customer.name', 'Customer name'), false)).toBe('Customer name');
  });

  it('stays its label where that is already words, where it says a sentence, and on a group', () => {
    expect(readableName(node('Current Timestamp', 'The current timestamp'), false)).toBeUndefined();
    expect(readableName(node('ts', 'The current timestamp as a date/time value.'), false)).toBeUndefined();
    expect(readableName(node('pos', 'Position'), true)).toBeUndefined();
    expect(readableName(node('pos'), false)).toBeUndefined();
    expect(readableName(node('pos', 'pos'), false)).toBeUndefined();
  });
});
