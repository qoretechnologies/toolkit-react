import React from 'react';
import type { IFormEngineToolbarParts } from './FormEngine';
import { createContext } from 'use-context-selector';

/** Compact field sort modes (Fields menu → "Sort by"). 'schema' keeps the
 * schema's declared order (the default); the others reorder fields WITHIN each
 * group, with schema order as the stable tiebreaker. */
export type TCompactSort = 'schema' | 'alpha' | 'alpha-desc' | 'unset' | 'invalid';

/**
 * A form's own words for its readiness line's state (`FormEngine readinessLabels`), in place of the app-wide "Ready" and
 * "Incomplete": the first page of a form that goes on to a second is set, not ready ("This page is set").
 */
export interface IFormReadinessLabels {
  /** Said when nothing in the form needs anything. Default: the labels' `formEngine.ready` ("Ready"). */
  complete?: string;
  /** Said while something does. Default: the labels' `formEngine.incomplete` ("Incomplete"). */
  incomplete?: string;
}

/** A not-yet-selected optional field offered in the compact "Fields" menu. */
export interface ICompactToolbarOptionalField {
  value: string;
  display_name?: string;
  short_desc?: string;
  disabled?: boolean;
}

/**
 * The closure surface the extracted `CompactToolbar` reads through context.
 * Assembled (memoised) by `FormEngine` and provided around the compact render,
 * so the toolbar — which Reqore instantiates as a panel header action — can
 * reach the form's state/handlers without threading a props bag through the
 * `actions` descriptor. Primitives (counts, booleans) are passed pre-computed
 * to keep the toolbar decoupled from FormEngine's internals.
 */
export interface ICompactToolbarContext {
  readOnly?: boolean;
  /** Which parts to render, already resolved from the engine's `compactToolbar`
   *  prop — every key present, no undefined to re-default here. */
  parts: Required<IFormEngineToolbarParts>;
  invalidCount: number;
  attentionCount: number;
  /** How many of `attentionCount` are faults (invalid, or a required field the person
   *  has been to and left empty). Zero on a fresh form: the rest are only to fill in. */
  attentionFaultCount: number;
  /** The first section reads "Needs attention": a field in it is a fault. The calm line then counts every field in
   *  it as needing attention, in the section's own words, rather than splitting off those only still to fill in. */
  attentionBoxFaults?: boolean;
  /** Faults the host found outside the form's fields (`outsideAttention`): said on the
   *  readiness line, not drawn on the meter, which measures the fields. */
  outsideAttentionCount?: number;
  /** Takes the reader to those, when no field needs anything. */
  onRevealOutside?: () => void;
  /** The form's own words for the line's state, where the host gives them. */
  readinessLabels?: IFormReadinessLabels;
  completion: { set: number; done: number; total: number; pct: number; shown?: number };
  // Invalid-fields banner (pinned in the sticky header)
  showInvalidOnly: boolean;
  onToggleInvalidOnly: () => void;
  // Search
  hasMultipleOptions: boolean;
  compactQuery: string;
  setCompactQuery: (value: string) => void;
  // Fields menu
  requiredOnly: boolean;
  setRequiredOnly: React.Dispatch<React.SetStateAction<boolean>>;
  // Field sort (Fields menu → "Sort by"); applied within groups.
  compactSort: TCompactSort;
  setCompactSort: React.Dispatch<React.SetStateAction<TCompactSort>>;
  showFieldTypes: boolean;
  onToggleFieldTypes: () => void;
  // Global field-info toggle (toolbar ⓘ), tri-state: undefined = default
  // (critical messages auto-open), true = show all, false = hide all.
  showAllDescriptions: boolean | undefined;
  onToggleAllDescriptions: () => void;
  filteredCount: number;
  optionalFields: ICompactToolbarOptionalField[];
  canRevert: boolean;
  onAddOptionalField: (value: unknown) => void;
  onAddAll: () => void;
  onResetDefaults: () => void;
  onRevertAll: () => void;
}

export const CompactToolbarContext = createContext<ICompactToolbarContext>(
  {} as ICompactToolbarContext
);
