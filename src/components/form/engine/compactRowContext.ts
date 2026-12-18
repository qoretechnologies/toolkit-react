import { IReqoreTheme } from '@qoretechnologies/reqore/dist/constants/theme';
import type { IReadFirstInks } from './readFirstColors';
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { useReqoreProperty } from '@qoretechnologies/reqore';
import {
  IQorusFormField,
  IQorusFormSchema,
  TQorusForm,
  TQorusFormFieldSchema,
} from '@qoretechnologies/ts-toolkit';
import { MutableRefObject } from 'react';
import { createContext } from 'use-context-selector';
import { IOperatorsSchema } from './FormEngine';
import { TOptionActions } from './optionActions';

/**
 * The complete closure surface of the (former) `renderCompactRow` function,
 * threaded into the extracted `CompactRow` component via `use-context-selector`
 * so each row reads only the fields it needs. Assembled once (memoised) by
 * `FormEngine` and provided around the compact render output.
 */
/**
 * Renders the read-first preview of a `code-editor` value.
 *
 * @param value the field's source text
 * @param name the field's name
 * @param schema the field's schema, when the form has one for it
 * @param options every field's schema in the same scope
 * @param values every field's current value in the same scope, so the language
 * can be resolved from a sibling field rather than configured twice
 */
export type TCodePreviewRenderer = (props: {
  value: string;
  name: string;
  schema?: TQorusFormFieldSchema;
  options?: IQorusFormSchema;
  values?: TQorusForm;
}) => React.ReactNode;

/**
 * What a collapsed row says of its value, drawn by its host for a `ui_type` whose editor reports a status of its
 * own - a pipeline processor's field mappings, "incomplete" or "required" - in place of the generic summary
 * ("2 items"), which said nothing of it. It is what the row shows; it changes nothing.
 */
export type TReadSummary = React.ComponentType<{
  name: string;
  value: unknown;
  schema?: TQorusFormFieldSchema;
  /** The generic summary, for a host that adds to it rather than replacing it. */
  formatted: string;
}>;

export interface ICompactRowContext {
  // Props / config
  readOnly?: boolean;
  /**
   * What a click on a READ-ONLY row should do, when the consumer has somewhere
   * to send it.
   *
   * A read-only row is not a control, so by default it opens nothing: it shows
   * everything it has and answers a click with silence. That is right when
   * there is nowhere else to go, and a dead end when there is — a reader
   * clicking a value they want to change is telling you exactly what they want,
   * and being ignored teaches them the surface is broken.
   *
   * Given this, the row becomes the way in to wherever that field IS editable,
   * and says so: it takes a button's role and keyboard handling. Without it
   * nothing changes, so a read-only form with no editor behind it stays inert.
   */
  onReadOnlyActivate?: (optionName: string) => void;
  commitMode: 'immediate' | 'batched';
  expandMode: 'single' | 'multi';

  // State
  options?: IQorusFormSchema;
  operators?: IOperatorsSchema;
  focusedEditing?: string;
  /**
   * The open field the reader is working in: the one last opened, or the open one last clicked or focused. A calm form
   * ends that field, and only that one, with Cancel and Done, so a form with several editors open together does not
   * repeat them under every one. Where one field is open, it is that one whatever this says.
   */
  editingOption?: string;
  showFieldTypes: boolean;
  // Global field-info visibility (tri-state): undefined = default (critical
  // messages auto-open), true = show all, false = hide all.
  showAllDescriptions: boolean | undefined;
  // Form templates ($local:…, etc.) — used to resolve a template value to its
  // display name in the read-first chip.
  templates?: IReqoreFormTemplates;
  expandedOptions: string[];
  /** Rows whose editor is always open (`alwaysExpandedOptions`): no Done, no Clear value, no Cancel. */
  alwaysExpandedOptions?: string[];
  /** Fields the person has opened and left: an empty required one among them is a
   *  fault (`todo`); one they have not been to yet is only `pending`. */
  visitedOptions: string[];
  /** The host reported a submit attempt: every empty required field is a fault. */
  revealRequired: boolean;
  highlightedOptions: string[];
  flashedOptions: string[];
  /** Which flash this is: a row flashing again starts its animation again. */
  flashGeneration: number;
  infoPanelOverrides: Record<string, boolean>;

  // Setters
  setHighlightedOptions: React.Dispatch<React.SetStateAction<string[]>>;
  setInfoPanelOverrides: React.Dispatch<React.SetStateAction<Record<string, boolean>>>;
  setFocusedEditing: React.Dispatch<React.SetStateAction<string | undefined>>;
  setEditingOption: React.Dispatch<React.SetStateAction<string | undefined>>;

