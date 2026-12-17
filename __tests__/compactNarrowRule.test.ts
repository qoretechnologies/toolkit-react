// Copyright 2026 Qore Technologies, s.r.o.
import { describe, expect, it } from 'vitest';
import {
  CALM_ROW_TRAILING,
  COMPACT_MIN_VALUE_WIDTH,
  COMPACT_ROW_GAP,
  COMPACT_ROW_PAD_X,
  isCompactNarrow,
  LABEL_AFFORDANCE_WIDTH,
  LABEL_COL_MAX,
  LABEL_COLUMN_MIN,
} from '../src/components/form/engine/compactRowStyles';

/**
 * The narrow-row rule: a compact form stacks its rows where a value would have under 320px beside
 * the label column it is laid out with, not at one form width whatever its labels. The FormEngine stories (A Row
 * Stacks Where Its Value Would Be Narrow, and those after it) measure the layout; these hold the rule's edges.
 */
const widestColumn = LABEL_COL_MAX + LABEL_AFFORDANCE_WIDTH;
const narrowestColumn = LABEL_COLUMN_MIN;
const besideTheLabel = (column: number) => column + COMPACT_ROW_GAP + 2 * COMPACT_ROW_PAD_X;

describe('a compact form stacks its rows', () => {
  it('where its value would have less than the least room beside its label', () => {
    const edge = besideTheLabel(widestColumn) + COMPACT_MIN_VALUE_WIDTH;

    expect(isCompactNarrow(edge - 1, widestColumn)).toBe(true);
    expect(isCompactNarrow(edge, widestColumn)).toBe(false);
  });

  it('by its labels: long ones under about 600px, short ones under about 500px', () => {
    expect(isCompactNarrow(560, widestColumn)).toBe(true);
    expect(isCompactNarrow(700, widestColumn)).toBe(false);
    expect(isCompactNarrow(560, narrowestColumn)).toBe(false);
    expect(isCompactNarrow(440, narrowestColumn)).toBe(true);
    expect(besideTheLabel(widestColumn) + COMPACT_MIN_VALUE_WIDTH).toBeGreaterThan(580);
    // the widest column holds the help button at its real width, 26px, which moved the edge from 606
    expect(besideTheLabel(widestColumn) + COMPACT_MIN_VALUE_WIDTH).toBeLessThan(630);
    expect(besideTheLabel(narrowestColumn) + COMPACT_MIN_VALUE_WIDTH).toBeGreaterThan(480);
    expect(besideTheLabel(narrowestColumn) + COMPACT_MIN_VALUE_WIDTH).toBeLessThan(520);
  });

  it('calm: beside what its rows always have after the value, their dot slot and ⋯, about 64px sooner', () => {
    const calmEdge = (column: number) =>
      besideTheLabel(column) + CALM_ROW_TRAILING + COMPACT_ROW_GAP + COMPACT_MIN_VALUE_WIDTH;
    expect(isCompactNarrow(calmEdge(widestColumn) - 1, widestColumn, CALM_ROW_TRAILING)).toBe(true);
    expect(isCompactNarrow(calmEdge(widestColumn), widestColumn, CALM_ROW_TRAILING)).toBe(false);
    expect(CALM_ROW_TRAILING + COMPACT_ROW_GAP).toBe(64);
    // long labels at 600px stack, short ones keep the value beside them; long ones at 700px too
    expect(isCompactNarrow(600, widestColumn, CALM_ROW_TRAILING)).toBe(true);
    expect(isCompactNarrow(600, narrowestColumn, CALM_ROW_TRAILING)).toBe(false);
    expect(isCompactNarrow(700, widestColumn, CALM_ROW_TRAILING)).toBe(false);
    expect(isCompactNarrow(440, narrowestColumn, CALM_ROW_TRAILING)).toBe(true);
  });

  it('at any width a phone has', () => {
    for (const width of [320, 360, 390, 430]) {
      expect(isCompactNarrow(width, narrowestColumn)).toBe(true);
    }
  });
});