  // Refs
  readRowHeights: MutableRefObject<Record<string, number>>;
  originalValue: MutableRefObject<any>;

  // Memoised
  availableOptions: TQorusForm;
  requiredGroupsInfo: {
    members: Record<string, string[]>;
    satisfiedBy: Record<string, string | undefined>;
  };

  // Handlers (useCallback)
  handleValueChange: (optionName: string, val?: any, _type?: string, isFunction?: boolean) => void;
  handleAddOptionalFieldChange: (_name: string, optionName: unknown) => void;
  /** Opens a row; nothing when it is open. Spends the first-required scan, as any row the user opens does. */
  expandOption: (optionName: string) => void;
  /** Closes a row; nothing when it is closed. */
  collapseOption: (optionName: string) => void;
  flashOption: (optionName: string) => void;
  hasOptionChanged: (optionValue: unknown, optionName: string) => boolean;
  handleOptionLabelClick: (optionName: string) => void;
  removeSelectedOption: (optionName: string) => void;
  getTypeForOption: (type: string) => string;
  /** Whether a `ui_type` names a bespoke editor, reqraft's or the consumer's own. */
  isRendererOnly?: (type?: any) => boolean;
  isOptionValid: (optionName: string, type: any, optionValue: any) => boolean;
  confirmAction: ReturnType<typeof useReqoreProperty<'confirmAction'>>;

  // Function passed through as a value (stays defined in FormEngine because the
  // classic non-compact path uses it too).
  optionActions?: TOptionActions;
  /**
   * Injected actions render inside the row's overflow menu instead of as inline
   * buttons. True on touch (where a hover-gated button is unreachable) and on
   * narrow viewports. Resolved once by FormEngine so rows share one subscription.
   */
  collapseOptionActions?: boolean;
  /**
   * The one size a calm form's open editors take: Reqore's small control (32px) with a mouse, its normal one (38px)
   * on a phone or a touch screen. Resolved once by FormEngine, like `collapseOptionActions`.
   */
  calmEditorSize: 'small' | 'normal';
  renderOption: (
    optionName: string,
    field: IQorusFormField,
    editorSize?: 'small' | 'normal',
    suppressSchemaMessages?: boolean
  ) => React.ReactNode;
  /**
   * Draws the read-first preview of a `code-editor` value.
   *
   * The built-in preview is a plain monospace block: this package cannot ship a
   * syntax highlighter, and a code editor is exactly the dependency it keeps out
   * (which is why the *editor* for `code-editor` also arrives through
   * `componentOverrides`).  A host that already has a highlighter supplies one
   * here and gets highlighted source in the row; everyone else keeps the plain
   * block.  `options` is handed over so a host can resolve the language from a
   * sibling field rather than being told it twice.
   */
  codePreviewRenderer?: TCodePreviewRenderer;
  /**
   * The host's code editor (its `componentOverrides['code-editor']`), which draws the read-first preview of a
   * `code-editor` value read-only where the host gives no `codePreviewRenderer`: code is shown as the host shows
   * code - highlighted, with its language server - and as a plain block only where there is no editor.
   */
  codeEditor?: React.ComponentType<any>;
  /** A collapsed row's summary drawn by the host, by `ui_type` (see `TReadSummary`). */
  readSummaries?: Record<string, TReadSummary>;
  /** The host's editors that open in the card below their row (see FormEngine's `cardEditorTypes`). */
  cardEditorTypes?: string[];
  /** Whether an open field's card pins its header while its long body is read (`compactStickyCardHeaders`). */
  stickyCardHeaders?: boolean;
  /** The host's own pinned chrome above the form (`compactStickyOffset`), where a card header pins with nothing of
   *  the form's pinned above it. */
  stickyHostOffset?: number;
  /** The opaque surface a pinned card header paints under the card's own tint, so the body scrolls out of sight
   *  under it: the surface the status box headers pin on. */
  pinnedHeaderSurface?: string;
  /** The row a host asked to open by name (`focusFieldRequest`), while it is open: it takes the caret even when it
   *  opens as a card with no text box (`findAskedFieldFocusTarget`). */
  requestedField?: string;

  // Theme + theme-derived colors
  theme: IReqoreTheme;
  cText: string;
  cMuted: string;
  cFaint: string;
  cKey: string;
  cDivider: string;
  cHover: string;
  cDanger: string;
  cWarning: string;
  cInfo: string;
  cBg: string;
  /** The rows' own words and marks in colors that read on every surface a row is drawn on. */
  rowInks: IReadFirstInks;
}

export const CompactRowContext = createContext<ICompactRowContext>({} as ICompactRowContext);
