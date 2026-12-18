import { useReqraftLabels } from '../../../helpers/reqraftLabels';
import {
  ReqoreButton,
  ReqoreCollection,
  ReqoreControlGroup,
  ReqoreErrorBoundary,
  ReqoreIcon,
  ReqoreMessage,
  ReqoreP,
  ReqoreTag,
  ReqoreVerticalSpacer,
  useReqoreProperty,
  useReqoreTheme,
} from '@qoretechnologies/reqore';
import { IReqoreCollectionProps } from '@qoretechnologies/reqore/dist/components/Collection';
import { IReqoreCollectionItemProps } from '@qoretechnologies/reqore/dist/components/Collection/item';
import { IReqorePanelProps } from '@qoretechnologies/reqore/dist/components/Panel';
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { TFieldWithOwnTemplates } from './rendererTypes';
import { getReadFirstInks } from './readFirstColors';
import { operatorSummary } from './operatorSummary';
import { resolveInheritProps } from './inheritProps';
import {
  getFocusRingColor,
  getReadableShade,
  getReadableTextOpacity,
  getThemeSurfaces,
  READABLE_ICON,
} from '../../../helpers/readableColors';
import { TReqoreIntent } from '@qoretechnologies/reqore/dist/constants/theme';
import { TReqoreHexColor } from '@qoretechnologies/reqore/dist/components/Effect';
import {
  changeDarkness,
  getMainBackgroundColor,
  getReadableColor,
  percentToHexAlpha,
} from '@qoretechnologies/reqore/dist/helpers/colors';
import { IReqoreIconName } from '@qoretechnologies/reqore/dist/types/icons';
import {
  IQorusFormField,
  IQorusFormFieldMessage,
  IQorusFormFieldOnChangeMeta,
  IQorusFormOperator,
  IQorusFormOperatorsSchema,
  IQorusFormSchema,
  TQorusFlatForm,
  TQorusForm,
  TQorusFormFieldSchema,
  TQorusFormOperatorValue,
  TQorusType,
} from '@qoretechnologies/ts-toolkit';
import { restoredFieldChange, shouldMarkAsExpression } from '../expressions/argumentPresence';
import { offersTypeChoices } from './typeChoices';
import { optionRowActions, resolveOptionActions, TOptionActions } from './optionActions';
import { createRendererOnlyUiTypeCheck, isRendererOnlyUiType } from './rendererTypes';
import { revealRow } from './revealRow';
import { findAskedFieldFocusTarget, findRowFocusTarget } from './rowFocus';
import { useEmittedValues } from '../fields/emittedValues';
import { flushPendingEdits, PendingEditsContext, usePendingEdits } from '../fields/pendingEdit';
import { ShortControlContext } from '../fields/shortControl';
import {
  cloneDeep,
  findKey,
  flatten,
  forEach,
  isEqual,
  isPlainObject,
  last,
  omit,
  uniq,
} from 'lodash';
import map from 'lodash/map';
import reduce from 'lodash/reduce';
import size from 'lodash/size';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMeasure, useMount, useUpdateEffect } from 'react-use';
import styled, { css } from 'styled-components';
import { descriptionBeyondItsName, fieldHasLongDescription } from '../../../helpers/fieldDescription';
import { fixOperatorValue, getDefaultValue, insertAtIndex } from '../../../helpers/common';
import {
  getRequiredOptionMessage,
  resolveDegenerateRequiredGroups,
  withoutDescriptionsThatRepeatTheName,
} from '../../../helpers/options';
import {
  IValidationResult,
  hasAllDependenciesFullfilled,
  parseDependency,
  validateField,
  validateFieldWithResult,
} from '../../../helpers/validations';
import { useCoarsePointer } from '../../../hooks/useCoarsePointer';
import { useQorusTypes } from '../../../hooks/useQorusTypes';
import { useTemplates } from '../../../hooks/useTemplates';
import { useEqualValue } from '../../../hooks/useEqualValue';
import { isQueryCancelled } from '../../../utils/fetch';
import { queryUnlessCancelled } from '../../../utils/queryUnlessCancelled';
import { Description } from '../../Description';
import { FocusedEditing } from '../../FocusedEditing';
import { SelectFormField } from '../fields/select/Select';
import { FieldMessageDetails } from './FieldMessageDetails';
import { FieldMessage } from './FieldMessageLine';
import { FieldMessageOffers, IFieldMessageOffer } from './FieldMessageOffers';
import {
  ReadRevealPlacementProvider,
  TReadRevealPlacement,
  useReadRevealPlacement,
} from './ReadReveal';
import type { TSelectFieldCollectionGroups } from '../fields/select/SelectCollection';
import {
  ITemplateFieldProps,
  TCustomTemplateItems,
  TemplateField,
} from '../fields/template/TemplateField';
import { CompactRow } from './CompactRow';
import { FormFieldsSkeleton } from './FormFieldsSkeleton';
import { FormValueLabelContext, useFormValueLabel, type TFormValueLabel } from './valueLabel';
import { foldedHolds } from './foldedHolds';
import { CompactRowContext, ICompactRowContext, TCodePreviewRenderer, TReadSummary } from './compactRowContext';
import {
  CALM_INSET,
  CALM_ROW_TRAILING,
  COMPACT_ROW_PAD_X,
  COMPACT_LABEL_COL,
  GROUP_INDENT,
  isCompactCramped,
  isCompactNarrow,
  LABEL_COL_MAX,
  LABEL_COLUMN_MIN,
  LABEL_COL_VAR,
  labelAffordanceWidth,
  StyledCompactPanel,
  StyledGroupBody,
  CALM_PLAIN_BLEED,
  CALM_SECTION_INSET,
  StyledGroupHeader,
  StyledSectionCount,
  StyledSectionHeading,
  StyledRequiredClusterBox,
  StyledRequiredClusterHeader,
  StyledStatusBox,
  StyledStatusBoxGroupLabel,
  StyledStatusDot,
} from './compactRowStyles';
import { CompactToolbar } from './CompactToolbar';
import {
  CompactToolbarContext,
  ICompactToolbarContext,
  IFormReadinessLabels,
  TCompactSort,
} from './compactToolbarContext';
import { HiddenFieldsNote, IHiddenFieldWithValue } from './HiddenFieldsNote';
import {
  OptionFieldMessages,
  describeDependencies,
  getAllowedValueAvailability,
  getShownSchemaMessages,
  messageDrawsAttention,
} from './OptionFieldMessages';
import { OptionsContext } from './optionsContext';
import {
  MarkdownRendererContext,
  TMarkdownRenderer,
} from '../../Description/markdownRendererContext';
import { OptionsHelpDialog } from './OptionsHelpDialog';
import {
  calmNoteIntent,
  FormAppearanceProvider,
  getCalmIntentText,
  getCalmPanelHairline,
  getCalmPanelSurface,
  getThemeTextColour,
  TFormEngineAppearance,
  useFormAppearance,
  useIsCalmForm,
} from './formAppearance';
import { TypeSentenceFormProvider, useTypeName } from '../typeSentenceForm';
import {
  ITemplateReferenceNames,
  TemplateReferenceNamesProvider,
} from '../fields/template/referenceNames';
import { optionTypeWords } from '../../../helpers/qorusTypeCatalogue';
import { allowedValueOf } from '../../../helpers/allowedValues';
import { isTypingControl } from './rowFocus';
import { firstDeclaredType, isUntypedOptionType } from '../../../helpers/optionUiTypes';
import {
  TReadFirstStatus,
  getFirstAttentionOptionName,
  getOptionGroup,
  getOptionGroupLabel,
  getReadFirstBucket,
  getReadFirstCompletion,
  getReadFirstStatus,
  hasBeenToTheField,
  isOptionValueEmpty,
  describeBlockedSave,
  isFixedCompactAllowedValueOption,
  shouldAutoCollapseCompactOption,
  isUnsetSchemaHash,
  formatOptionValue,
  hostValuePreview,
} from './readFirst';
import {
  OpenBoxMark,
  RowPlace,
  RowStage,
  stagedRow,
  useOpenBoxes,
  useRowHosts,
} from './rowPlaces';
import { useHeldRows } from './rowHold';

// Re-export types for consumers
/** The compact form's three status boxes. */
export type TFormEngineBoxKey = 'attention' | 'set' | 'optional';

/** Which parts of the compact toolbar to render — see `compactToolbar`. */
export interface IFormEngineToolbarParts {
  /** Show the completion meter, or use one short, actionable summary without a meter. */
  completion?: boolean | 'concise';
  /** The "Filter fields…" input. */
  search?: boolean;
  /** The field-picker dropdown (add optional fields, reset, revert). */
  fields?: boolean;
  /** The help button that opens the options dialog. */
  help?: boolean;
}

export type IOptions = TQorusForm;
export type TFlatOptions = TQorusFlatForm;
export type TOption = IQorusFormField;
export type TOperatorValue = TQorusFormOperatorValue;
/**
 * A field message, optionally conditional on the form's current values.
 *
 * `when` / `unless` use the `depends_on` grammar and are evaluated against the
 * same form the field belongs to — see `isConditionalMessageShown`. Without
 * either, the message is static and always shown, which is what every existing
 * consumer gets.
 */
export type IOptionFieldMessage = IQorusFormFieldMessage & {
  /**
   * What the message keeps out of its sentence: a code, an error's raw text. Drawn behind a reveal under the message
   * ("Show the error details"), so the message says what is wrong and what to do in words, and the detail is a click
   * away.
   */
  details?: string;
  /**
   * What `details` are, which names the reveal: "the event record" reads "Show the event record" and "Hide the event
   * record". Unset, they are the error details.
   */
  detailsName?: string;
};
/** `T` without `K`, member by member — `Omit` on a union collapses the union. */
type TDistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
/**
 * One field of a form's schema: the shared descriptor, plus what this engine
 * reads that the shared type does not carry — conditional `messages`, and
 * `absorb_fields`. Declared, so a descriptor using them is checked rather than
 * cast; still assignable wherever the shared descriptor is expected.
 */
export type IOptionsSchemaArg = TDistributiveOmit<TQorusFormFieldSchema, 'messages'> & {
  messages?: IOptionFieldMessage[];
  /**
   * How the groups the allowed values are listed in (`groups` on each value, `IReqraftAllowedValue`) are drawn in the field's picker: a
   * heading's `label` and `icon`, the groups' order (`sort`, lowest first), and which start folded (`collapsed`; a
   * folded group opens while a search runs, so a match in it is shown). The full list of choices draws the groups
   * (`forceDropdown={false}`); the anchored list lists the values flat.
   */
  allowed_values_groups?: TSelectFieldCollectionGroups;
  /**
   * The field's own words for its way into its templates (its "Use template", and its Template tab), where the
   * page's (`setReqraftLabels`) do not fit it: a test's value field picks from the values a run captured, so it says
   * "Pick a captured value". The page's words where not given.
   */
  template_label?: string;
  /** The hover of that way in, likewise; the page's where not given. */
  template_tooltip?: string;
  /**
   * The field's own words for the row its picker offers the typed text by, where it takes a value of its own
   * (`allowed_values_creatable`): `{value}` stands for the typed text ("Answer “{value}”"; without it the text
   * follows the words, in quotes). The page's ("Use “…”") where not given.
   */
  typed_value_label?: string;
  /**
   * Siblings this field renders inside its own editor instead of on rows of
   * their own — a code editor and its language, say.
   */
  absorb_fields?: string[];
};
export interface IOptionsSchema {
  [optionName: string]: IOptionsSchemaArg;
}
export interface IOperator extends IQorusFormOperator {}
export interface IOperatorsSchema extends IQorusFormOperatorsSchema {}
export interface IOptionsOnChangeMeta extends IQorusFormFieldOnChangeMeta {
  /** `commitMode='batched'`: the emitted value is staged (a draft), not committed. */
  draft?: boolean;
}

export interface IFormFieldValidityData {
  fieldName: string;
  type: TQorusType;
  value: any;
  validation: IValidationResult;
}

export interface IFormValidityData {
  isValid: boolean;
  fields: IFormFieldValidityData[];
  invalidFields: IFormFieldValidityData[];
}

/** The two numbers the readiness line shows ("2 need attention · 1 to fill in"). */
export interface IFormAttention {
  /** Fields in the first box: still to fill in, and faults. */
  count: number;
  /** How many of those are faults (amber) rather than only still to fill in. */
  faults: number;
}

/**
 * What a host found wrong OUTSIDE the fields this form draws (`outsideAttention`).
 */
export interface IFormOutsideAttention {
  /** How many things are wrong out there. */
  count: number;
  /** Takes the reader to them, from the readiness line's "need attention" link. */
  onReveal?: () => void;
}

export type { IFormReadinessLabels } from './compactToolbarContext';

/** One shared "nothing came down from above" bag. See `inheritedScopeFor`. */
/**
 * Which field holds each absorbed one: `{ language: 'source' }` where `source` declares `absorb_fields:
 * ['language']`. Only a sibling that exists and is not spoken for already; a schema naming a missing field must not make
 * a field disappear. The rows and the default line's "Change" read the same map, so a field with no row of its own is
 * changed in the row that holds it.
 */
const getAbsorbingHosts = (options: IOptionsSchema | undefined): Record<string, string> => {
  const absorbedBy: Record<string, string> = {};
  forEach(options, (option, optionName) => {
    (option as { absorb_fields?: string[] } | undefined)?.absorb_fields?.forEach((absorbedName) => {
      if (options?.[absorbedName] && !absorbedBy[absorbedName]) {
        absorbedBy[absorbedName] = optionName;
      }
    });
  });
  return absorbedBy;
};

/**
 * Whether a field holds its default as a plain value (text, a number, yes / no, a choice), which the row holding it
 * says. Expressions and structured values need their editor.
 */
const holdsScalarDefault = (schema?: TQorusFormFieldSchema, field?: IQorusFormField): boolean => {
  const fallback = getDefaultValue(schema);
  return !!field &&
    !(field as { is_expression?: boolean }).is_expression &&
    fallback !== undefined && fallback !== null && fallback !== '' &&
    typeof fallback !== 'object' && isEqual(field.value, fallback);
};

const NO_INHERITED_SCOPE: Record<string, unknown> = Object.freeze({});

/**
 * The inheritance bag ONE field forwards to any `arg_schema` sub-form it hosts:
 * whatever the ancestor chain passed down, plus whatever this field's own
 * `inherit_props` resolves to.
 *
 * Written as a function with a stable answer because it is a PROP, and a prop
 * that is a new object on every render re-renders the field that receives it
 * every time this form renders — for most fields, forever, over a value that
 * never changed. It showed up in the console as `Template field kind Updated
 * because: {inheritedFromParent}` repeating on a form nobody was touching:
 * `kind` declares no `inherit_props` at all, so the bag it was handed was
 * `{ ...(undefined ?? {}) }` — a fresh empty object each time, unequal to the
 * last one, and `TemplateField` is memoised precisely so it does not re-render
 * on a prop that did not change.
 *
 * So a field with nothing of its own to add forwards the bag it was HANDED,
 * unchanged and unwrapped, and a form with no inherited scope at all forwards
 * one shared frozen object rather than minting one per field per render.
 *
 * Mirrored in qorus-ide's `systemOptions.tsx` (which grew this treatment
 * first); per the CLAUDE.md rule there, the forwarding logic is kept identical
 * in both until FormEngine replaces that renderer.
 *
 * @param inheritProps the field's `inherit_props` map, if it declares one
 * @param availableOptions this form's fields, where a sibling's value is read
 * @param inheritedFromParent the bag threaded in from an outer form
 */
export const inheritedScopeFor = (
  inheritProps: Record<string, string> | undefined,
  availableOptions: TQorusForm | undefined,
  inheritedFromParent: Record<string, unknown> | undefined
): Record<string, unknown> => {
  const resolved = resolveInheritProps(inheritProps, availableOptions, inheritedFromParent);
  if (!Object.keys(resolved).length) {
    return inheritedFromParent ?? NO_INHERITED_SCOPE;
  }
  return { ...(inheritedFromParent ?? {}), ...resolved };
};

const NegativeColorEffect: any = {
  gradient: {
    colors: { 0: 'danger', 100: 'danger:darken:2' },
  },
  color: '#ffffff',
  glow: 'danger',
};

const PositiveColorEffect: any = {
  gradient: {
    colors: { 0: 'success', 100: 'success:darken:2' },
  },
  color: '#ffffff',
  glow: 'success',
};

// Compact (read-first) layout: flat label | value | action rows in collapsible
// group panels; colors come in as props so the layout follows the Reqore theme.

const StyledCompactWrap = styled.div<{ $ownScroll?: boolean; $bleed?: number }>`
  display: flex;
  flex-flow: column;
  gap: 10px;
  width: 100%;
  /* Allow the wrap to shrink inside flex/grid parents so its rows' ellipsis can
     engage instead of overflowing the container horizontally. */
  min-width: 0;
  max-width: 100%;

  /* Scroll ownership — see \`compactScroll\`.

     'host' (the default): the page or panel around us already scrolls, so we
     must not cap our height and scroll our own body, or the reader gets two
     scrollbars in two styles and cannot tell which moves what.

     \`overflow-x: clip\`, NOT \`hidden\`: CSS coerces an \`overflow-y: visible\`
     to \`auto\` whenever the other axis is neither visible nor clip, which would
     leave this box a scroll container — the element stops scrolling only
     because \`max-height: none\` means nothing overflows, while \`position:
     sticky\` inside it still resolves against US instead of the host, so the
     toolbar silently stops pinning. \`clip\` keeps the horizontal guard without
     that coercion. */
  ${({ $ownScroll }) =>
    $ownScroll ?
      css`
        /* 'own': we are the scroller. The sticky toolbar pins to whatever
             scrolls, so a host whose scrollport carries top padding would
             resolve sticky \`top: 0\` against its padding box and leave an
             unblurred strip above the toolbar. Scrolling in this unpadded box
             pins it flush. Cap at the host's available height, but do not grow
             to fill it — short forms still hug their content.

             \`min-height: 0\` is what lets a flex item shrink below its content
             so there is something to scroll; it belongs to this branch only. */
        min-height: 0;
        max-height: 100%;
        overflow-y: auto;
        overflow-x: hidden;
      `
    : css`
        /* \`min-height: auto\` is load-bearing, not a default: inside a column
             flex parent the shrink allowance above collapses this box to zero
             height while its rows paint outside it, so the form looks right but
             contributes nothing to layout — the host cannot size or scroll to
             it and anything below it stacks against nothing. */
        min-height: auto;
        max-height: none;
        overflow-y: visible;
        overflow-x: clip;
      `}

  /* A plain form (\`CALM_PLAIN_BLEED\`): its rows' words sit on the host's content edge and their bands reach into
     the host's margin, so the form's box reaches that far out and pads its content back in. Its clip, at its padding
     box's edge, falls out there too: the horizontal guard, that much further out. */
  ${({ $bleed }) =>
    $bleed ?
      css`
        box-sizing: border-box;
        width: calc(100% + ${2 * $bleed}px);
        max-width: calc(100% + ${2 * $bleed}px);
        margin-left: -${$bleed}px;
        margin-right: -${$bleed}px;
        padding-left: ${$bleed}px;
        padding-right: ${$bleed}px;
      `
    : ''}

  /* Option logos (e.g. language images) render as <img> inside ReqoreIcon's
     square box; constrain them so portrait PNGs don't overflow the row. */
  .reqore-icon img {
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
`;

// Batched-commit dock: a floating Save/Discard card pinned bottom-right. Sticky
// (not fixed) so it stays within the form's own scroll bounds when the engine
// renders inside a drawer/panel; align-self pushes it to the right edge, and it
// elevates above the rows with an opaque surface + border + shadow.
const StyledCommitDock = styled.div<{ $bg: string; $border: string }>`
  position: sticky;
  bottom: 8px;
  z-index: 6;
  align-self: flex-end;
  width: fit-content;
  max-width: 100%;
  padding: 8px 10px;
  background: ${({ $bg }) => $bg};
  border: 1px solid ${({ $border }) => $border};
  border-radius: 8px;
  box-shadow: 0 4px 16px ${({ $bg }) => `${changeDarkness($bg, 0.4)}${percentToHexAlpha(55)}`};
`;

export const getType = (
  type?: TQorusType | TQorusType[],
  operators?: IOperatorsSchema,
  operator?: TOperatorValue
): TQorusType => {
  const finalType = getTypeFromOperator(operators, fixOperatorValue(operator)) || type;
  const resolvedType = firstDeclaredType(finalType);

  // A value can be received before its server-driven option schema. Keep the
  // renderer type-safe during that transition without guessing a concrete type.
  return (resolvedType || 'any') as TQorusType;
};

const getTypeFromOperator = (
  operators?: IOperatorsSchema,
  operatorData?: (string | null | undefined)[]
): TQorusType | null => {
  if (!operators || !operatorData || !size(operatorData) || !last(operatorData)) {
    return null;
  }
  return (operators[last(operatorData) as string]?.type as TQorusType) || null;
};

/** Re-exported from `helpers/common` so existing importers keep working; it
 *  lives there because `helpers/validations` needs it and cannot import this
 *  module (this module imports the validators). */
export { fixOperatorValue } from '../../../helpers/common';

/**
 * The renderer-only predicate. Defaults to reqraft's built-ins; a FormEngine
 * instance passes its own (built-ins + the `rendererOnlyUiTypes` prop) so a
 * consumer's injected editors are recognised too. See `./rendererTypes`.
 */
type TRendererOnlyCheck = (type?: TQorusType | TQorusType[]) => boolean;

const getOptionSchemaStorageType = (
  option?: TQorusFormFieldSchema,
  isRendererOnly: TRendererOnlyCheck = isRendererOnlyUiType
): TQorusType =>
  ((isFixedCompactAllowedValueOption(option) ? option?.type || option?.ui_type
  : isRendererOnly(option?.ui_type) ? option?.type || option?.ui_type
  : option?.ui_type || option?.type) || 'any') as TQorusType;

/**
 * Whether an option currently holds an expression, in EITHER shape it comes in.
 *
 * At runtime the editor writes the flag onto the option itself
 * (`{ type, is_expression: true, value }`), but a value loaded from a saved
 * draft carries the envelope NESTED (`{ type, value: { is_expression: true,
 * value } }`). Same thing, two shapes, and only the flat one was ever checked —
 * so a freshly typed expression behaved while a reloaded one did not, which is
 * exactly how this survived several fixes: every test used the runtime shape.
 */
const optionHoldsExpression = (option: unknown): boolean => {
  const o = option as { is_expression?: unknown; value?: { is_expression?: unknown } } | undefined;
  return !!(o?.is_expression || o?.value?.is_expression);
};

/**
 * Which type an option resolves to — the schema's, or the one stored on the
 * value.
 *
 * Exported because this single decision is what every option field is rendered
 * with, and what an expression's return type is checked against. It deserves
 * to be assertable without standing up a form.
 */
export const getOptionFieldStorageType = (
  optionName: string,
  fieldType: TQorusType | TQorusType[] | undefined,
  schema?: IQorusFormSchema,
  operators?: IOperatorsSchema,
  operatorData?: TOperatorValue,
  isRendererOnly: TRendererOnlyCheck = isRendererOnlyUiType,
  /** Whether the stored value is an expression — see below. */
  isExpression?: boolean
): TQorusType => {
  const schemaOption = schema?.[optionName];
  /* A STORED type does not describe an expression.

     An expression value is `{ is_expression: true, value: {...} }`, so the type
     recorded beside it describes that envelope — `hash` — and not what the
     field holds. Letting it win means the SCHEMA's declared type is ignored and
     the wrong answer is handed to the expression editor as the return type to
     check against: `1 + 2` on a field declared `"type": "auto"` came back
     "The expression returns int, and this field holds hash". A literal `1` was
     fine, because a literal is stored as a plain value whose type matches.

     `auto`/`any` accept anything, which is exactly why nothing should be
     checked against them; a concrete declared type still is. The schema is the
     only party that knows what the field accepts. */
  const storedType =
    (
      !isExpression &&
      fieldType &&
      !(fieldType === schemaOption?.ui_type && isRendererOnly(fieldType))
    ) ?
      fieldType
    : getOptionSchemaStorageType(schemaOption, isRendererOnly);

  return getType(storedType as TQorusType, operators, operatorData);
};

export const hasRequiredOptions = (options: IQorusFormSchema = {}) => {
  return !!findKey(options, (option) => option.required);
};

/* Re-exported from the module that owns it so the existing import path keeps
   working; see `optionsContext.ts` for why it is not declared here. */
export { OptionsContext } from './optionsContext';
export type { IOptionsContext } from './optionsContext';

/** The options a schema entry says cannot be set together with it (`exclusive_with`). */
const exclusiveWith = (option: unknown): string[] => {
  const names = (option as { exclusive_with?: unknown } | undefined)?.exclusive_with;
  return Array.isArray(names) ?
      names.filter((name): name is string => typeof name === 'string')
    : [];
};

/** Whether a form value holds something: a field envelope's value, or a bare value. */
const holdsValue = (field: unknown): boolean => {
  const value =
    isPlainObject(field) && 'value' in (field as object) ? (field as IQorusFormField).value : field;
  if (value === undefined || value === null || value === '') {
    return false;
  }
  return !(Array.isArray(value) && value.length === 0);
};

/**
 * Whether `name` is excluded by an option that already holds a value: one it names in its own
 * `exclusive_with`, or one that names it in theirs. A schema may declare the pair on one side only
 * (Discord's `webhook` names `qorus_app_connection`, not the reverse), so both directions count.
 */
export const isExcludedBySetOption = (
  name: string,
  value: TQorusForm | TQorusFlatForm,
  options: IQorusFormSchema
): boolean =>
  Object.keys(value ?? {}).some(
    (other) =>
      other !== name &&
      holdsValue((value as Record<string, unknown>)[other]) &&
      (exclusiveWith(options?.[name]).includes(other) ||
        exclusiveWith(options?.[other]).includes(name))
  );

export const fixOptions = (
  value: TQorusForm | TQorusFlatForm = {},
  options?: IQorusFormSchema,
  operators?: IOperatorsSchema,
  isRendererOnly: TRendererOnlyCheck = isRendererOnlyUiType
): TQorusForm => {
  const fixedValue = cloneDeep(value);

  // Server-driven schemas can arrive after the persisted value. Preserve that
  // value verbatim until its schema is available instead of manufacturing
  // partially typed form fields that can crash the following render.
  if (!size(options)) {
    return fixedValue as TQorusForm;
  }

  forEach(options, (option, name) => {
    // An option that is not in the value and cannot be set together with one that is (`exclusive_with`)
    // is not added: a Discord message sent through a connection does not also gain an empty webhook
    // URL, which the form then reported as invalid on every state that used a connection.
    if (fixedValue[name] === undefined && isExcludedBySetOption(name, fixedValue, options)) {
      return;
    }
    if (
      option.value ||
      option.required_groups ||
      ((option.required || option.preselected) && !fixedValue[name]) ||
      ((option.required || option.preselected) && option.default_value && !option.value)
    ) {
      let obj: IQorusFormField;
      const type = getType(
        getOptionSchemaStorageType(option, isRendererOnly),
        operators,
        (fixedValue[name] as IQorusFormField)?.op
      );

      if (
        (option.default_value as IQorusFormField)?.is_expression &&
        (fixedValue[name] as IQorusFormField)?.value === undefined
      ) {
        obj = option.default_value as IQorusFormField;
      } else {
        // A field declared with `default_view: 'expression'` is NOT seeded with
        // an empty expression here. This runs on every load, so a seed written
        // here changed a saved object merely by opening it: an existing Qog
        // state gained `{args: []}` the moment its panel opened, and the editor
        // autosaved a draft nobody made. The renderer already opens such a
        // field in expression mode from the schema (`isDefaultFunction`), the
        // first edit stores `is_expression`, and a host that creates a NEW
        // object seeds the expression itself, at creation.
        obj = {
          type,
          value:
            (typeof fixedValue[name] === 'object' ?
              (fixedValue[name] as IQorusFormField)?.value
            : fixedValue[name]) ??
            option.value ??
            getDefaultValue(option),
        };

        if ((fixedValue[name] as IQorusFormField)?.is_expression) {
          obj.is_expression = true;
        }
      }

      fixedValue[name] = obj;
    }
  });

  const res = reduce(
    fixedValue,
    (newValue, option, optionName) => {
      let newOption = option as IQorusFormField;

      if (!isPlainObject(newOption) || !(newOption as IQorusFormField)?.type) {
        const isUntypedEnvelope = isPlainObject(newOption) && 'value' in newOption;
        const untypedFieldValue =
          isUntypedEnvelope ? (newOption as IQorusFormField).value : newOption;
        // Spread the original envelope first so every key it carried survives —
        // rebuilding from just {type, value} silently dropped `op`, `is_expression`
        // and anything else a field needs to render, which emptied the card.
        const fixedOption: IQorusFormField = {
          ...(isPlainObject(newOption) ? (newOption as IQorusFormField) : {}),
          type: getType(
            getOptionSchemaStorageType(options?.[optionName], isRendererOnly),
            operators,
            (newOption as IQorusFormField)?.op
          ),
          value: untypedFieldValue,
        };

        newOption = fixedOption;
      } else if (
        newOption.type === options?.[optionName]?.ui_type &&
        isRendererOnly(newOption.type)
      ) {
        newOption = {
          ...newOption,
          type: getType(
            getOptionSchemaStorageType(options?.[optionName], isRendererOnly),
            operators,
            newOption.op
          ),
        };
      }

      // A value that is not one of the declared choices is KEPT. It used to be
      // dropped here, on load, and the dropped value was three times a real
      // one — a bare-declared choice, a document naming a choice, a value whose
      // choices had not arrived yet — that the emptied form then autosaved, so
      // it was gone for good. Whether a value is one of the choices is now the
      // validator's question (`getUnlistedChoiceReason`, asked through
      // `validateFieldWithResult`): such a field is invalid, sits under "Needs
      // attention" saying which value is not a choice, and the form reports
      // itself invalid so the host blocks submitting it.

      if (
        newOption.value &&
        options?.[optionName]?.readonly &&
        options?.[optionName]?.default_value &&
        getDefaultValue(options?.[optionName]) !== newOption.value
      ) {
        newOption.value = getDefaultValue(options[optionName]);
      }

      return { ...newValue, [optionName]: newOption };
    },
    {} as TQorusForm
  );

  return res;
};

// A required field with no value can arrive as `{ value: '' }` OR with no `value`
// key at all — fixOptions emits either depending on the field's default. They mean
// the same "empty", so drop the key before comparing: a value that differs ONLY by
// that representation must read as unchanged, otherwise the controlled value-sync
// effect re-fixes → re-emits → re-fixes forever (the echo loop).
const normalizeEmptyFieldValues = (fields: TQorusForm | TQorusFlatForm | undefined): TQorusForm =>
  reduce(
    (fields as TQorusForm) || {},
    (acc, field, name) => {
      const fieldValue = (field as IQorusFormField)?.value;
      if (field && typeof field === 'object' && (fieldValue === '' || fieldValue === undefined)) {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { value: _dropped, ...rest } = field as IQorusFormField;
        acc[name] = rest as IQorusFormField;
      } else {
        acc[name] = field as IQorusFormField;
      }
      return acc;
    },
    {} as TQorusForm
  );

/**
 * The value as a host can hand it back: each field as its value, and the fields that hold nothing left out.
 *
 * A report of the form's is recognised by what it says, not by how the host writes it back. A host that
 * stores only the fields holding a value (the host's editors) hands a report back without its empty
 * fields; one that stores a field under its own type (the IDE stores what an `int` field reported as a
 * `string`) hands it back with that type. Compared field for field, type and all, the report never came
 * back as itself:
 * - the form took it for the host's own change and went back to it, losing what had been typed since, and
 *   the two chased each other's reports on every echo;
 * - an edit back to a value reported before (A, then B, then A again), made as the echo of B arrived, was
 *   held back as made before the host's change, and the field went back to B (a template field's text,
 *   deleted back to its reference, kept the text in the IDE).
 *
 * For recognising a value only. Whether a rebuild adds anything is still read with the empty fields in
 * (`isMirrorOfValue`): a new schema's empty required field is a row the form has to add.
 */
const reportedValues = (fields: TQorusForm | TQorusFlatForm | undefined): Record<string, unknown> =>
  reduce(
    (fields as Record<string, unknown>) || {},
    (acc, field, name) => {
      const fieldValue = comparableField(field);
      if (fieldValue !== undefined) {
        acc[name] = fieldValue;
      }
      return acc;
    },
    {} as Record<string, unknown>
  );

/** The same value, as a report coming back from a host is recognised. */
const sameReportedValue = (
  a: TQorusForm | TQorusFlatForm | undefined,
  b: TQorusForm | TQorusFlatForm | undefined
): boolean => isEqual(reportedValues(a), reportedValues(b));

/**
 * Does this rebuild say anything the parent does not already hold?
 *
 * `false` means the rebuild is a MIRROR: `fixOptions` found no default to
 * materialise, so the result repeats the `value` the parent handed down. The
 * compare is empty-normalized because `fixOptions` round-trips a required-empty
 * field between `{ value: '' }` and no `value` key, and that cosmetic
 * difference would otherwise read as new information forever.
 */
export const isMirrorOfValue = (
  fixedValue: TQorusForm | TQorusFlatForm | undefined,
  value: TQorusForm | TQorusFlatForm | undefined
): boolean => isEqual(normalizeEmptyFieldValues(fixedValue), normalizeEmptyFieldValues(value));

/**
 * What this rebuild lets the form agree with the parent on, if anything.
 *
 * Returns the rebuild when it mirrors `value`, and `undefined` when it
 * contributed something the parent has yet to learn.
 *
 * Adopting the parent's value IS agreement, and saying so matters as much as
 * staying quiet about it. The sync-down skips only when the parent echoed what
 * this form last sent; if adopting a value never updates that record, it points
 * at an older state forever, the skip can never fire again, and the form
 * rebuilds on every single change. Holding the mirror back WITHOUT recording
 * the agreement was measured making the starvation worse, not better — 8 s
 * became a 45 s timeout — which is why the two belong together.
 */
export const agreementFromRebuild = (
  fixedValue: TQorusForm | TQorusFlatForm | undefined,
  value: TQorusForm | TQorusFlatForm | undefined
): TQorusForm | TQorusFlatForm | undefined =>
  isMirrorOfValue(fixedValue, value) ? fixedValue : undefined;

/**
 * A field as the form compares one host value with another: an empty field ('' or none, whatever its type) is
 * the same as no field, and a field is its value, however it is written (`{ type, value }` or the bare value).
 */
const comparableField = (field: unknown): unknown => {
  const fieldValue =
    field !== null && typeof field === 'object' && !Array.isArray(field) && 'value' in field ?
      (field as IQorusFormField).value
    : field !== null && typeof field === 'object' && !Array.isArray(field) && 'type' in field ?
      undefined
    : field;
  return fieldValue === '' ? undefined : fieldValue;
};

const sameField = (a: unknown, b: unknown): boolean =>
  isEqual(comparableField(a), comparableField(b));

/** A field written as `{ type, value }`, not a bare value. */
const isTypedField = (field: unknown): field is IQorusFormField =>
  field !== null &&
  typeof field === 'object' &&
  !Array.isArray(field) &&
  typeof (field as IQorusFormField).type === 'string';

/**
 * The form's copy of a field, with everything the host changed beside its value since `base`: its type, whether
 * it is an expression, its operator, or anything else it says. `own` itself where the host changed nothing.
 *
 * A report of the form's is recognised by its values, and a field's value is merged by its value (see
 * `reportedValues`, `mergeOwnEdits`), so a change the host made to a field's type alone said nothing: the form
 * kept its own type. The Qorus IDE makes an added field's whole number true or false, holding the same field
 * `pos`; the form kept the `int` and drew `pos` as text on the Value tab, where a true or false field shows it on
 * its Expression tab.
 *
 * Every key but `value` is compared, not a list of the ones known today: whatever a host writes into a field
 * beside its value, a change of it is the host's. A key the host writes as it always has is not a change, so a
 * host that stores a field under its own type does not change the form's (that is why the value alone is what
 * recognises a report).
 */
const withHostsAttributes = (own: unknown, host: unknown, base: unknown): unknown => {
  if (!isTypedField(own) || !isTypedField(host)) {
    return own;
  }
  const hostField = host as unknown as Record<string, unknown>;
  const baseField = isTypedField(base) ? (base as unknown as Record<string, unknown>) : {};
  const ownField = own as unknown as Record<string, unknown>;
  let taken: Record<string, unknown> | undefined;
  new Set([...Object.keys(hostField), ...Object.keys(baseField)]).forEach((key) => {
    const hosts = hostField[key];
    if (key === 'value' || isEqual(hosts, baseField[key]) || isEqual(ownField[key], hosts)) {
      return;
    }
    taken = taken ?? { ...ownField };
    if (hosts === undefined) {
      delete taken[key];
    } else {
      taken[key] = hosts;
    }
  });
  return taken ?? own;
};

/**
 * The form's copy with what the host changed beside each field's value since `base` taken (see
 * `withHostsAttributes`). Returns `ours` itself when there is nothing the form's copy does not have already.
 */
export const takeHostsAttributes = (
  theirs: TQorusForm | TQorusFlatForm | undefined,
  ours: TQorusForm | TQorusFlatForm | undefined,
  base: TQorusForm | TQorusFlatForm | undefined
): TQorusForm | TQorusFlatForm | undefined => {
  let typed: Record<string, unknown> | undefined;
  forEach((theirs as Record<string, unknown>) || {}, (host, name) => {
    const own = (ours as Record<string, unknown> | undefined)?.[name];
    const taken = withHostsAttributes(
      own,
      host,
      (base as Record<string, unknown> | undefined)?.[name]
    );
    if (taken !== own) {
      typed = typed ?? { ...(ours || {}) };
      typed[name] = taken;
    }
  });
  return (typed as TQorusForm | undefined) ?? ours;
};

/**
 * The host's change, with the form's own edits kept: a three-way merge of `theirs` (the `value` the host
 * hands down now) and `ours` (the form's copy) against `base` (the `value` the form last saw).
 *
 * A field the form changed and the host did not keeps the form's value; every other field takes the host's,
 * a field both changed included. The host and the form can change the value in the same commit - a host
 * renaming something as the user's edit reaches the form - and taking either side whole lost the other's
 * change; sending the form's copy over the host's change made the two trade places forever.
 *
 * Returns `theirs` itself when the form has nothing of its own to keep.
 */
export const mergeOwnEdits = (
  theirs: TQorusForm | TQorusFlatForm | undefined,
  ours: TQorusForm | TQorusFlatForm | undefined,
  base: TQorusForm | TQorusFlatForm | undefined
): TQorusForm | TQorusFlatForm | undefined => {
  let merged: Record<string, unknown> | undefined;
  const names = new Set([...Object.keys(ours || {}), ...Object.keys(base || {})]);
  names.forEach((name) => {
    const own = (ours as Record<string, unknown> | undefined)?.[name];
    const before = (base as Record<string, unknown> | undefined)?.[name];
    const host = (theirs as Record<string, unknown> | undefined)?.[name];
    if (sameField(own, before) || !sameField(host, before) || sameField(host, own)) {
      return;
    }
    merged = merged ?? { ...(theirs || {}) };
    if (own === undefined) {
      delete merged[name];
    } else {
      // the form's value, with what the host changed beside it (its type, say)
      merged[name] = withHostsAttributes(own, host, before);
    }
  });
  return (merged as TQorusForm | undefined) ?? theirs;
};

/** The state the emit decision is made against. */
export interface IEmitDecision {
  /** The form's own copy of the value, as it stands now. */
  localValue: TQorusForm | TQorusFlatForm | undefined;
  /** The `value` prop, read at the moment the decision is made. */
  value: TQorusForm | TQorusFlatForm | undefined;
  /**
   * The last rebuild that mirrored `value` without adding anything, if the most
   * recent one did. `undefined` when the last rebuild contributed something.
   */
  mirroredValue: TQorusForm | TQorusFlatForm | undefined;
}

/**
 * Should the form report `localValue` to its parent as an answer?
 *
 * Extracted and pure because the situation it exists for cannot be reproduced
 * through a rendered form: it needs the emit to be decided against a `value`
 * NEWER than the `localValue` built from it, which only happens when two
 * components' effects land in one React commit — and a test renderer flushes
 * effects between updates, so the two never fall out of step. The states below
 * were recorded from a live instrumented run instead, and this is what makes
 * them assertable.
 *
 * Two ways the answer is no:
 *
 * 1. `localValue` is a mirror — a rebuild of the parent's own value that added
 *    nothing. Repeating it back is not an answer. **Checked first**, because
 *    the comparison in (2) reads whatever `value` has become by now, which,
 *    when a nested engine shares the parent value, is already that engine's
 *    newer write; comparing against it would find a difference this form never
 *    made and emit the older mirror over the newer write. That is the loop.
 * 2. `localValue` already equals `value` — there is nothing to report.
 */
export const shouldEmitLocalValue = ({
  localValue,
  value,
  mirroredValue,
}: IEmitDecision): boolean => {
  if (mirroredValue !== undefined && isEqual(localValue, mirroredValue)) {
    return false;
  }
  return !isEqual(localValue, value);
};

export const flattenOptions = (options: TQorusForm): TQorusFlatForm => {
  return reduce(
    options,
    (newOptions, option, optionName) => {
      return {
        ...newOptions,
        [optionName]: typeof option === 'object' ? (option as IQorusFormField)?.value : option,
      };
    },
    {} as TQorusFlatForm
  );
};

export const getTypeAndCanBeNull = (
  type?: TQorusType | TQorusType[],
  allowed_values?: any[],
  operatorData?: TOperatorValue,
  operators?: IOperatorsSchema
) => {
  let canBeNull = false;
  let realType = getType(type, operators, operatorData);

  realType = realType.replace('soft', '') as TQorusType;
  realType = realType.replace(/<[^>]*>/g, '') as TQorusType;

  if (realType?.startsWith('*')) {
    realType = realType.replace('*', '') as TQorusType;
    canBeNull = true;
  }

  realType = (realType === 'string' && allowed_values ? 'string' : realType) as TQorusType;

  return {
    type: realType,
    defaultType: realType,
    defaultInternalType: isUntypedOptionType(realType) ? undefined : realType,
    canBeNull,
  };
};

/** Display metadata for a read-first group, keyed by the raw `group` string;
 * omissions fall back to a title-cased key, no icon, and schema order. */
export interface IFormEngineGroup {
  label?: string;
  icon?: IReqoreIconName;
  subtitle?: string;
  sort?: number;
}

export interface IFormEngineProps extends Omit<IReqoreCollectionProps, 'onChange'> {
  name: string;
  uniqueName?: string;
  value?: TQorusForm | TQorusFlatForm;
  options?: IOptionsSchema;
  onChange?: (name: string, value?: TQorusForm, meta?: IOptionsOnChangeMeta) => void;
  /**
   * `'immediate'` (default): edits flow out via the debounced `onChange`.
   * `'batched'`: edits stage locally (Draft chips + Save/Discard bar); Save
   * fires `onCommit`, gated on validity; staged `onChange` carries `meta.draft`.
   */
  commitMode?: 'immediate' | 'batched';
  /**
   * How many read-first rows can be expanded (editing) at once. `'single'`
   * (default) collapses the previously-open row when another is opened — the
   * accordion model that keeps the read-first list scannable. `'multi'` lets
   * several stay open (e.g. filling an empty form top-to-bottom).
   */
  expandMode?: 'single' | 'multi';
  /** `commitMode='batched'` only: the user applied the staged changes. */
  onCommit?: (name: string, value?: TQorusForm, meta?: IOptionsOnChangeMeta) => void;
  /**
   * Operator schema (`WHERE <field> IS <op>`): adds the operator selector rows;
   * operator-bearing fields always card-edit in compact mode.
   */
  operators?: IOperatorsSchema;
  onSingleOptionsChange?: (name: string, value: TOption) => void;
  onDependableOptionChange?: (
    name: string,
    value: TOption,
    options: TQorusForm,
    schema: IQorusFormSchema
  ) => void;
  placeholder?: string;
  noValueString?: string;
  isValid?: boolean;
  /** Fetch the options schema from `options/{url}` (IDE Options parity). */
  url?: string;
  /** Fetch the options schema from a custom endpoint; wins over `url`. */
  customUrl?: string;
  /** Fetch the search-operators schema (enables the per-option operator UI). */
  operatorsUrl?: string;
  /** Fired with the fetched schema after a successful `url`/`customUrl` load. */
  onOptionsLoaded?: (options: IQorusFormSchema) => void;
  recordRequiresSearchOptions?: boolean;
  readOnly?: boolean;
  /**
   * What a click on a READ-ONLY row does, when there is somewhere to send it.
   *
   * A read-only row opens nothing by default — it shows everything it has and
   * answers a click with silence, which is right when the form is the only
   * place the value exists. Where the same field IS editable somewhere else,
   * that silence is a dead end: the reader clicking a value they want to
   * change has said exactly what they want.
   *
   * Given this, each row becomes the way in to that place and announces it —
   * it takes a button's role, keyboard handling and cursor. Omit it and
   * nothing changes.
   */
  onReadOnlyActivate?: (optionName: string) => void;
  allowTemplates?: boolean;
  /**
   * The form's SHARED template vocabulary — config items, system properties —
   * offered to every field that supports templates.
   *
   * A field may also declare `templates` of its own in the schema, and that
   * narrower list wins for that field: see {@link TFieldWithOwnTemplates}.
   */
  stringTemplates?: IReqoreFormTemplates;
  /** Opt-in: fetch global templates from `system/getContextData` for this context. */
  interfaceContext?: string;
  templateFieldProps?: Partial<ITemplateFieldProps>;
  /**
   * SEAM (reqraft): what the host knows of the references its values mention beyond the catalogue: a name for
   * one it knows but does not list, and what a chip of one nothing names says on hover (the IDE: "Not a value this
   * case captures"). Such a chip is drawn as a warning.
   */
  templateReferences?: ITemplateReferenceNames;
  /**
   * Force single-value selectors to use inline dropdowns even when their
   * allowed values carry descriptions.
   */
  forceDropdown?: boolean;
  showTypeToggle?: boolean;
  /**
   * Compact (read-first) mode: each option renders as a row with its formatted
   * value; clicking expands the real editor inline, Done collapses it.
   */
  compact?: boolean;
  /**
   * How the form LOOKS — never what it does. `'calm'`, the default, draws the
   * status boxes as plain panels on the theme's panel surface with label/value
   * rows split by hairlines, grey labels, an amber "Required · add a value" in
   * place of red asterisks and messages, quiet counts, no dot on a healthy row,
   * Yes/No as words, and a readiness meter whose done part is grey. `'classic'`
   * is the earlier look (tinted boxes, a green meter, a dot on every row), for a
   * host that asks for it. See {@link TFormEngineAppearance}.
   *
   * Inherited: a nested (`arg_schema`) sub-form and every field editor the form mounts
   * follow the form's appearance, and a form with no `appearance` of its own
   * follows a `FormAppearanceProvider` above it. Applies to compact mode; the
   * classic collection layout only passes it on to its field editors.
   */
  appearance?: TFormEngineAppearance;
  /**
   * Where the reveal of a value a read row clips (its source, its value, its text) sits: `'below'`, on its own line
   * under the clipped value, so it never covers its last lines; `'overlay'`, inside the fade. Unset, it is Reqore's
   * default (the overlay). `'below'` needs Reqore 0.79 or later (`buttonPlacement`), so it is handed to Reqore only
   * when set. Inherited by a nested sub-form that sets none. The reveal says what it shows either way.
   */
  readRevealPlacement?: TReadRevealPlacement;
  /**
   * Compact mode only: drop the read-first wrap's horizontal gutter (the 12px
   * breathing room) so the form sits flush to its container's edges. For embeds
   * that own their own gutters — e.g. the SchemaDefinition tab body, where the
   * form should line up with the section description above it. Default `false`.
   *
   * @deprecated No-op. The wrap has never had the gutter this prop claims to
   * drop — the value reached a styled template with no interpolation slot — so
   * every form already renders flush. Kept so existing call sites keep
   * compiling; do not add new ones.
   */
  compactFlush?: boolean;
  /**
   * Compact mode only: this form is an EMBEDDED sub-form (e.g. an arg_schema
   * field's nested form) rather than the top-level scroller. It doesn't own a
   * scroll context, so the toolbar isn't sticky and its header drops the dark
   * blurred backdrop (and the stacking context that goes with it) — it sits
   * transparently inside the parent's edit card. Default `false`.
   *
   * Implies `compactScroll: 'host'` — a nested sub-form never owns a scroller.
   */
  compactNested?: boolean;
  /**
   * Calm compact mode only: a form of at most this many fields renders plainly, the fields one under another with
   * their labels, with no readiness line or meter, no search and no "To fill in" / "Set" sections, as a nested
   * sub-form does. The triage chrome is there to sort many fields; over one to four fields it only repeats what
   * the rows say (an empty required field still says so in amber). Default `1` (a form of one field); a host whose
   * small forms are complete in themselves raises it (`4` draws a form of up to four fields plainly). `0` keeps the
   * chrome on every form.
   */
  compactPlainUpTo?: number;
  /**
   * Compact mode only: who owns the form's vertical scroll.
   *
   * - `'host'` (default) — the surrounding page, panel or drawer scrolls, and
   *   the form grows to its content. This is right almost everywhere: a form
   *   inside something that already scrolls must not cap its own height, or the
   *   reader gets two scrollbars side by side in two different styles and no
   *   way to tell which one moves what.
   * - `'own'` — the form caps at the host's available height and scrolls its
   *   own body. Reach for this only when the host has a definite height and is
   *   NOT itself a scroll container (it would clip the form instead of
   *   scrolling it), or when the host's scrollport is padded and the sticky
   *   toolbar must pin flush against an unpadded box.
   *
   * Default `'host'`.
   */
  compactScroll?: 'own' | 'host';
  /**
   * Compact mode only: props forwarded to the read-first form's outer
   * `ReqorePanel` — the panel that carries the sticky toolbar header and holds
   * the status boxes. Spread AFTER the engine's own defaults, so anything set
   * here wins (`flat`, `raised`, `minimal`, `stickyHeader`, `label`, `icon`,
   * `intent`, `padded`, `size`, …). Two props merge instead of replacing, so a
   * consumer can add to the panel without dismantling the form:
   * - `actions` — appended after the engine's toolbar action.
   * - `contentStyle` — merged over the engine's flex-column layout.
   * No-op in classic (non-compact) mode.
   */
  compactPanelProps?: IReqorePanelProps;
  /**
   * Compact mode only: which status boxes start collapsed. Defaults to
   * `['optional']` — a form opens on what is in use.
   *
   * Pass `['set', 'optional']` where the form is one item in a longer list and
   * the reader is choosing WHICH to open rather than reading this one, e.g. a
   * template's per-action option forms stacked in a drawer.
   *
   * One escape is not negotiable: a box always opens while a search query is
   * running (`ReqorePanel` unmounts collapsed content, so a match inside a
   * closed box would be unreachable).
   *
   * A second applies only by DEFAULT: the Optional box stays open when every
   * row is optional, because a form that collapsed its only box would render a
   * card that looks empty and broken. Passing this prop explicitly waives it —
   * a host that supplies its own heading and explanation around the form (a
   * run-options panel, say) has already told the reader what the card is, and
   * asked for the settings to start folded away.
   */
  compactCollapsedGroups?: TFormEngineBoxKey[];
  /**
   * Compact mode only: rename the status boxes.
   *
   * The three are `Needs attention`, `Set` and `Optional`, which read correctly
   * when the form is the page's subject. Inside a host that already named the
   * subject — a panel headed "Change a setting for this run" — a bare
   * `Optional` names a category rather than the things in it, and
   * `Optional settings` is what the reader is looking at. Only the labels
   * change; bucketing, icons and intents are untouched.
   *
   * `pending` names the first box while nothing in it is a fault yet — a new form's
   * empty required fields, which are still to fill in (default `To fill in`).
   */
  compactBoxLabels?: Partial<Record<TFormEngineBoxKey | 'pending', string>>;
  /**
   * The host attempted a submit. Until then an empty required field the person has not
   * been to yet is only "to fill in": a new form opens neutral rather than with every
   * required field in amber, and a field turns amber once someone opens it and leaves
   * it empty. Pass `true` after a failed submit to show every empty required field as
   * needing attention. Invalid values are faults from the start either way.
   */
  revealRequired?: boolean;
  /**
   * Bump it to move the caret to the first field that needs attention: the answer to a
   * submit that could not go is where to type. Each new value opens that field and puts
   * the caret in it once, even though the host's submit button holds the caret (an open
   * row otherwise never takes a caret held outside it). Pair it with `revealRequired`.
   */
  focusAttentionRequest?: number;
  /**
   * Open a named field and put the caret in it: each new `seq` brings the field `name` out of wherever it is folded
   * (a closed Optional or Set box, its "N more fields", the row of a field that absorbs it) and opens it, as a click on
   * it would. For a host's own way to a field ("Set the subject" in an
   * example). Like `focusAttentionRequest`, it takes the caret even from the host's own button.
   */
  focusFieldRequest?: { name: string; seq: number };
  /**
   * The readiness line's two numbers, reported whenever they change. A host that draws
   * its own submit control draws it from these, so the control and the form can never
   * disagree about what is left. `{ count: 0, faults: 0 }` is a form with nothing left.
   */
  onAttentionChange?: (attention: IFormAttention) => void;
  /**
   * Problems the host found outside this form's fields — a table drawn under the form that
   * the form cannot see (an API operation's path parameters). They count in the readiness
   * line and in `onAttentionChange` as things that need attention, so the form never says
   * "Ready" while the page around it says something is missing; with `onReveal`, the line's
   * link takes the reader to them when no field of the form needs anything.
   */
  outsideAttention?: IFormOutsideAttention;
  /**
   * The readiness line's own words for this form, in place of the app-wide labels' "Ready" and "Incomplete". A form
   * that is one page of several says what its complete state means ("This page is set"), so a reader does not take
   * the first page, all set, for the finished thing while a Next leads on to more. Each word not given keeps the
   * labels' (`setReqraftLabels`).
   */
  readinessLabels?: IFormReadinessLabels;
  /**
   * Compact mode only: the three status-box headers stay pinned to the top of
   * whatever scrolls while their own box is in view. Default `true`.
   *
   * A box header is the only thing that says which bucket a row is in — `Set`,
   * `Needs attention`, `Optional`. On a form long enough to scroll it leaves
   * the screen, and every row below it then reads as an undifferentiated list:
   * the reader deep inside `Optional` has no way to tell it from `Set` except
   * by scrolling back. Pinning the header is what keeps the answer on screen.
   *
   * ALL THREE behave identically, deliberately. They are one control rendered
   * three times, differing only in label, tint and icon; a reader who has
   * scrolled into the Optional box needs to know that exactly as much as one
   * who has scrolled into Set, and a rule that pinned only some of them would
   * make the absence of a pinned header mean two different things (this box has
   * no header vs. you are above every box).
   *
   * A header can never outlive its own box: `position: sticky` is bounded by
   * its containing block, so each header unpins as its box scrolls away and at
   * most ONE box header is ever pinned at a time. The pin costs one header's
   * height, not three.
   *
   * Off by construction for a nested (`arg_schema`) sub-form — it sits inside
   * the parent form's card and owns no scroll context to pin against.
   *
   * On a NARROW form this also takes the pin off the form's own toolbar, so the
   * two never cost a third of a phone's screen between them — see the note at
   * the panel's `stickyHeader`.
   *
   * Turn it off where the form is one item in a scrolling LIST of forms: there
   * the reader is choosing which form to read, and a box header pinned from the
   * item they have scrolled past is chrome belonging to something they have
   * left.
   */
  compactStickyBoxHeaders?: boolean;
  /**
   * Compact mode only: an open field's card keeps its heading (the field's name, badges and actions) on screen while
   * its long body is read. Default `true`.
   *
   * It pins only while the card is more than one and a half times the height of its scroll area, the rule of every
   * pinned heading in the Qore apps, so a card that fits never pins. It pins under the form's own
   * pinned toolbar and box header, never over them. Off by construction in a nested (`arg_schema`) sub-form: its
   * card sits in the parent's card, whose heading pins instead.
   *
   * Turn it off where the card's own editor pins a heading of its own that says as much: the host's open test
   * case pins a band that names the case and leads back to the cases.
   */
  compactStickyCardHeaders?: boolean;
  /**
   * Compact mode only: how many pixels of the HOST's own sticky chrome sit
   * above this form, inside the same scroll container.
   *
   * Sticky offsets do not compose by themselves — every pinned thing resolves
   * `top` against the same scrollport, so two of them with the same offset land
   * on top of each other. A host that pins a bar of its own (a page header
   * carrying a name and a Run control, say) measures it and passes the height
   * here; the form then pins its toolbar below that bar, and its box headers
   * below the toolbar, instead of underneath both.
   *
   * Default `0` — the form is the topmost pinned thing in its scroller.
   */
  compactStickyOffset?: number;
  /**
   * Compact mode only: which parts of the form's toolbar to show. `true`
   * (default) shows all of it; `false` hides the whole thing.
   *
   * The parts already hide themselves when they have nothing to say — the
   * completion meter needs at least one counted option, and the search and
   * field-picker need more than one option to pick between — so reach for this
   * only to hide something that WOULD have rendered. A per-action form asking
   * for one value, say, has a meter reading 0/1 that tells the reader nothing
   * they cannot see in the row below it.
   *
   * Hiding `search` removes the only way to run a query, which is what forces
   * a collapsed box open; `compactCollapsedGroups` then fully determines what
   * is open.
   */
  compactToolbar?: boolean | IFormEngineToolbarParts;
  /** Compact mode only: per-group display metadata (label / icon / subtitle /
   * order) — the server only sends the bare group key. */
  groups?: Record<string, IFormEngineGroup>;
  /**
   * Async schema source (used when `options` is absent): transport-agnostic,
   * called on mount and on identity change (memoize it); the engine owns the
   * loading/error lifecycle and fires `onOptionsLoaded` on success.
   */
  optionsLoader?: () => Promise<IQorusFormSchema>;
  onValidityChange?: (isValid: boolean, data: IFormValidityData) => void;
  /**
   * SEAM (reqraft): extra hover actions prepended to each option row — where
   * the IDE renders its `allowAi` AI-assist button. A factory receives the
   * option's name/schema/value (the context the host's `AiAssistanceAction`
   * captures); the consumer injects the button, reqraft stays AI-free.
   */
  optionActions?: TOptionActions;
  /**
   * Whether per-option injected actions collapse into the row's overflow menu
   * instead of rendering as inline buttons.
   *
   * `'auto'` (default) collapses when the device cannot hover or the viewport is
   * narrow — on a phone a hover-gated action would otherwise be unreachable, and
   * a row has no width for a button strip. `'always'` / `'never'` force it, which
   * consumers can use for a known-mobile surface and stories use to capture the
   * collapsed state deterministically.
   *
   * Actions beyond `MAX_INLINE_OPTION_ACTIONS` always overflow into the menu, so
   * a consumer injecting many actions can never blow out the row.
   */
  optionActionsCollapse?: 'auto' | 'always' | 'never';
  /**
   * The HOST is still loading something this form needs.
   *
   * Declared because it was already read (`rest.skeleton`) and honoured by the
   * loading gate, but undeclared props are invisible to the people who need
   * them — and the reason to reach for this is not obvious.
   *
   * A host that resolves anything before it can render a form — an option list
   * fetched by `get_message`, a schema id resolved over the wire — has a wait of
   * its own that ends just as this component's begins. Drawing its own
   * placeholder for that first half and then handing over produces TWO
   * placeholders in series for one load, from two different components: the DOM
   * node is replaced, the geometry can differ, and the page relayouts in the
   * middle of waiting. Measured on the Qorus alert rule, whose three sections
   * each did this — six placeholder mounts where three would do.
   *
   * Passing the host's own wait in here instead makes ONE component own the
   * whole wait, from the host's first fetch to this form's last, with one
   * placeholder and one DOM node.
   */
  skeleton?: boolean;
  /**
   * What the HOST is waiting for, when it hands its wait down via `skeleton`.
   *
   * Without it every host wait reads as the same word and the reading stops at
   * the package boundary — measured on the live alert rule, three sections all
   * reported `host` and the next step was guessing which of the host's own five
   * conditions had fired. Surfaced as `data-wait` on the placeholder.
   */
  skeletonReason?: string;

  /**
   * SEAM (reqraft): consumer-injected field editors for types reqraft doesn't
   * ship (IDE domain fields). Keyed by field `type`/`ui_type`; forwarded through
   * `TemplateField` to the `AutoFormField` override seam.
   */
  componentOverrides?: Record<string, React.FC<any>>;
  /**
   * Draws the read-first preview of a `code-editor` value.
   *
   * The built-in preview is a plain monospace block, because this package
   * cannot ship a syntax highlighter -- a code editor is the very dependency it
   * keeps out, which is why the *editor* for `code-editor` also arrives through
   * `componentOverrides`. A host that already has a highlighter supplies one
   * here; everyone else keeps the plain block.
   */
  codePreviewRenderer?: TCodePreviewRenderer;
  /**
   * A collapsed row's summary drawn by the host, by `ui_type`: for an editor that reports a status of its own,
   * shown where the generic summary would be ("2 items"). Display only; the value and the form's validity are
   * untouched.
   */
  readSummaries?: Record<string, TReadSummary>;
  /** Names stored values for display, including each list item. Undefined uses the built-in label.
   * An empty string omits the label. Nested forms inherit the formatter. */
  formatValue?: TFormValueLabel;
  /**
   * The `ui_type`s of the host's own editors (`componentOverrides`) that are too tall or nested to edit in a row:
   * a row of one of them opens its editor in the card below it, as a hash or a schema does, not in the row's value
   * column (which is about 240px). The form's own complex types (`hash`, `list`, `schema-definition`,
   * `processor-mappings`, ...) open in the card whatever this says.
   *
   * In a read-only form, a row of one of them, and a row the host summarizes (`readSummaries`), opens its card with
   * the editor read-only, and its fullscreen view: its summary is one line, and the form draws no preview of its
   * own under it, so this is where what it holds is read.
   */
  cardEditorTypes?: string[];
  /**
   * Draws every markdown description this form shows -- the inline row
   * description, the focused-editing header, and the field help dialog.
   *
   * A host with field descriptions has markdown elsewhere too, on its object
   * pages and in its catalogues. Without this the same description renders one
   * way inside a form and another way outside it, and the built-in dialect --
   * no GFM, no host heading scale -- is the one nobody chose. Supplying a
   * renderer here makes the form agree with the rest of the application.
   */
  markdownRenderer?: TMarkdownRenderer;
  /**
   * The `ui_type` names among `componentOverrides` that select a bespoke editor
   * but store their value as the schema's plainer `type` (a `cron` editor stores
   * a string). Declaring them here keeps the field's stored `type` correct —
   * without it the renderer name is written into the value and validation and
   * round-tripping both break. Merged with reqraft's own built-in list, so a
   * consumer's new editor no longer needs a reqraft release to be handled.
   */
  rendererOnlyUiTypes?: string[];
  /**
   * The `ui_type` names whose own editor renders templates as chips INLINE.
   *
   * For these the template selector is suppressed and the field's editor is
   * shown instead — the selector would replace a control the author can type in
   * with one they can only pick from. Merged with reqraft's built-in list
   * (`richtext`), the same way `rendererOnlyUiTypes` is.
   */
  templateAwareUiTypes?: string[];
  /**
   * Extra `ui_type` names that mean "a value of any type", for the purpose of
   * offering the per-type choices in the row's menu.
   *
   * A field that pins no concrete type offers "enter a value of type X" for
   * each type the form knows. That was gated on the schema saying
   * `ui_type: 'any'` alone, which misses two cases: an option that declares its
   * untypedness as `type: 'auto'` and carries no `ui_type` at all (the server
   * spells an assertion's Expected Value exactly that way), and an option whose
   * `ui_type` is a HOST's own untyped editor. Merged with reqraft's built-ins
   * (`any`, `auto`), the same way `templateAwareUiTypes` is.
   */
  anyLikeUiTypes?: string[];

  /**
   * Bag of values forwarded from an outer FormEngine scope, used as a
   * fallback when a field's `inherit_props` names a sibling that isn't in
   * this form's own `availableOptions`. Populated automatically when
   * FormEngine renders a nested `arg_schema` sub-form (through
   * AutoFormField's hash / list mount sites) so that each level accumulates
   * its ancestors' inherited props. Consumers rarely set this by hand — it's
   * plumbing for the inherit_props scope-forwarding contract.
   */
  inheritedFromParent?: Record<string, unknown>;

  /**
   * Opt-in: on mount, drop the user straight into the first field they must
   * fill — the first empty, focusable field (in schema/sort order) that is
   * `required` or a member of a still-unsatisfied one-of `required_groups`
   * group. Disabled, readonly, read-only-form, and dependency-locked fields are
   * skipped. In compact (read-first) mode the target row is expanded through
   * the engine's own `expandedOptions` state, so its editor gains focus with no
   * DOM scraping or synthetic clicks. It opens one row, for the life of the
   * instance: the first field that needs an answer when that field first
   * appears in the form - with the schema, or in a piece of it that arrives
   * later - until it has opened one or the user has made their first move
   * (opened or closed a row, pointed into the form, come into it from the
   * keyboard). A field already in the form that comes to need an answer (a
   * value edited, a server-driven update) does not re-open or re-focus; only a
   * remount re-arms it. It also never steals focus from a control the user has
   * already moved into. No-op in classic (non-compact) mode. Default: off.
   */
  autoFocusFirstRequired?: boolean;

  /**
   * Opt-in: on mount, OPEN the first row that needs attention — without taking
   * focus.
   *
   * `autoFocusFirstRequired` fuses two decisions that are not the same: which
   * row is open (layout) and where the caret is (focus). Focus is the half that
   * can be stolen, so that flag waits for focus to be free — and a form mounted
   * BY a click never sees free focus, because the button that mounted it still
   * has it. Adding a list item is exactly that case: the row the author must
   * fill stayed shut behind a second click, and the flag that exists to prevent
   * it could not fire.
   *
   * Opening a row takes nothing from the user, so this half needs no guard. Use
   * it where the mount is already the answer to a deliberate action; use
   * `autoFocusFirstRequired` where the form is the destination and the caret
   * should land in it. Setting both keeps the focusing behaviour. Same contract:
   * one row, for the life of the instance, the first field that needs an answer
   * when it first appears, until it has opened one or the user has made their
   * first move. No-op in classic mode. Default: off.
   */
  expandFirstRequired?: boolean;

  /** Open editable required rows as they become available. Each opens once. In calm forms the open editors share a stacked layout. */
  expandRequiredFields?: boolean;

  /**
   * Names of read-first rows to open on mount, in addition to whatever the
   * user opens afterwards.
   *
   * Which rows are expanded is otherwise private to the engine, which is
   * fine while expansion is only ever a click. It stops being fine when the
   * expanded row is part of an address: a consumer whose field renders its
   * own routable surface (a table whose rows open panes with their own URLs)
   * can restore the pane from the URL, but not the row that has to be open
   * for the pane to exist at all — so a pasted or reloaded link lands on a
   * collapsed form.
   *
   * Applied once, on the first render that actually CONTAINS one of the named
   * rows — not merely the first render with any rows — so a schema arriving in
   * pieces still gets its address applied rather than spending the one shot on
   * a form the field had not reached yet.
   *
   * It never re-expands a row the user has since collapsed, and it does not
   * participate in `expandMode: 'single'` accordion collapsing — the caller is
   * naming a starting point, not driving the state. That holds against the
   * engine's own openers too: `expandFirstRequired` / `autoFocusFirstRequired`
   * open their target ALONGSIDE these rows in single mode instead of replacing
   * them. Only a remount re-arms it. No-op in classic (non-compact) mode.
   */
  initialExpandedOptions?: string[];
  /**
   * Rows to open now, while the form is drawn: each new `key` opens the named rows, alongside those already open.
   *
   * `initialExpandedOptions` names where a form starts and is spent once; this is for a host that must take the
   * reader to a row later - a save refused for a field inside a row the reader has since closed - without
   * drawing the form again, which would throw away what is open and typed in its other rows. A key seen before
   * opens nothing again, so a host re-rendering with the same request does not reopen what the reader closed.
   * No-op in classic (non-compact) mode.
   */
  expandOptionsRequest?: { options: string[]; key: string | number };
  /**
   * Rows whose editor is always open: the editor is the field's content, not a value to open, change and close (the
   * host's test cases). Each is open as soon as the form holds it, and nothing closes it, neither a click on its
   * label, nor Escape, nor another row opening in `expandMode: 'single'`. It draws no Done, no Clear value and no
   * Cancel, so what it holds is kept: a value is changed in the editor itself. The box holding one is open for it,
   * the folded Optional box included, and the row opens whether or not the value holds the field yet: an optional
   * field that is disabled with a message saying why is information, and folded away its reason is never read.
   * No-op in classic (non-compact) mode.
   */
  alwaysExpandedOptions?: string[];

  /**
   * Which record or object `value` belongs to. When it changes, the form takes the new `value` as it is: an
   * edit made to the previous record and still on its way is not carried into the new one.
   *
   * Without it, a `value` that changes while the form holds an edit of its own is taken as the host changing
   * the same record, and the two are merged (the form keeps what it edited and the host did not). A host
   * that switches the form to a different record therefore passes its id here - or remounts the form with a
   * React `key`, which also resets which rows are open (see design/IDE_INTEGRATION.md).
   */
  valueKey?: string | number;

  /**
   * Cap how many rows a status box shows before the rest fold behind a
   * "N more fields" control. Applies to every box — Needs attention, Set and
   * Optional alike — so a long form stays scannable instead of making the
   * reader page past one box to reach the next.
   *
   * Optional keeps its own rule on top of this: a box that would have
   * collapsed but holds preselected rows shows those rows rather than an
   * arbitrary first-N. The cap then applies to that set, so
   * `maxFieldsShown: 5` over 10 preselected fields shows 5 — and opening the
   * control reveals EVERY row in the box, not just the other 5 preselected
   * ones, because once the reader has asked to see more, hiding the rest is
   * the same defect one level down.
   *
   * Unset (the default) leaves every box uncapped.
   */
  maxFieldsShown?: number;
}

// Option types rendered full-width (IDE Options parity, commit 8e6b7781).
const STRECHABLE_TYPES = new Set<TQorusType>(['tool-catalog' as TQorusType]);
/** How faded reqore draws a panel's title icon. */
const PANEL_TITLE_ICON_ALPHA = 0.7;
/** How many told changes a form remembers (`toldChanges`): far more than can wait in React's queue at once. */
const TOLD_CHANGES_KEPT = 500;

/* A calm form's editors come in two widths: the value column's, for text, URLs, lists and providers, and a short one
   for a value that is short by nature - a number or a date (`ShortControlContext`). A phone gives every editor the
   whole width. */
const CALM_SHORT_EDITOR_TYPES = new Set<string>(['int', 'integer', 'float', 'number', 'date']);

/** No rows: one array, so a form with none hands its rows the same one every render. */
const NO_OPTION_NAMES: string[] = [];

const FormEngineImpl = ({
  name,
  uniqueName,
  value,
  onChange,
  onSingleOptionsChange,
  onDependableOptionChange,
  placeholder,
  noValueString, // eslint-disable-line @typescript-eslint/no-unused-vars
  isValid, // eslint-disable-line @typescript-eslint/no-unused-vars
  url,
  customUrl,
  operatorsUrl,
  onOptionsLoaded,
  recordRequiresSearchOptions,
  readOnly,
  onReadOnlyActivate,
  allowTemplates = true,
  interfaceContext,
  templateFieldProps,
  forceDropdown,
  showTypeToggle = true,
  compact,
  // Read through the context `FormEngine` provides (resolved there against an
  // inherited appearance); destructured only to keep it out of `rest`.
  appearance: _appearance, // eslint-disable-line @typescript-eslint/no-unused-vars
  // Destructured only to keep it out of `rest` (and so off the DOM). The gutter
  // this prop documents was never implemented: it was passed to the wrap as
  // `$flush`, whose styled template had no interpolation slot, so it has always
  // been a no-op. Removing it from the API is a separate, breaking change —
  // every consumer passing it today already gets the flush layout by default.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  compactFlush = false,
  compactNested = false,
  compactPlainUpTo = 1,
  compactScroll = 'host',
  compactPanelProps,
  compactCollapsedGroups: compactCollapsedGroupsProp,
  compactBoxLabels,
  revealRequired = false,
  focusAttentionRequest,
  focusFieldRequest,
  onAttentionChange,
  outsideAttention,
  readinessLabels,
  compactStickyBoxHeaders = true,
  compactStickyCardHeaders = true,
  compactStickyOffset = 0,
  compactToolbar = true,
  commitMode = 'immediate',
  expandMode = 'single',
  onCommit,
  operators: operatorsProp,
  groups,
  optionsLoader,
  onValidityChange,
  optionActions: optionActionsProp,
  optionActionsCollapse = 'auto',
  componentOverrides: componentOverridesProp,
  codePreviewRenderer,
  readSummaries: readSummariesProp,
  formatValue,
  cardEditorTypes: cardEditorTypesProp,
  // consumed by the wrapper below, which publishes it to every description this
  // form draws; destructured here only so it cannot reach `rest` and be spread
  // onto a DOM node
  markdownRenderer: _markdownRenderer, // eslint-disable-line @typescript-eslint/no-unused-vars
  rendererOnlyUiTypes,
  templateAwareUiTypes,
  anyLikeUiTypes,
  inheritedFromParent,
  autoFocusFirstRequired,
  expandFirstRequired,
  expandRequiredFields,
  initialExpandedOptions,
  expandOptionsRequest,
  alwaysExpandedOptions: alwaysExpandedOptionsProp,
  valueKey,
  maxFieldsShown,
  // The form's own props, read here and never handed on to the collection drawn below (`{...rest}`).
  options: optionsSchema,
  stringTemplates,
  skeletonReason,
  ...rest
}: IFormEngineProps) => {
  const feWords = useReqraftLabels().formEngine;
  /* A host's lists and maps, as the same reference while they say the same thing: a host that writes them as
     literals in its render handed a new one every time, and the rows' context was rebuilt with each (useEqualValue). */
  const optionActions = useEqualValue(optionActionsProp);
  const componentOverrides = useEqualValue(componentOverridesProp);
  const readSummaries = useEqualValue(readSummariesProp);
  const cardEditorTypes = useEqualValue(cardEditorTypesProp);
  const alwaysExpandedOptionsList = useEqualValue(alwaysExpandedOptionsProp);
  /** The rows that stay open (`alwaysExpandedOptions`), in a compact form. */
  const alwaysExpandedOptions = (compact && alwaysExpandedOptionsList) || NO_OPTION_NAMES;
  // Built-ins + whatever the consumer declared for its own injected editors.
  const isRendererOnly = useMemo(
    () => createRendererOnlyUiTypeCheck(rendererOnlyUiTypes),
    [JSON.stringify(rendererOnlyUiTypes)]
  );
  // Pointer CAPABILITY and viewport WIDTH are different questions and both
  // matter here: a hover-gated action is unreachable without a hover, and a
  // phone-width row has no space for a button strip either way. Both now come
  // from Reqore's context (one subscription for the whole app) rather than a
  // reqraft-local matchMedia hook.
  //
  // Both are always set by `ReqoreProvider`, and the peer floor (>= 0.74.0) is
  // the version that sets them. A defensive `?? true` here would be dead code:
  // `useReqoreProperty` THROWS on a context that lacks the key, so an older
  // Reqore fails at the hook rather than degrading to a default.
  const isHoverCapable = useReqoreProperty('isHoverCapable');
  const isMobile = useReqoreProperty('isMobile');
  const collapseOptionActions =
    optionActionsCollapse === 'always' ? true
    : optionActionsCollapse === 'never' ? false
    : !isHoverCapable || !!isMobile;
  /* One control height in a calm form: an open field's editor is Reqore's small control (32px) where a mouse
     points at it, and its normal one (38px) on a phone or a touch screen, where a finger has to land on it. */
  const calmEditorSize: 'small' | 'normal' = !isHoverCapable || isMobile ? 'normal' : 'small';
  /* The schema, as the form should ASK it — not always as it was served.
     `resolveDegenerateRequiredGroups` turns a one-of group that has a single
     member in this schema back into a plain required field, because a choice
     with one option is not a choice. `withoutDescriptionsThatRepeatTheName`
     drops a description that only repeats its option's name, which the form
     drew twice ("Connection to Shopify" as the name and as the line under it).
     Applied here, at the one place the schema
     enters the component, so the header, the chips, the messages, the meter and
     the read-first summary cannot disagree about it: every one of them reads
     `options`, and none of them has to know the rule. */
  const [servedOptions, setOptions] = useState<IQorusFormSchema | undefined>(
    optionsSchema || undefined
  );
  const options = useMemo(
    () => withoutDescriptionsThatRepeatTheName(resolveDegenerateRequiredGroups(servedOptions)),
    [servedOptions]
  );
  /* Whether the schema the form holds is the one in force: its host is not waiting behind the skeleton, and a
     schema the host hands down has been taken in (`servedOptions` follows the `options` prop a render later).
     Until then the value is neither pruned against the schema nor emitted. A host loading the schema hands an
     empty or an earlier one meanwhile; read against that, every stored field was "not on this instance" and
     was removed, so a Qog state opened before its options had loaded showed them empty and, once emitted,
     lost them. */
  const hostSchemaPending =
    !optionsLoader &&
    !url &&
    !customUrl &&
    optionsSchema !== servedOptions &&
    JSON.stringify(optionsSchema || undefined) !== JSON.stringify(servedOptions);
  const schemaInForce = !rest.skeleton && !hostSchemaPending;
  // optionsLoader lifecycle: loading feeds the skeleton gate, error the banner.
  const [optionsLoading, setOptionsLoading] = useState<boolean>(!!optionsLoader && !optionsSchema);
  const [optionsError, setOptionsError] = useState<string | undefined>();
  // Operators: prop-provided (compact) or fetched via operatorsUrl (dpql,
  // ported from IDE Options) — the fetch overrides the seeded prop value.
  const [operators, setOperators] = useState<IOperatorsSchema | undefined>(operatorsProp);
  // Remote-fetch loading (ported from IDE Options); only relevant when one of
  // the fetch urls is set — schema-as-props consumers never see the skeleton.
  const [loading, setLoading] = useState<boolean>(!!(url || customUrl || operatorsUrl));
  const confirmAction = useReqoreProperty('confirmAction');
  const theme = useReqoreTheme();
  const calm = useIsCalmForm();
  const [focusedEditing, setFocusedEditing] = useState<string>();
  // the open field the reader is working in (`editingOption`)
  const [editingOption, setEditingOption] = useState<string>();
  const [showFieldTypes, setShowFieldTypes] = useState<boolean>(false);
  // Global toggle (toolbar ⓘ): reveal the short-description info panel on every
  // field that has a short_desc. Per-row ⓘ overrides still win over it.
  // Global field-info visibility, tri-state: `undefined` = default (critical
  // messages auto-open, the rest closed); `true` = show all; `false` = hide all
  // (even message fields). The toolbar ⓘ drives it.
  const [showAllDescriptions, setShowAllDescriptions] = useState<boolean | undefined>(undefined);
  const [showHelpForOption, setShowHelpForOption] = useState<string | undefined>();
  const [showInvalidOptionsOnly, setShowInvalidOptionsOnly] = useState<boolean>(false);
  // Which options are expanded into their editor (several can be open at once).
  const [expandedOptions, setExpandedOptionsState] = useState<string[]>([]);
  /** The rows that stay open, read by every change to the open rows. */
  const alwaysExpandedRef = useRef<string[]>(alwaysExpandedOptions);
  alwaysExpandedRef.current = alwaysExpandedOptions;
  /** Every change to the open rows goes through here: a row that stays open, once open, is never closed by one. */
  const setExpandedOptions = useCallback((update: React.SetStateAction<string[]>) => {
    setExpandedOptionsState((prev) => {
      const next = typeof update === 'function' ? update(prev) : update;
      const kept = alwaysExpandedRef.current.filter(
        (name) => prev.includes(name) && !next.includes(name)
      );

      return kept.length ? [...next, ...kept] : next;
    });
  }, []);
  // The fields the person has opened and left. An empty required field becomes a
  // fault only then (or after a submit attempt, `revealRequired`): a form nobody has
  // touched is not already wrong.
  const [visitedOptions, setVisitedOptions] = useState<string[]>([]);
  const lastExpandedOptions = useRef<string[]>([]);
  useEffect(() => {
    const left = lastExpandedOptions.current.filter((name) => !expandedOptions.includes(name));
    lastExpandedOptions.current = expandedOptions;
    if (left.length) {
      setVisitedOptions((prev) => {
        const added = left.filter((name) => !prev.includes(name));
        return added.length ? [...prev, ...added] : prev;
      });
    }
  }, [expandedOptions]);
  /** Status boxes whose "N more fields" control the reader has opened. Keyed by
      box so opening Optional does not also unfold Set. */
  const [expandedMoreBoxes, setExpandedMoreBoxes] = useState<TFormEngineBoxKey[]>([]);

  // --- Reveal a status box's content when it is opened ----------------------
  //
  // The status boxes stack, so the last one ("Optional", which holds every
  // not-yet-added field) sits at the bottom of the form — frequently at the
  // bottom of the scroll container too. Opening it mounts its rows BELOW the
  // fold: the box's own header is all that stays on screen, the click appears to
  // have done nothing, and the fields it just revealed have to be hunted for by
  // scrolling.
  //
  // The box that was just opened, read by the layout effect below. Held as state
  // rather than acted on inside the collapse handler because the handler runs
  // BEFORE React re-renders — at that moment the rows do not exist yet, so the
  // box has not grown and there is nothing to scroll to. A layout effect runs
  // after the DOM is updated and before paint, which makes the reveal
  // deterministic instead of a guessed delay.
  const [openedStatusBox, setOpenedStatusBox] = useState<string | undefined>(undefined);
  /* Calm: what the reader last did to a status box's fold, by box - closed it at its heading, or opened it there or
     at the line a folded box says what it holds on (`collapsedContent`). Where they did nothing, the form's own rule
     decides (`compactCollapsedGroups`), and a search, a field asked for or a field kept open opens it whatever they
     did. The panel is told every change, so its line can open it. */
  const [boxFoldChoice, setBoxFoldChoice] = useState<Partial<Record<TFormEngineBoxKey, boolean>>>({});
  const statusBoxRefs = useRef<Record<string, HTMLDivElement | null>>({});
  useLayoutEffect(() => {
    if (!openedStatusBox) {
      return;
    }
    const element = statusBoxRefs.current[openedStatusBox];
    // Consume it either way: a box that has gone (a search narrowed it out of
    // existence) must not leave a pending reveal armed for a later render.
    setOpenedStatusBox(undefined);
    // `scrollIntoView` is not implemented in jsdom, and a missing reveal must
    // never break a form.
    if (!element?.scrollIntoView) {
      return;
    }
    // 'nearest' scrolls the MINIMUM needed: nothing at all when the box is
    // already fully visible, and a top-alignment when it is taller than the
    // viewport (header plus the first rows — the right answer for a long
    // Optional list). Anything else moves the page when it did not need to.
    element.scrollIntoView({
      block: 'nearest',
      behavior:
        window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth',
    });
  }, [openedStatusBox]);
  // Each row's box as it is shown, which a row the person is at work in keeps when what it holds says another
  // (`stableBucketOf`). Keyed by option name.
  const settledBucket = useRef<Record<string, 'attention' | 'set' | 'optional'>>({});
  // Each row's own node, drawn into once and moved between the boxes (`rowPlaces`)
  const rowHosts = useRowHosts();
  // Which boxes are open, so a collapsed box's rows are not drawn (`rowPlaces`)
  const openBoxes = useOpenBoxes();
  // Measured form width (not viewport — the form lives in drawers/panels of
  // arbitrary width) drives the stacked narrow layout.
  const [compactWrapRef, { width: compactWrapWidth }] = useMeasure<HTMLDivElement>();
  // Own handle on the scroll wrap (useMeasure's ref is a callback, no `.current`)
  // so the label-column measurement can publish its CSS var on the element. It's
  // STATE, not a ref: the wrap mounts only after the loading-skeleton gate
  // resolves, so the measurement effect must re-run when the node appears — a
  // ref wouldn't retrigger it.
  const [compactWrapNode, setCompactWrapNode] = useState<HTMLDivElement | null>(null);
  // Ref mirror of the wrap node for callbacks that must not re-create when it
  // mounts (flashOptions reads it inside a rAF).
  const compactWrapNodeRef = useRef<HTMLDivElement | null>(null);
  const setCompactWrap = useCallback(
    (node: HTMLDivElement | null) => {
      compactWrapRef(node);
      compactWrapNodeRef.current = node;
      setCompactWrapNode((prev) => (prev === node ? prev : node));
    },
    [compactWrapRef]
  );
  // The rows the person is at work in, which stay in the box they are shown in until they are left (`rowHold`)
  const heldRows = useHeldRows({
    wrap: compactWrapNode,
    rowHosts,
    enabled: !!compact && !readOnly,
  });
  const { opened: rowOpened, closed: rowClosed } = heldRows;
  /* Once the person is at work in a form that is all Optional (a row of it open, or holding the focus), the form
     does not fold the Optional box by itself while it is mounted: the first field set made Set a box beside it, and
     the box they were filling in closed under them. */
  const optionalKeptOpen = useRef(false);
  /* Declared here, not where it is first USED in the render: the sticky
     measurement below takes it as a dependency, and a dependency array is
     evaluated during render — a `const` declared further down would still be
     in its temporal dead zone. */
  /* The label column the rows are laid out with: measured from the labels (see below), the
     default until it is. A form stacks its rows where its value column would be too narrow
     beside it (`isCompactNarrow`), not at one form width whatever its labels are. */
  const [compactLabelColumn, setCompactLabelColumn] = useState<number>(COMPACT_LABEL_COL);
  // the label column holds a finger's help button where the pointer is a finger (`labelAffordanceWidth`)
  const coarsePointer = useCoarsePointer();
  /* The wrap's width as it is laid out the moment it mounts, read before it is first drawn.
     `useMeasure` reports only from a ResizeObserver, after the browser's next layout, so until
     then the width was 0 and a narrow form drew its first frames as a wide one: on a 190px form
     a 220px name column, and the editor of an open row in a 0px column past the row's right edge.
     Anything opened in those frames was laid out there - a picker focused as the form appeared
     had its list closed as hidden. The observer's figure takes over once it has one. */
  const [mountedWrapWidth, setMountedWrapWidth] = useState(0);
  useLayoutEffect(() => {
    if (!compactWrapNode) {
      return;
    }

    const style = getComputedStyle(compactWrapNode);
    const contentWidth =
      compactWrapNode.clientWidth -
      (parseFloat(style.paddingLeft) || 0) -
      (parseFloat(style.paddingRight) || 0);

    setMountedWrapWidth((current) => (current === contentWidth ? current : contentWidth));
  }, [compactWrapNode]);
  const compactLaidOutWidth = compactWrapWidth || mountedWrapWidth;
  const compactNarrow =
    !!compactLaidOutWidth &&
    // a calm row always has its dot slot and its ⋯ after its value
    isCompactNarrow(compactLaidOutWidth, compactLabelColumn, calm ? CALM_ROW_TRAILING : 0);
  // a stacked form too narrow for an open row's label beside its actions (`isCompactCramped`)
  const compactNarrowClass = compactNarrow ?
      `readfirst-narrow${isCompactCramped(compactLaidOutWidth) ? ' readfirst-cramped' : ''}`
    : '';

  /* How much pinned chrome sits above a status-box header.
  
     Sticky offsets do not compose on their own: everything pinned in one
     scroller resolves `top` against the same scrollport, so a box header and
     this form's own toolbar both asking for 0 land on top of each other — and
     the toolbar is the loser, because it renders first and the box header wins
     on z-order. Covering it hides the search, which is the one control that
     forces a collapsed box open.
  
     So the box headers pin BELOW the toolbar, at the host's own offset plus the
     toolbar's height. Measured, not assumed: the toolbar is a completion meter,
     a search row and a field picker that each hide themselves when they have
     nothing to say, and what is left wraps differently at every form width.
     Zero when this form draws no toolbar at all. */
  const [compactToolbarHeight, setCompactToolbarHeight] = useState(0);
  useLayoutEffect(() => {
    const wrap = compactWrapNode;
    if (!compact || !wrap || compactNested || !compactStickyBoxHeaders) {
      setCompactToolbarHeight(0);
      return undefined;
    }
    const header = wrap.querySelector<HTMLElement>(':scope > .reqore-panel > .reqore-panel-title');
    if (!header) {
      setCompactToolbarHeight(0);
      return undefined;
    }
    const read = () =>
      setCompactToolbarHeight((prev) => {
        /* Only a toolbar that is ITSELF pinned takes room off the top. A host
           can switch the pin off (`compactPanelProps.stickyHeader`), and it
           does where the form is a couple of fields inside a longer page — and
           a box header offset by a toolbar that scrolls away would float a
           header's height below the top edge with nothing under it. Read from
           the element rather than from the props that produced it, so every
           route to that decision is accounted for. */
        /* A Reqore that pins a header only while its panel is clearly taller than its scroller
           (reqore#715) says whether it pins in `data-pins-header`, and decides it
           after it has measured, so the toolbar was not sticky yet when this first read it. */
        const says = header.getAttribute('data-pins-header');
        const pinned = says !== null ? says === 'true' : getComputedStyle(header).position === 'sticky';
        /* Rounded down: a box header that overlaps the toolbar's last fraction of a pixel covers nothing of it,
           and one rounded to the nearest pixel could pin up to half a pixel below it, a sliver every row scrolled
           under them showed through as a line across the form. */
        const next = pinned ? Math.floor(header.getBoundingClientRect().height) : 0;
        return prev === next ? prev : next;
      });
    read();
    /* jsdom and older engines have no ResizeObserver; the one-shot read above
       still gives the right answer for a form whose toolbar never reflows. */
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(read);
    observer?.observe(header);
    /* The pin can change without the toolbar's size changing: Reqore measures first and pins
       after, and pins no more once the form is short. */
    const pinWatch =
      typeof MutationObserver === 'undefined' ? undefined : new MutationObserver(read);
    pinWatch?.observe(header, { attributes: true, attributeFilter: ['data-pins-header'] });
    return () => {
      observer?.disconnect();
      pinWatch?.disconnect();
    };
    /* `compactNarrow` is a dependency, not decoration: crossing the width
       breakpoint takes the pin OFF the toolbar without changing its height, so
       the ResizeObserver never fires and a stale 124px would go on offsetting
       the box headers below a toolbar that is no longer there. */
  }, [compact, compactNested, compactStickyBoxHeaders, compactNarrow, compactWrapNode, options]);

  /* The color a calm form sits on, for its pinned toolbar's glass.

     A calm form has no surface of its own, so the toolbar has to paint one to
     keep the rows that scroll under it from showing through the meter and the
     search — and it has to be the host's color, or it draws a band across the
     form before anything has moved. The host is whatever paints first above the
     form: the page, a drawer's panel surface, a card. Read once it mounts (and
     when the theme changes), not assumed from the theme's main color. */
  const [compactHostColour, setCompactHostColour] = useState<number[]>();
  useLayoutEffect(() => {
    if (!calm || !compact || compactNested || !compactWrapNode) {
      setCompactHostColour(undefined);
      return;
    }
    for (let node = compactWrapNode.parentElement; node; node = node.parentElement) {
      const [r, g, b, alpha = 1] = (getComputedStyle(node).backgroundColor.match(/[\d.]+/g) || [])
        .slice(0, 4)
        .map(Number);
      if (alpha > 0 && b !== undefined) {
        setCompactHostColour((prev) =>
          prev?.[0] === r && prev?.[1] === g && prev?.[2] === b ? prev : [r, g, b]
        );
        return;
      }
    }
    setCompactHostColour(undefined);
  }, [calm, compact, compactNested, compactWrapNode, theme]);

  // Global label-column sizing: size the label column to the WIDEST field label
  // across the whole form, clamped to [MIN, MAX], and publish it as a CSS var on
  // the scroll wrap. Both the grid column and the value-surface offsets read the
  // var, so the surface stays glued to the (now variable) column edge. Measured
  // off-DOM from the option labels — stable regardless of filtering/scroll, so it
  // never reflows as rows come and go.
  useLayoutEffect(() => {
    const wrap = compactWrapNode;
    if (!compact || !wrap) {
      return;
    }
    const family = getComputedStyle(wrap).fontFamily || 'sans-serif';
    const measurer = document.createElement('span');
    // Match StyledRowLabel's typography (font-weight 600, 13px) so the measured
    // width matches what the row actually renders.
    measurer.style.cssText = `position:absolute;left:-9999px;top:-9999px;visibility:hidden;white-space:nowrap;font:600 13px ${family};`;
    document.body.appendChild(measurer);
    let widest = 0;
    forEach(options || {}, (schema, name) => {
      measurer.textContent = (schema?.display_name as string) || name;
      widest = Math.max(widest, measurer.offsetWidth);
    });
    document.body.removeChild(measurer);
    // The affordances are added AFTER the clamp, not inside it.
    //
    // They used to be inside — `min(MAX, widest + 28)` — which quietly spends the
    // allowance the moment the labels are long enough to reach the ceiling. Past
    // that point the column is exactly MAX and the text is free to use all of it,
    // so the trailing `?` has nowhere to sit on the last line and wraps onto a
    // line of its own. That is what an auth profile's authorization block showed:
    // "Require All Of These Permissions" filling the column with a lone `?`
    // beneath it.
    //
    // Clamping the TEXT and then adding the affordance means the reserved space
    // survives at every label length. MAX still bounds how much room the NAME may
    // take, which is what it is for; the asterisk and the `?` are chrome that has
    // to fit beside it either way.
    const text = Math.min(LABEL_COL_MAX, Math.round(widest));
    // a finger's help button is wider than a mouse's (`labelAffordanceWidth`); a short name's column is the floor
    const column = Math.max(LABEL_COLUMN_MIN, text + labelAffordanceWidth(coarsePointer));
    wrap.style.setProperty(LABEL_COL_VAR, `${column}px`);
    setCompactLabelColumn(column);
  }, [compact, options, theme, compactWrapNode, coarsePointer]);
  // Editing rows pin min-height to the measured read row they replace, so the
  // toggle never shifts neighbours (height varies with chrome — measure it).
  const readRowHeights = useRef<Record<string, number>>({});
  // Required-groups linkage: hovering a group chip highlights every member row;
  // clicking a sibling in the chip's popover scrolls to it and flashes it.
  const [highlightedOptions, setHighlightedOptions] = useState<string[]>([]);
  /* The rows flashing, and which time this is. A flash is a CSS animation that plays once when its class is set
     and ends on the row's own background, so nothing takes the class off again: a timer did, 1.4s later, and that
     update came from no event at all, so React reported it (and the context it changed, once for every row reading
     it) as an update a test had not waited for - a thousand times a story in the host's API schema forms.
     `generation` says which time it is, so a row that flashes again starts its animation again (`CompactRow`). */
  const [flash, setFlash] = useState<{ names: string[]; generation: number }>({
    names: [],
    generation: 0,
  });
  const flashedOptions = flash.names;
  const flashGeneration = flash.generation;
  const flashOptions = useCallback((optionNames: string[], scrollToFirst = false) => {
    if (scrollToFirst && optionNames[0]) {
      // Defer to the next frame: when this fires for a field that just changed
      // panels, its row has only just re-mounted in the new box — scrolling in the
      // same tick targets the stale (pre-move) layout, so the page doesn't budge.
      // A rAF lets the new position settle first.
      requestAnimationFrame(() => {
        // Scoped to THIS engine's wrap: several compact engines can be mounted at
        // once with colliding field names (e.g. one form per state in the qog
        // template drawer, each with `guild`/`channel`), and a document-wide
        // lookup grabs the first match in the DOM — scrolling the container to a
        // DIFFERENT form's row. No document fallback for the same reason.
        const target = compactWrapNodeRef.current?.querySelector<HTMLElement>(
          `.readfirst-row[data-field="${optionNames[0]}"]`
        );
        // Only when it is not already in view, and never under a pinned box
        // header: `block: 'center'` scrolled a row that was in plain sight and
        // centred it against the whole scrollport, so the header pinned at the
        // top was drawn over it (see `revealRow`).
        if (target) {
          revealRow(
            target,
            window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches ? 'auto' : 'smooth'
          );
        }
      });
    }
    setFlash((current) => ({ names: optionNames, generation: current.generation + 1 }));
  }, []);
  const flashOption = useCallback(
    (optionName: string) => flashOptions([optionName], true),
    [flashOptions]
  );

  // Follow a field across panels: when its status bucket changes — e.g. a field
  // filled in moves to Set — scroll to its new row and flash it so it's easy to
  // keep track of. `settledBucket` holds each field's current panel, so diffing it
  // after every render catches the move the instant it lands in the new panel. A
  // field the person was at work in moves when they leave it (`rowHold`): they are
  // somewhere else by then, and stay there, so it is flashed and not scrolled to.
  // Runs every render; the diff is cheap and only fires on an ACTUAL move.
  const prevSettledBucket = useRef<Record<string, 'attention' | 'set' | 'optional'>>({});
  const takeReleasedRows = heldRows.takeReleased;
  useEffect(() => {
    if (!compact) return;
    const cur = settledBucket.current;
    const prev = prevSettledBucket.current;
    const moved = Object.keys(cur).find((name) => prev[name] && prev[name] !== cur[name]);
    prevSettledBucket.current = { ...cur };
    const left = takeReleasedRows();
    if (moved) {
      flashOptions([moved], !left.has(moved));
    }
  });

  // Info panels auto-open on Tier-1 content; the per-row user override sticks.
  const [infoPanelOverrides, setInfoPanelOverrides] = useState<Record<string, boolean>>({});
  // Toolbar filters affect the listed rows only — the meter reflects the full set.
  const [requiredOnly, setRequiredOnly] = useState<boolean>(false);
  const [compactQuery, setCompactQuery] = useState<string>('');
  // Compact field sort (Fields menu → "Sort by"); 'schema' = declared order.
  const [compactSort, setCompactSort] = useState<TCompactSort>('schema');
  const [localValue, setLocalValue] = useState<{
    fields: TQorusForm | TQorusFlatForm;
    meta?: IOptionsOnChangeMeta;
  }>(() => ({
    fields: fixOptions(value, options || {}, undefined, isRendererOnly),
    meta: undefined,
  }));
  const originalValue = useRef<any>();
  // The value as of the last commit, for a handler that reads it after it has had the fields' held-back edits
  // sent and taken in (`flushPendingEdits`): its own `localValue` is the one from before them.
  const committedLocalValue = useRef(localValue);
  useLayoutEffect(() => {
    committedLocalValue.current = localValue;
  });
  // the edits the fields of this form still hold back (`FormEngine` makes the scope)
  const formEdits = React.useContext(PendingEditsContext);
  // Track the last value we emitted via onChange so we can skip re-applying fixOptions
  // when the parent echoes it back as the new value prop (controlled component loop prevention)
  const lastEmittedValue = useRef<TQorusForm | TQorusFlatForm | undefined>(value);
  /**
   * A `localValue` that is only a MIRROR of the incoming `value`, and so must
   * never be emitted back as though this form had answered something.
   *
   * `localValue` is derived state: the sync-down effect below rebuilds it from
   * the `value` prop. When that rebuild adds nothing (`fixOptions` had no
   * default to materialise), the result says exactly what the parent already
   * holds, and emitting it is not a change — it is this form repeating the
   * parent's own words back at it.
   *
   * That repetition is harmless in a form that owns its state outright and
   * fatal in one that shares a parent with a NESTED engine. The two write to
   * the same parent value, so each sees the other's write arrive as an external
   * change; `lastEmittedValue` is then always one step behind and its guard
   * never fires. The engines alternate between two states forever, several
   * times a second, and the newer write is repeatedly overwritten by the older
   * one. Measured in the test editor: the row's summary flipped between two
   * readings indefinitely and `setTimeout` was starved past a 45-second
   * deadline.
   *
   * Only a mirror that CHANGES nothing is held back. A rebuild that restores a
   * required or preselected field's default still emits, because that default
   * is genuinely new information the parent has to be told about — which is the
   * whole reason the sync-down runs `fixOptions` at all.
   */
  const mirroredValue = useRef<TQorusForm | TQorusFlatForm | undefined>(undefined);
  /**
   * Every emit the parent has yet to feed back, not only the last one. A parent that takes the value back
   * late (a store, a debounced owner, a slow render) echoes an older emit after this form has emitted a newer
   * one. Compared with `lastEmittedValue` alone, that echo read as the parent's own change, and the sync-down
   * reset the form to it: the field under the cursor went back a step and the keys typed since were lost
   * ("I have value" came out as "I he value" in a story under load).
   */
  const inFlight = useEmittedValues<TQorusForm | TQorusFlatForm | undefined>(sameReportedValue);
  /**
   * The `value` (and `valueKey`) as of the last commit: what a new `value` is a change from. The sync-down
   * merges the host's change against it, and the emit effect tells by it that the host changed the value in
   * the very commit it runs in. Updated by the last effect of each commit (below the sync-down).
   */
  const seenValue = useRef<TQorusForm | TQorusFlatForm | undefined>(value);
  const seenValueKey = useRef<string | number | undefined>(valueKey);
  /** Whether `value` is the host's own change, made since the last commit: neither seen before nor a report of
   *  this form's coming back. */
  const isHostsOwnChange = (): boolean =>
    valueKey !== seenValueKey.current ||
    (!sameReportedValue(value, seenValue.current) &&
      !inFlight.includes(value) &&
      !sameReportedValue(value, lastEmittedValue.current));

  if (originalValue.current === undefined && size(value)) {
    originalValue.current = localValue.fields;
  }

  const unavailableOptionsCount = useRef(0);
  const { compactValue, loading: typesLoading } = useQorusTypes();
  // an option's type in words, while the form shows field types (it said the type's code, `<string>`)
  const typeName = useTypeName();
  const templates = useTemplates(allowTemplates, stringTemplates, interfaceContext);

  useEffect(() => {
    /* Nothing is emitted until the schema is in force (`schemaInForce`): read against the empty or earlier
       schema a host hands down while it loads its own, the value is no answer, and emitted it wiped a Qog
       state's stored options the moment the state was opened.

       When it comes into force this check runs (it is a dependency). A host also shows the skeleton for other
       waits: qorus-ide shows it while the templates load, with the schema already there. The form completes the
       value meanwhile (a required field's default, e.g. the server's `created_by_user`), and nothing read it
       again when the skeleton cleared: the default was shown and never emitted, so never saved. A value that
       adds nothing still emits nothing. */
    if (!schemaInForce) {
      return;
    }
    /* The host changed the value in this same commit (effects run in order, and this one runs before the
       sync-down that takes the change in). The form's copy was made before that change: sent, it overwrote
       the host's change, the sync-down then took the host's value in, and the next commit sent that back -
       the form and the host traded places on every commit, forever (the host's OPC UA node
       editor, its namespace flipping between the old and the renamed one). The sync-down below merges the
       change with the form's own edits, and the next commit reports the result. */
    if (isHostsOwnChange()) {
      return;
    }
    if (
      !shouldEmitLocalValue({
        localValue: localValue.fields,
        value,
        mirroredValue: mirroredValue.current,
      })
    ) {
      return;
    }

    const toEmit = size(localValue.fields) ? (localValue.fields as TQorusForm) : undefined;
    /* The host holds this report now, not the value the mirror was rebuilt from. Kept, the mirror read a later
       edit back to that value as a mirror and held it back: a note the host had loaded as "A", edited to "AB"
       and put back to "A" stayed "AB" in the host while the field showed "A", and a name typed out to the one
       the host had suggested stayed at the part reported first. The host's next change of its own sets it again
       (the sync-down below). */
    mirroredValue.current = undefined;
    lastEmittedValue.current = toEmit;
    inFlight.record(toEmit);
    const meta = size(localValue.meta) ? localValue.meta : undefined;
    // Batched mode still emits every staged change (consumers may want to
    // live-validate), but flags it as a draft — persistence waits for Save.
    onChange?.(name, toEmit, commitMode === 'batched' ? { ...(meta || {}), draft: true } : meta);
  }, [JSON.stringify(localValue), schemaInForce]);

  useUpdateEffect(() => {
    // When a loader owns the schema, ignore controlled `options` syncs so a
    // late/undefined `options` prop can't clobber the loaded schema.
    if (optionsLoader) {
      return;
    }
    setOptions(optionsSchema);
  }, [JSON.stringify(optionsSchema)]);

  // Fetch the schema on mount and on loader identity change.
  useEffect(() => {
    if (!optionsLoader) {
      return undefined;
    }

    let cancelled = false;
    setOptionsLoading(true);
    setOptionsError(undefined);

    // `Promise.resolve().then(...)` so a synchronous throw in the loader is
    // funnelled into the same rejection path as an async failure.
    Promise.resolve()
      .then(() => optionsLoader())
      .then((loaded) => {
        if (cancelled) {
          return;
        }
        setOptions(loaded || {});
        onOptionsLoaded?.(loaded || {});
        setOptionsLoading(false);
      })
      .catch((error) => {
        if (cancelled) {
          return;
        }
        /* A loader built on `query` rejects with a cancel when its request is
           abandoned (the query cache was cleared mid-flight). The schema was not
           refused, so it is not an error to show: the form just stops waiting. */
        if (isQueryCancelled(error)) {
          setOptionsLoading(false);
          return;
        }
        setOptionsError(
          error instanceof Error ? error.message : String(error ?? feWords.failedToLoadOptions)
        );
        setOptionsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [optionsLoader, feWords]);

  // --- Remote schema fetching, ported from IDE Options (systemOptions.tsx
  // lines 394-462 + 504-522). reqraft's `query()` replaces the host's
  // `fetchData` — same `{ data, ok, error }` shape and `api/latest/` prefix;
  // the host's leading-slash URLs are normalised away.
  const getFetchUrl = useCallback(() => customUrl || `options/${url}`, [customUrl, url]);

  useMount(() => {
    if (url || customUrl) {
      (async () => {
        setOptions(undefined);
        setLoading(true);
        const data = await queryUnlessCancelled<IQorusFormSchema>({ url: getFetchUrl() });

        // abandoned: nobody is waiting for this schema any more
        if (!data) {
          return;
        }

        if (!data.ok || data.data === null) {
          setLoading(false);
          setOptions({});
          return;
        }
        setLocalValue({
          fields: fixOptions(value, data.data, undefined, isRendererOnly),
          meta: undefined,
        });
        if (!operatorsUrl) {
          setLoading(false);
        }
        setOptions(data.data);
        onOptionsLoaded?.(data.data);
      })();
    }

    if (operatorsUrl) {
      (async () => {
        setOperators(undefined);
        setLoading(true);
        const data = await queryUnlessCancelled<IOperatorsSchema>({
          url: operatorsUrl.replace(/^\//, ''),
        });

        if (!data) {
          return;
        }

        if (!data.ok) {
          setLoading(false);
          setOperators({});
          return;
        }
        setOperators(data.data);
        setLoading(false);
      })();
    }
  });

  // Changing the source clears the current value and re-seeds the form from
  // the freshly fetched schema (IDE semantics).
  useUpdateEffect(() => {
    if (url || customUrl) {
      (async () => {
        setOptions(undefined);
        setLoading(true);
        const data = await queryUnlessCancelled<IQorusFormSchema>({ url: getFetchUrl() });

        // abandoned: nobody is waiting for this schema any more
        if (!data) {
          return;
        }

        if (!data.ok) {
          setLoading(false);
          setOptions({});
          return;
        }
        if (!operatorsUrl) {
          setLoading(false);
        }
        setOptions(data.data);
        onOptionsLoaded?.(data.data);
        setLocalValue({
          fields: fixOptions({}, data.data, undefined, isRendererOnly),
          meta: undefined,
        });
      })();
    }
  }, [url, customUrl]);

  useUpdateEffect(() => {
    if (operatorsUrl) {
      (async () => {
        setOperators(undefined);
        setLoading(true);
        const data = await queryUnlessCancelled<IOperatorsSchema>({
          url: operatorsUrl.replace(/^\//, ''),
        });

        if (!data) {
          return;
        }

        if (!data.ok) {
          setLoading(false);
          setOperators({});
          return;
        }
        setLoading(false);
        setOperators(data.data);
      })();
    }
  }, [operatorsUrl]);

  /* Operators a host passes after the form is drawn (it fetched them itself): the form takes them, as it takes them
     on its first draw. They were read once, so a host's late operators never reached the form, and a row compared by
     one did not say its condition. A form that fetches its own (`operatorsUrl`) keeps what it fetched. */
  useUpdateEffect(() => {
    if (!operatorsUrl) {
      setOperators(operatorsProp);
    }
  }, [JSON.stringify(operatorsProp)]);

  useUpdateEffect(() => {
    const fixedValue = fixOptions(value, options || {}, undefined, isRendererOnly);

    // When the value we're receiving is the one we just emitted AND fixOptions has nothing to
    // meaningfully add or change, skip the update. This breaks the controlled-component loop for
    // arg_schema fields while still allowing required/preselected options to be restored (in that
    // case fixedValue will differ from value, so we don't skip).
    // The compare is empty-normalized: fixOptions can round-trip a required-empty field between
    // `{ value: '' }` and no `value` key — without normalizing, that cosmetic difference reads as a
    // change and re-fixes forever (e.g. byte-size / expression / ruled string fields).
    // Note: compare fixedValue against value, not localValue.fields — localValue may have been
    // updated by nested FormEngine emissions, so comparing against it would never skip.
    /* What this rebuild lets us agree with the parent on — `undefined` when it
       contributed something the parent has yet to learn. */
    const agreed = agreementFromRebuild(fixedValue, value);
    // a different record: nothing of the previous one is carried into it (see `valueKey`)
    const sameRecord = valueKey === seenValueKey.current;
    // the echo of an emit still in flight - the last or an older one - is not the parent's change
    const echo = inFlight.isEcho(value);
    if (sameRecord && (echo || sameReportedValue(value, lastEmittedValue.current))) {
      /* The form's own report coming back. Whatever the rebuild adds - a schema that changed in the same
         commit, a field the host does not store - is added to the form's copy, never by going back to the
         report: the report may be older than edits made since (an echo of "a" arriving after "ab" was
         reported lost the "b"). Nothing changes when the form's copy has it all already. */
      const rebuild = (fields: TQorusForm | TQorusFlatForm) =>
        fixOptions(fields, options || {}, undefined, isRendererOnly);
      if (!isEqual(rebuild(localValue.fields), localValue.fields)) {
        // the parent has to learn what the rebuild added
        mirroredValue.current = undefined;
      }
      /* What the host changed beside a field's value is taken (its type, say): the report is recognised by its
         values (see `takeHostsAttributes`). */
      const base = seenValue.current;
      setLocalValue((current) => {
        const rebuilt = rebuild(takeHostsAttributes(value, current.fields, base) as TQorusForm);
        return isEqual(rebuilt, current.fields) ? current : { fields: rebuilt, meta: current.meta };
      });
      return;
    }

    if (!originalValue.current && size(fixedValue)) {
      originalValue.current = fixedValue;
    }

    /* Remember a mirror so the emit effect can tell one from an answer, and
       record the agreement it represents. A rebuild that DID add something
       leaves both alone — the parent has to learn about it. */
    mirroredValue.current = agreed;
    if (agreed !== undefined) {
      lastEmittedValue.current = agreed;
    }

    if (!sameRecord) {
      setLocalValue({ fields: fixedValue, meta: undefined });
      return;
    }
    // The host's change, with the form's own edits it did not touch kept (see `mergeOwnEdits`).
    const base = seenValue.current;
    setLocalValue((current) => {
      const merged = mergeOwnEdits(value, current.fields, base);
      return {
        fields:
          merged === value ? fixedValue : (
            fixOptions(merged, options || {}, undefined, isRendererOnly)
          ),
        meta: undefined,
      };
    });
  }, [JSON.stringify(options), JSON.stringify(value), isRendererOnly, valueKey]);

  // Last of the value effects: what the next commit's `value` is a change from.
  useEffect(() => {
    seenValue.current = value;
    seenValueKey.current = valueKey;
  });

  /* What a change tells the host, and the row it closes: never from inside the state updater that makes the change.
     React runs a pending updater during the next render, so a host's setState called there came from this form's
     render ("Cannot update a component while rendering a different component"), and the host's update landed out of
     order. The updater only records what the change is to tell, under the change's own number, so a second run of
     the same updater (StrictMode) replaces it rather than adding to it; it is told after the commit that holds it.

     And it is told ONCE. React runs an updater again for as long as its update waits in the queue behind one of a
     lower priority (a context listener's update is one), on every render until that one is done - and the row the
     change closed is closed in this effect, so each telling made another render, which ran the updater again: a pick
     that closed its row closed it again and told the host again, until React gave up ("Maximum update depth
     exceeded"; a datasource picked in a drawer whose list arrived late). */
  const changeReports = useRef(
    new Map<
      number,
      { optionName: string; val: any; fields: TQorusForm; changesDependents: boolean; closesRow: boolean }
    >()
  );
  const changeCount = useRef(0);
  /** The changes already told, by number (the last few hundred: an updater runs again only while it waits). */
  const toldChanges = useRef(new Set<number>());
  useLayoutEffect(() => {
    if (!changeReports.current.size) {
      return;
    }
    const reports = Array.from(changeReports.current.entries());
    changeReports.current.clear();
    for (const [change, { optionName, val, fields, changesDependents, closesRow }] of reports) {
      if (toldChanges.current.has(change)) {
        continue;
      }
      toldChanges.current.add(change);
      if (toldChanges.current.size > TOLD_CHANGES_KEPT) {
        toldChanges.current.delete(toldChanges.current.values().next().value as number);
      }
      if (changesDependents) {
        onDependableOptionChange?.(optionName, val, fields, options);
      }
      onSingleOptionsChange?.(optionName, fields[optionName]);
      if (closesRow) {
        // a pick that closes the row is leaving it, as Done is (`rowHold`)
        rowClosed(optionName);
        // a row already closed is left as it is: a new list is a render for nothing
        setExpandedOptions((prev) =>
          prev.includes(optionName) ? prev.filter((name) => name !== optionName) : prev
        );
      }
    }
  });

  const handleValueChange = useCallback(
    (optionName: string, val?: any, _type?: string, isFunction?: boolean) => {
      const change = ++changeCount.current;
      setLocalValue(({ fields = {} }) => {
        const schemaType = getOptionSchemaStorageType(options?.[optionName], isRendererOnly);
        const isAnyLike = isUntypedOptionType(schemaType);
        // For any/auto schema types, preserve the user's chosen type stored in the field
        const resolvedSchemaType =
          isAnyLike && (fields[optionName] as IQorusFormField)?.type ?
            ((fields[optionName] as IQorusFormField).type as TQorusType)
          : (
            (fields[optionName] as IQorusFormField)?.type === options?.[optionName]?.ui_type &&
            isRendererOnly((fields[optionName] as IQorusFormField)?.type)
          ) ?
            schemaType
          : schemaType || ((fields[optionName] as IQorusFormField)?.type as TQorusType);
        // A field reports back the type it was drawn as, which for a renderer-only editor (markdown, cron,
        // dpql, ...) is the editor's name rather than the type the value is stored as. Storing that name
        // sent a description as `{type: "markdown"}`, which the server decodes by type and so parsed as
        // YAML. A type picked for an untyped field is never renderer-only, so it still wins.
        const emittedType = _type && !isRendererOnly(_type as TQorusType) ? _type : undefined;
        const type =
          emittedType ||
          getTypeAndCanBeNull(resolvedSchemaType, options?.[optionName]?.allowed_values).type;

        if (!(fields as TQorusForm)[optionName]) {
          const defaultOperators: TOperatorValue = reduce(
            operators || {},
            (filteredOperators: TOperatorValue, operator, operatorKey) => {
              if (operator.selected) {
                return [...(filteredOperators as string[]), operatorKey];
              }
              return filteredOperators;
            },
            []
          );
          if ((defaultOperators as string[])?.length) {
            return {
              fields: {
                ...fields,
                [optionName]: {
                  type,
                  value: val,
                  op: defaultOperators,
                },
              },
            };
          }
        }

        // IDE Options model: the 4th `onChange` argument (`isFunction`, sent
        // by TemplateField/auto) drives the option's `is_expression` flag;
        // the value itself is the raw AST `{ exp, args }`.
        const updatedValue: TQorusForm = {
          ...(fields as TQorusForm),
          [optionName]: {
            ...(fields as TQorusForm)[optionName],
            type: type as TQorusType,
            value: val,
          },
        };

        /* The flag belongs to the VALUE, so a change that said nothing about it
           does not throw it away — `undefined` is no opinion, not a denial.
           Deleting it unconditionally left the AST on the row with nothing
           marking it as one: an assertion's Expected Value came back from a
           saved draft drawn as a two-field hash of `exp` and `args`, because
           merely opening the row and reverting had stripped the flag. */
        if (
          shouldMarkAsExpression(
            isFunction,
            val,
            ((fields as TQorusForm)[optionName] as { is_expression?: boolean })?.is_expression
          )
        ) {
          (updatedValue[optionName] as { is_expression?: boolean }).is_expression = true;
        } else {
          delete updatedValue[optionName].is_expression;
        }

        const meta: IOptionsOnChangeMeta = {};
        const changesDependents =
          !!options?.[optionName]?.has_dependents &&
          val !== undefined &&
          val !== (fields as TQorusForm)[optionName]?.value;

        if (changesDependents) {
          forEach(options, (option, depName) => {
            /* A dependency is `name`, `name=value` or `name!=value`, so the
               entry has to be PARSED to find which option it names. Compared as
               a whole string, only the bare spelling ever matched — so a field
               declared `depends_on: ['subject_iface_kind=workflow']` was never
               cleared when that option changed.
            
               What that cost: a test whose subject was switched from a workflow
               to a service kept the workflow's `Subject Interface Version`.
               Services and jobs are versioned but only the latest is testable,
               so the field no longer applied, yet it stayed on the form as a
               locked control in front of a value the author could not clear —
               the value being there is exactly what stops the field being
               withheld outright. */
            if (
              option.depends_on &&
              flatten(option.depends_on).some(
                (dependency) => parseDependency(dependency as string).name === optionName
              ) &&
              updatedValue[depName]
            ) {
              updatedValue[depName].value = undefined;
            }
          });
        }

        if (size(options?.[optionName]?.on_change)) {
          meta.events = options?.[optionName]?.on_change;
        }

        const closesRow =
          compact &&
          !readOnly &&
          shouldAutoCollapseCompactOption(
            options?.[optionName],
            val,
            !!(updatedValue[optionName] as { is_expression?: boolean } | undefined)?.is_expression
          );

        changeReports.current.set(change, {
          optionName,
          val,
          fields: updatedValue,
          changesDependents,
          closesRow: !!closesRow,
        });

        return {
          fields: updatedValue,
          meta,
        };
      });
    },
    [
      onSingleOptionsChange,
      onDependableOptionChange,
      isRendererOnly,
      compact,
      readOnly,
      rowClosed,
      JSON.stringify(options),
      JSON.stringify(operators),
    ]
  );

  const handleOperatorChange = useCallback(
    (optionName: string, currentValue: TQorusForm, operator: string, index: number) => {
      setLocalValue?.({
        fields: {
          ...currentValue,
          [optionName]: {
            ...currentValue[optionName],
            op: fixOperatorValue(currentValue[optionName].op).map((op, idx) => {
              if (idx === index) {
                return operator;
              }
              return op as string;
            }),
          },
        },
        meta: undefined,
      });
    },
    []
  );

  const handleAddOperator = useCallback(
    (optionName: string, currentValue: TQorusForm, index: number) => {
      setLocalValue?.({
        fields: {
          ...currentValue,
          [optionName]: {
            ...currentValue[optionName],
            op: insertAtIndex(fixOperatorValue(currentValue[optionName].op), index, null),
          },
        },
        meta: undefined,
      });
    },
    []
  );

  const handleRemoveOperator = useCallback(
    (optionName: string, currentValue: TQorusForm, index: number) => {
      setLocalValue?.({
        fields: {
          ...currentValue,
          [optionName]: {
            ...currentValue[optionName],
            op: fixOperatorValue(currentValue[optionName].op).filter((_op, idx) => idx !== index),
          },
        },
        meta: undefined,
      });
    },
    []
  );

  const buildBadges = useCallback(
    (option: TQorusFormFieldSchema, optionName: string): IReqorePanelProps['badge'] => {
      const badges: IReqorePanelProps['badge'] = [];

      if (option.required || option.required_groups) {
        badges.push({
          icon: 'Asterisk',
          size: 'tiny',
          leftIconProps: {
            size: 'tiny',
          },
          color: 'transparent',
          minimal: true,
          iconColor: option.required_groups ? 'warning:lighten:7' : 'danger:lighten:7',
          tooltip: {
            delay: 300,
            content: getRequiredOptionMessage(options || {}, option.required_groups, optionName),
          },
        });
      }

      if (option.has_dependents) {
        badges.push({
          icon: 'LinkUnlink',
          intent: 'info',
          size: 'tiny',
          tooltip: {
            content: feWords.dependentOptionsWarning,
            delay: 300,
          },
        });
      }

      return badges;
    },
    [options, feWords]
  );

  const fixedValue: TQorusForm = (localValue.fields || {}) as TQorusForm;

  const removeSelectedOption = useCallback((optionName: string) => {
    setLocalValue?.(({ fields }) => {
      const newFields = cloneDeep(fields as TQorusForm);
      delete newFields[optionName];
      return {
        fields: newFields,
        meta: undefined,
      };
    });
    // Collapse it too: a removed field drops back to the (collapsed) Optional box
    // as a quiet addable row — if it was being edited, that editor must close
    // rather than linger as an open editor for a field that's no longer added.
    rowClosed(optionName);
    setExpandedOptions((prev) => prev.filter((name) => name !== optionName));
  }, [rowClosed]);

  const handleAddOptionalFieldChange = useCallback(
    (_name: string, optionName: unknown) => {
      handleValueChange(
        optionName as string,
        getDefaultValue(options?.[optionName as string]),
        getTypeAndCanBeNull(
          getOptionSchemaStorageType(options?.[optionName as string], isRendererOnly),
          options?.[optionName as string]?.allowed_values
        ).type
      );
    },
    [JSON.stringify(options), handleValueChange]
  );

  const availableOptions: TQorusForm = useMemo(() => {
    if (!options) {
      return {};
    }
    unavailableOptionsCount.current = 0;

    return Object.keys(fixedValue)
      .sort((a, b) => {
        const aSort = (options[a] as any)?.sort || 0;
        const bSort = (options[b] as any)?.sort || 0;
        return aSort - bSort;
      })
      .reduce((newValue: TQorusForm, optionName) => {
        const option = fixedValue[optionName];
        if (!options?.[optionName]) {
          // not on this instance - unless the schema is not yet the one in force (see `schemaInForce`)
          if (schemaInForce) {
            unavailableOptionsCount.current += 1;
            removeSelectedOption(optionName);
          }
          return newValue;
        }

        const rendererType = getType(
          (options[optionName].ui_type || options[optionName].type) as TQorusType,
          operators,
          (option as IQorusFormField)?.op
        );
        const storageType = getOptionFieldStorageType(
          optionName,
          (option as IQorusFormField)?.type,
          options,
          operators,
          (option as IQorusFormField)?.op,
          isRendererOnly,
          optionHoldsExpression(option)
        );

        if (!isPlainObject(option)) {
          return {
            ...newValue,
            [optionName]: {
              type: storageType || rendererType,
              value: option,
            },
          };
        }

        return {
          ...newValue,
          [optionName]: { ...(option as IQorusFormField), type: storageType || rendererType },
        };
      }, {});
  }, [
    isRendererOnly,
    JSON.stringify(fixedValue),
    JSON.stringify(options),
    unavailableOptionsCount.current,
    JSON.stringify(operators),
    showInvalidOptionsOnly,
    schemaInForce,
  ]);
  /* The schema and the values, as one value while neither changes: every row reads it through a selector
     (`OptionFieldMessages`), and a new object on each render of the form asked every row again. */
  const optionsContextValue = useMemo(
    () => ({ schema: options, value: availableOptions }),
    [options, availableOptions]
  );

  // Per required-group: its member options, and which member (if any) already
  // satisfies it — drives the "One of" chips and the "covered by" notes.
  const requiredGroupsInfo = useMemo(() => {
    const members: Record<string, string[]> = {};
    forEach(options || {}, (optionSchema, name) => {
      (optionSchema?.required_groups || []).forEach((groupName: string) => {
        (members[groupName] = members[groupName] || []).push(name);
      });
    });
    const satisfiedBy: Record<string, string | undefined> = {};
    Object.keys(members).forEach((groupName) => {
      satisfiedBy[groupName] = members[groupName].find(
        (name) => !isOptionValueEmpty((availableOptions as TQorusForm)?.[name]?.value)
      );
    });
    return { members, satisfiedBy };
  }, [JSON.stringify(options), JSON.stringify(availableOptions)]);

  /* One bag per field, rebuilt only when something it is made of changes — the
     schema that declares the `inherit_props`, the sibling values they resolve
     against, or the scope handed in from an outer form. Held per field rather
     than per form because each field's bag is different: `inherit_props` is
     declared on the field. See `inheritedScopeFor` for what a churning bag
     costs the field that receives it. */
  const inheritedScopes = useMemo(() => {
    const scopes = new Map<string, Record<string, unknown>>();
    for (const optionName of Object.keys(options ?? {})) {
      scopes.set(
        optionName,
        inheritedScopeFor(
          options?.[optionName]?.inherit_props,
          availableOptions,
          inheritedFromParent
        )
      );
    }
    return scopes;
  }, [options, availableOptions, inheritedFromParent]);

  // Dependency linkage (3a): when filling a dependency unlocks rows, flash
  // them once — the form visibly "opens up" instead of silently changing.
  const dependencyLockedNames = useMemo(() => {
    const names: string[] = [];
    forEach(options || {}, (optionSchema, name) => {
      if (
        optionSchema?.depends_on &&
        !hasAllDependenciesFullfilled(optionSchema.depends_on, availableOptions, options || {})
      ) {
        names.push(name);
      }
    });
    return names;
  }, [JSON.stringify(options), JSON.stringify(availableOptions)]);
  const previousDependencyLocked = useRef<string[] | null>(null);
  useEffect(() => {
    const previous = previousDependencyLocked.current;
    previousDependencyLocked.current = dependencyLockedNames;
    if (!previous) {
      return;
    }
    const unlocked = previous.filter(
      (name) => !dependencyLockedNames.includes(name) && !options?.[name]?.disabled
    );
    if (unlocked.length) {
      flashOptions(unlocked);
    }
  }, [dependencyLockedNames.join('|')]);

  /* The same thing one level down: a CHOICE that becomes available is as
     invisible as a field that becomes editable, and it is worse, because it
     opens up inside a control the reader may not have open. So the field that
     offers it flashes, which is the affordance that says "look here" without
     claiming the choice was made.

     Keyed by field and by the value's identity, so a value that merely moves in
     the list is not mistaken for one that opened. Fields whose values gate on
     nothing never enter the set, which is nearly all of them. */
  const lockedAllowedValues = useMemo(() => {
    const locked: string[] = [];
    forEach(options || {}, (optionSchema, name) => {
      forEach(optionSchema?.allowed_values || [], (allowedValue) => {
        if (!getAllowedValueAvailability(allowedValue, availableOptions, options || {}).available) {
          locked.push(`${name}\u0000${JSON.stringify(allowedValueOf(allowedValue))}`);
        }
      });
    });
    return locked;
  }, [JSON.stringify(options), JSON.stringify(availableOptions)]);
  const previousLockedAllowedValues = useRef<string[] | null>(null);
  useEffect(() => {
    const previous = previousLockedAllowedValues.current;
    previousLockedAllowedValues.current = lockedAllowedValues;
    if (!previous) {
      return;
    }
    const opened = previous
      .filter((key) => !lockedAllowedValues.includes(key))
      .map((key) => key.split('\u0000')[0]);
    const fields = uniq(opened).filter(
      (name) =>
        !!options?.[name] &&
        !options?.[name]?.disabled &&
        // A field that is itself still locked flashes for its OWN unlocking, in
        // the effect above; two flashes for one change is a flicker, not a cue.
        !dependencyLockedNames.includes(name)
    );
    if (fields.length) {
      flashOptions(fields);
    }
  }, [lockedAllowedValues.join('|')]);

  // The not-yet-added optional fields: everything in the schema the form is not
  // already showing a row for. This ONE list feeds all three ways a field gets
  // added — the inline addable rows, the Fields menu, and its "Select all" — so
  // whatever it leaves out is out of all three at once, and they cannot disagree.
  //
  // A field whose `depends_on` is not fulfilled is left out. It is not an option
  // yet: `hasAllDependenciesFullfilled` is the same predicate that then refuses
  // to let it be edited, so offering it can only end at a row that opens and says
  // it is disabled — the dead end an auth profile's cookie-only fields showed
  // while the scheme was Permissive. Setting the dependency brings the row back
  // (and flashes it — see `dependencyLockedNames`), which is the discoverable
  // path: pick the scheme, and the fields that scheme has appear.
  //
  // Only the not-yet-added ones. A field that already HAS a value stays listed
  // even when its dependency later stops holding — it renders disabled with the
  // reason, so the value is visible and removable rather than silently orphaned
  // in a form that no longer mentions it.
  const filteredOptions: IQorusFormSchema = useMemo(
    () =>
      reduce(
        options,
        (newOptions, option, optName) => {
          if (optName in fixedValue) {
            return newOptions;
          }
          if (
            option?.depends_on &&
            !hasAllDependenciesFullfilled(option.depends_on, availableOptions, options || {})
          ) {
            return newOptions;
          }
          return { ...newOptions, [optName]: option };
        },
        {} as IQorusFormSchema
      ),
    [JSON.stringify(options), JSON.stringify(fixedValue), JSON.stringify(availableOptions)]
  );

  const isOptionValid = useCallback(
    (optionName: string, type: TQorusType, optionValue: any) => {
      // the same "not set" the row's status reads: an empty list is no value
      const isEmpty = isOptionValueEmpty(optionValue);
      // A field whose `depends_on` does not hold does not apply: it is hidden, and nothing in it can make the
      // form invalid - a value it holds is kept, and said in the form's note, valid or not.
      if (dependencyLockedNames.includes(optionName)) {
        return true;
      }
      // An empty field that is not required is not missing.
      if (isEmpty && !options?.[optionName]?.required && !options?.[optionName]?.required_groups) {
        return true;
      }

      return validateField(getType(type), optionValue, {
        has_to_have_value: true,
        optionSchema: options,
        options: availableOptions,
        ...options?.[optionName],
        // The expression flag lives on the field value, not the schema — so an
        // expression value is validated as an expression, not the base type.
        isFunction: (availableOptions?.[optionName] as { is_expression?: boolean })?.is_expression,
        // A field drawn by a bespoke editor (the consumer's own included) is
        // not judged against `allowed_values` as fixed choices.
        hasOwnEditor: isRendererOnly(options?.[optionName]?.ui_type as TQorusType),
      } as any);
    },
    [
      JSON.stringify(options),
      JSON.stringify(availableOptions),
      JSON.stringify(localValue.fields),
      dependencyLockedNames,
      isRendererOnly,
    ]
  );

  const getValidityData = useCallback((): IFormValidityData => {
    const fields: IFormFieldValidityData[] = reduce(
      availableOptions,
      (result, option, optionName) => {
        const type = getOptionFieldStorageType(
          optionName,
          (option as IQorusFormField).type,
          options,
          operators,
          (option as IQorusFormField).op,
          isRendererOnly,
          optionHoldsExpression(option)
        );
        const optionValue = (option as IQorusFormField).value;

        const isRequired = options?.[optionName]?.required;
        const hasRequiredGroups = !!options?.[optionName]?.required_groups;
        // the same "not set" the row's status reads: an empty list is no value
        const isEmpty = isOptionValueEmpty(optionValue);

        let validation: IValidationResult;
        /* A field whose host gives its own reason (`invalid_reason`) is invalid while it does, whatever the
           field makes of its value: the host knows something the field cannot - that a field it names
           is not in the record, that text around a field is not a whole number - and says it in the field,
           in place of the field's own message (`getOptionFieldMessages`). */
        const hostReason = (options?.[optionName] as { invalid_reason?: string } | undefined)
          ?.invalid_reason;

        if (hostReason) {
          validation = { isValid: false, reason: hostReason, reasons: [hostReason] };
        } else {
          /* A required field locked by an unmet `depends_on` does not apply
           while it is locked: it is not in "Needs attention", and an empty one
           does not make the form incomplete either. Otherwise a check whose
           kind is Equals could never be saved, because Minimum — required for
           Between alone — is empty; and a form whose only gaps are fields
           nobody can fill in would say Incomplete with nothing to act on. A
           locked field that still HOLDS a value is validated as before. */
          if (
            dependencyLockedNames.includes(optionName) ||
            (isEmpty && !isRequired && !hasRequiredGroups)
          ) {
            /* A field whose `depends_on` does not hold is hidden and does not apply: nothing in it makes the
               form invalid, empty or holding a value (kept, and said in the form's note). */
            validation = { isValid: true, reasons: [] };
          } else {
            validation = validateFieldWithResult(getType(type), optionValue, {
              has_to_have_value: true,
              optionSchema: options,
              options: availableOptions,
              ...options?.[optionName],
              // The expression flag lives on the field value, not the schema.
              isFunction: (option as { is_expression?: boolean }).is_expression,
              hasOwnEditor: isRendererOnly(options?.[optionName]?.ui_type as TQorusType),
            } as any);
          }
        }

        result.push({
          fieldName: optionName,
          type: getType(type),
          value: optionValue,
          validation,
        });

        return result;
      },
      [] as IFormFieldValidityData[]
    );

    const invalidFields = fields.filter((f) => !f.validation.isValid);

    return {
      isValid: invalidFields.length === 0,
      fields,
      invalidFields,
    };
  }, [
    isRendererOnly,
    JSON.stringify(availableOptions),
    JSON.stringify(options),
    JSON.stringify(operators),
    JSON.stringify(localValue.fields),
    dependencyLockedNames,
  ]);

  const validityData = useMemo(() => getValidityData(), [getValidityData]);
  const invalidFieldNames = useMemo(
    () => new Set(validityData.invalidFields.map((field) => field.fieldName)),
    [validityData]
  );
  const optionsAreValid = validityData.isValid;

  useEffect(() => {
    onValidityChange?.(optionsAreValid, validityData);
  }, [JSON.stringify(validityData)]);

  /* A field whose `depends_on` does not hold is not shown: it is not of use until it applies,
     so it is left out of the form - not shown waiting, locked - and appears once its dependency holds (and
     flashes - see `dependencyLockedNames`). Its value is kept; one it holds meanwhile is said in the form's
     note (`hiddenFieldsWithValues`). */
  const shownOptions = useMemo((): TQorusForm => {
    return reduce(
      availableOptions,
      (newValue, option, optionName) => {
        if (dependencyLockedNames.includes(optionName)) {
          return newValue;
        }
        if (
          showInvalidOptionsOnly &&
          // An open row stays while the reader is in it, as its box does
          // (`stableBucketOf`): the first character typed into an empty required
          // field makes it valid, and hiding it then would pull the field out
          // from under the caret mid-word.
          !expandedOptions.includes(optionName) &&
          isOptionValid(
            optionName,
            getOptionFieldStorageType(
              optionName,
              (option as IQorusFormField).type,
              options,
              operators,
              (option as IQorusFormField).op,
              isRendererOnly,
              optionHoldsExpression(option)
            ),
            (option as IQorusFormField).value
          )
        ) {
          return newValue;
        }
        return { ...newValue, [optionName]: option };
      },
      {}
    );
  }, [
    dependencyLockedNames,
    showInvalidOptionsOnly,
    expandedOptions,
    isRendererOnly,
    JSON.stringify(availableOptions),
    JSON.stringify(options),
    JSON.stringify(operators),
  ]);

  // Read-first STATUS / BOX for one option — lifted to component scope so the
  // status boxes (renderCompact) and the header's "needs attention" count share
  // exactly one definition. One-of group members travel together (bucket by the
  // group's satisfaction); everything else by its own status.
  const schemaMsgIntent = useCallback(
    (name: string): 'danger' | 'warning' | undefined => {
      // Filtered, not raw: a message hidden by its own `when`/`unless` must not
      // color the row or push the field into "Needs attention" — the whole point
      // of a conditional warning is that it is absent while it does not apply.
      const msgs = getShownSchemaMessages(
        (options?.[name] as { messages?: Array<{ intent?: string }> } | undefined)?.messages,
        availableOptions,
        options
      );
      if (msgs.some((m) => m.intent === 'danger')) return 'danger';
      if (msgs.some(messageDrawsAttention)) return 'warning';
      return undefined;
    },
    [JSON.stringify(options), JSON.stringify(availableOptions)]
  );
  const getOptionStatus = useCallback(
    (name: string, hidden = false): TReadFirstStatus => {
      if (hidden) return 'optional';
      const schema = options?.[name];
      const type = getOptionFieldStorageType(
        name,
        (availableOptions as TQorusForm)?.[name]?.type,
        options,
        operators,
        (availableOptions as TQorusForm)?.[name]?.op,
        isRendererOnly,
        optionHoldsExpression((availableOptions as TQorusForm)?.[name])
      );
      const value = (availableOptions as TQorusForm)?.[name]?.value;
      // A schema-declared hash whose every entry is a materialised-but-unset
      // field holds nothing, so it is not "set" — without this the row showed a
      // green set-dot and counted toward the completion meter while the
      // sub-form it summarises said 0/3 set.
      const empty = isOptionValueEmpty(value) || isUnsetSchemaHash(value, schema);
      const reqGroups = (schema?.required_groups as string[] | undefined) || [];
      // Required only while it applies. A field locked by an unmet `depends_on`
      // renders disabled with what unlocks it; nothing the author can do to it
      // is a next step — the next step is the field it depends on, which carries
      // its own status. Counting it here put a guided check's locked Path /
      // Minimum / Maximum under "Needs attention" before its kind was even
      // picked. The moment the dependency holds, it is required again.
      const required =
        !dependencyLockedNames.includes(name) && !!(schema?.required || reqGroups.length);
      const covered =
        empty &&
        reqGroups.some((g) => {
          const by = requiredGroupsInfo.satisfiedBy[g];
          return !!by && by !== name;
        });
      const msgIntent = schemaMsgIntent(name);
      const invalid = (!empty && !isOptionValid(name, type, value)) || msgIntent === 'danger';
      return getReadFirstStatus({
        empty,
        required,
        covered,
        invalid,
        warned: msgIntent === 'warning',
        // a one-of member, once anyone has been to its group (`hasBeenToTheField`)
        visited: hasBeenToTheField(name, {
          visitedOptions,
          revealRequired,
          requiredGroups: reqGroups,
          groupMembers: requiredGroupsInfo.members,
        }),
      });
    },
    [
      revealRequired,
      visitedOptions,
      isRendererOnly,
      JSON.stringify(options),
      JSON.stringify(availableOptions),
      JSON.stringify(operators),
      isOptionValid,
      requiredGroupsInfo,
      schemaMsgIntent,
      dependencyLockedNames,
    ]
  );
  const getOptionBucket = useCallback(
    (name: string, hidden = false): 'attention' | 'set' | 'optional' => {
      // A locked one-of member cannot be the one that satisfies its group, so it
      // does not travel with the group into "Needs attention"; its own status
      // (not required while locked) decides its box.
      if (!hidden && !dependencyLockedNames.includes(name)) {
        const reqGroups = (options?.[name]?.required_groups as string[] | undefined) || [];
        if (reqGroups.length) {
          return reqGroups.some((g) => !requiredGroupsInfo.satisfiedBy[g]) ? 'attention' : 'set';
        }
      }
      return getReadFirstBucket(getOptionStatus(name, hidden));
    },
    [JSON.stringify(options), requiredGroupsInfo, getOptionStatus, dependencyLockedNames]
  );
  // How many fields are in the "Needs attention" box — drives the header link.
  const readFirstAttentionCount = useMemo(
    () =>
      Object.keys(availableOptions || {}).filter(
        // a hidden field (its `depends_on` does not hold) is not in the form, nor in its counts
        (name) => !dependencyLockedNames.includes(name) && getOptionBucket(name) === 'attention'
      ).length,
    [JSON.stringify(availableOptions), getOptionBucket, dependencyLockedNames]
  );
  // How many of those are faults rather than only still to fill in (`pending`). Zero
  // on a new form, so its first box reads "To fill in" without amber.
  const readFirstAttentionFaultCount = useMemo(
    () =>
      Object.keys(availableOptions || {}).filter(
        (name) => getOptionBucket(name) === 'attention' && getOptionStatus(name) !== 'pending'
      ).length,
    [JSON.stringify(availableOptions), getOptionBucket, getOptionStatus]
  );
  /* Fields whose value fails but that are not in the first box: an optional field its host says is wrong
     (`invalid_reason`) stays among the optional ones. They make the form "Incomplete", so the readiness line counts
     them with the faults: it said "Incomplete" and nothing else, with nothing to tell the reader what. */
  const readFirstFaultsOutsideBox = useMemo(
    () =>
      validityData.invalidFields.filter(
        ({ fieldName }) =>
          !!availableOptions?.[fieldName] &&
          !dependencyLockedNames.includes(fieldName) &&
          getOptionBucket(fieldName) !== 'attention'
      ).length,
    [validityData, JSON.stringify(availableOptions), dependencyLockedNames, getOptionBucket]
  );
  // The same two numbers, to a host that draws its own submit control from them.
  const onAttentionChangeRef = useRef(onAttentionChange);
  onAttentionChangeRef.current = onAttentionChange;
  // What the host found wrong outside the fields: in the line and in what the host is told.
  const outsideAttentionCount = Math.max(0, outsideAttention?.count ?? 0);
  useEffect(() => {
    /* The line's numbers, to the one: a field its host says is wrong outside the first box (`readFirstFaultsOutsideBox`)
       is counted in the line, and so in what the host is told - the host's submit read ready while the line said
       "Incomplete · 1 need attention". */
    onAttentionChangeRef.current?.({
      count: readFirstAttentionCount + readFirstFaultsOutsideBox + outsideAttentionCount,
      faults: readFirstAttentionFaultCount + readFirstFaultsOutsideBox + outsideAttentionCount,
    });
  }, [readFirstAttentionCount, readFirstAttentionFaultCount, readFirstFaultsOutsideBox, outsideAttentionCount]);

  const getIntent = useCallback(
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    (optName: string, type: TQorusType, optValue: any, _op: any): TReqoreIntent => {
      const intent =
        isOptionValid(optName, type, optValue) ? undefined
        : recordRequiresSearchOptions ? 'info'
        : 'danger';

      return intent || (options?.[optName] as any)?.intent;
    },
    [isOptionValid, recordRequiresSearchOptions, JSON.stringify(options)]
  );

  const handleShowFieldTypesClick = useCallback(() => setShowFieldTypes((prev) => !prev), []);
  const handleToggleAllDescriptions = useCallback(() => {
    setInfoPanelOverrides({});
    setShowAllDescriptions((prev) => prev !== true);
  }, []);
  const handleToggleInvalidOnly = useCallback(() => setShowInvalidOptionsOnly((prev) => !prev), []);
  const handleRevertChangesClick = useCallback(() => {
    setLocalValue({
      fields: originalValue.current,
      meta: undefined,
    });
  }, [JSON.stringify(options), JSON.stringify(originalValue.current)]);

  // `commitMode='batched'`: which options differ from the committed baseline —
  // drives the per-row Draft chips and the Save/Discard bar.
  const dirtyOptionNames = useMemo(() => {
    if (commitMode !== 'batched') {
      return [];
    }
    const keys = new Set([
      ...Object.keys((localValue.fields as TQorusForm) || {}),
      ...Object.keys((originalValue.current as TQorusForm) || {}),
    ]);
    return Array.from(keys).filter(
      (key) =>
        !isEqual(
          (localValue.fields as TQorusForm)?.[key]?.value,
          originalValue.current?.[key]?.value
        )
    );
  }, [commitMode, JSON.stringify(localValue.fields), JSON.stringify(originalValue.current)]);

  // Save: emit the staged form via onCommit and make it the new baseline, so
  // the Draft chips and the bar clear. Validation gates the button itself.
  const handleCommitClick = useCallback(() => {
    // what a field typed inside its pause is part of what is saved: sent and taken in first
    flushPendingEdits(formEdits);
    const current = committedLocalValue.current;
    const toEmit = size(current.fields) ? (current.fields as TQorusForm) : undefined;
    onCommit?.(name, toEmit, size(current.meta) ? current.meta : undefined);
    originalValue.current = current.fields;
    setLocalValue((latest) => ({ ...latest }));
  }, [formEdits, name, onCommit]);

  const hasOptionChanged = useCallback(
    (optionValue: unknown, optionName: string): boolean => {
      return !isEqual(optionValue, originalValue.current?.[optionName]?.value);
    },
    [JSON.stringify(originalValue.current)]
  );

  const handleOptionLabelClick = useCallback((optionName: string) => {
    setShowHelpForOption(optionName);
  }, []);

  /** Whether the first-required scan below has opened its row, or is spent by the user's first move (see it). Only a
   *  remount arms it again. */
  const hasAutoFocusedRef = useRef(false);
  /** The fields the first-required scan has looked at: it opens a field that needs an answer when the field first
   *  appears in the form, not when one already there comes to need one. */
  const scannedFieldsRef = useRef<Set<string>>(new Set());

  /* A row is opened or closed by what the user did to the row as it was drawn, never by flipping whatever the
     state is by the time React applies the update. A toggle read the direction from the latest state: the
     first-required scan opens its row with an update of its own, and a click on that row, drawn closed, landed on
     top of it and closed the row the user had just opened (the host's Schema "Draft Is Saved").
     Each of these does nothing to a row already in its state.

     A row the user opens or closes is where they have chosen to work: the first-required scan, if it is still
     waiting for the focus to be free, does not run after either. */
  const expandOption = useCallback(
    (optionName: string) => {
      hasAutoFocusedRef.current = true;
      // opened again, it is the person's to work in (`rowHold`)
      rowOpened(optionName);
      // and the field they are working in (`editingOption`)
      setEditingOption(optionName);
      setExpandedOptions((prev) =>
        prev.includes(optionName) ? prev
          // single (default): opening a row collapses any other open one.
        : expandMode === 'single' ? [optionName]
        : [...prev, optionName]
      );
    },
    [expandMode, rowOpened]
  );
  /* Which field holds each absorbed one (`absorb_fields`): a code field's language has no row of its own. */
  const absorbingHosts = useMemo(() => getAbsorbingHosts(options), [options]);
  /* The field a host asked to open (`focusFieldRequest`): the box that holds it is opened for it, however the form
     folds that box. */
  const [requestedField, setRequestedField] = useState<string>();
  const collapseOption = useCallback(
    (optionName: string) => {
      if (alwaysExpandedRef.current.includes(optionName)) {
        return;
      }
      hasAutoFocusedRef.current = true;
      // closing the row is leaving it: it goes to the box its value takes it to at once (`rowHold`)
      rowClosed(optionName);
      setExpandedOptions((prev) =>
        prev.includes(optionName) ? prev.filter((name) => name !== optionName) : prev
      );
    },
    [rowClosed]
  );

  // --- Caller-named starting rows (opt-in) ----------------------------------
  // `initialExpandedOptions` lets a consumer name the rows that must already
  // be open when the form first paints — the case where the expanded row is
  // part of an address rather than a click (see the prop's docs).
  //
  // One-shot for the same reason autofocus is: it fires on the first render
  // that actually has rows (so an async-loaded schema is covered) and then
  // never again, so a row the user collapses afterwards stays collapsed and a
  // later schema reload does not reopen it.
  const hasAppliedInitialExpansionRef = useRef(false);
  useEffect(() => {
    if (!initialExpandedOptions?.length || !compact || hasAppliedInitialExpansionRef.current) {
      return;
    }
    const names = Object.keys(availableOptions);
    if (!names.length) {
      return;
    }
    const toExpand = initialExpandedOptions.filter((name) => names.includes(name));
    if (!toExpand.length) {
      // Not "there is no such row" — "not YET". A server-driven schema arrives
      // in pieces, and the row the caller named can be in a later one (a test's
      // `cases` field materialises once its step-kind catalogue lands). Latching
      // here would spend the one shot on a form that did not yet contain the
      // field, and the address would never be applied at all.
      return;
    }
    hasAppliedInitialExpansionRef.current = true;
    setExpandedOptions((prev) => [...prev, ...toExpand.filter((name) => !prev.includes(name))]);
  }, [initialExpandedOptions, compact, availableOptions]);

  const openedRequiredNames = useRef(new Set<string>());
  useLayoutEffect(() => {
    if (!expandRequiredFields || !compact || readOnly || !schemaInForce) return;
    const arrived = Object.keys(availableOptions).filter((name) => {
      const field = options?.[name];
      return (
        field?.required &&
        !field.disabled &&
        !field.readonly &&
        !dependencyLockedNames.includes(name) &&
        !openedRequiredNames.current.has(name)
      );
    });
    if (!arrived.length) return;
    const rows = new Set<string>();
    for (const name of arrived) {
      openedRequiredNames.current.add(name);
      const host = absorbingHosts[name];
      // An absorbed field has no row to open. One that already holds its default has nothing to fill
      // in, and the row that holds it says it; when it needs an editor, open the row that holds it.
      const field = (availableOptions as TQorusForm)[name];
      if (host && holdsScalarDefault(options[name], field)) continue;
      rows.add(host ?? name);
    }
    setExpandedOptions((current) => {
      const additions = Array.from(rows).filter((name) => !current.includes(name));
      return additions.length ? [...current, ...additions] : current;
    });
  }, [expandRequiredFields, compact, readOnly, schemaInForce, availableOptions, options, dependencyLockedNames, absorbingHosts, setExpandedOptions]);

  // --- Rows that stay open (opt-in) ----------------------------------------
  // Opened before the form paints, as soon as the schema holds them (it can arrive in pieces), and kept open by
  // `setExpandedOptions` and `collapseOption`.
  useLayoutEffect(() => {
    if (!alwaysExpandedOptions.length) {
      return;
    }
    /* A row the value does not hold yet is opened too: an always-open field that is optional and empty (a disabled
       field with a message saying why) is information, and folded away its reason is never read. */
    const names = [...Object.keys(availableOptions), ...Object.keys(filteredOptions)];
    const toOpen = alwaysExpandedOptions.filter((name) => names.includes(name));

    if (toOpen.length) {
      setExpandedOptionsState((prev) => {
        const missing = toOpen.filter((name) => !prev.includes(name));

        return missing.length ? [...prev, ...missing] : prev;
      });
    }
  }, [alwaysExpandedOptions, availableOptions, filteredOptions]);

  // --- Host-requested rows (opt-in) ----------------------------------------
  // Each new key opens the rows it names; a key already answered is not answered again. Waits, as the starting
  // rows do, for a schema that does not yet hold a named row.
  const answeredExpandRequestRef = useRef<string | number | undefined>(undefined);
  useEffect(() => {
    if (!expandOptionsRequest || !compact) {
      return;
    }
    const { options: requested, key } = expandOptionsRequest;
    if (answeredExpandRequestRef.current === key) {
      return;
    }
    const names = Object.keys(availableOptions);
    const toExpand = requested.filter((name) => names.includes(name));
    if (!toExpand.length) {
      return;
    }
    answeredExpandRequestRef.current = key;
    setExpandedOptions((prev) => [...prev, ...toExpand.filter((name) => !prev.includes(name))]);
  }, [expandOptionsRequest, compact, availableOptions]);

  // --- First-attention-field autofocus (opt-in) -----------------------------
  /** The first row (of `names`, in order: every row by default) that needs an answer and can take one, if any: what
   *  the first-required scan opens. */
  const firstAttentionRow = (names: string[] = Object.keys(availableOptions)): string | undefined =>
    getFirstAttentionOptionName(names, (fieldName) => {
      const schema = options?.[fieldName];
      if (!schema) {
        return undefined;
      }
      return {
        focusable:
          !readOnly &&
          !schema.disabled &&
          !(schema as { readonly?: boolean }).readonly &&
          !dependencyLockedNames.includes(fieldName),
        // Single source of truth: the same bucket the read-first status boxes
        // show, so a filled-but-invalid required row is a target too.
        needsAttention: getOptionBucket(fieldName) === 'attention',
      };
    });

  const openFirstAttentionRow = (target: string | undefined) => {
    if (target) {
      setExpandedOptions((prev) =>
        prev.includes(target) ? prev
        : expandMode === 'multi' ? [...prev, target]
          // `expandMode: 'single'` is a rule about what a CLICK does: opening a
          // row closes the one the reader last opened. It is not a licence to
          // close a row the HOST named through `initialExpandedOptions`. That
          // is an address — a statement about what the page is FOR, made before
          // the reader did anything — and this scan is a convenience layered on
          // top of it. Keep the named rows; replace only what a click could.
        : [...prev.filter((name) => initialExpandedOptions?.includes(name)), target]
      );
    }
  };

  // With `autoFocusFirstRequired`, drop the user straight into the first field
  // they must fix. We reuse the engine's own ordering (`availableOptions`), the
  // very same `getOptionBucket` the status boxes use to decide "needs attention"
  // (so we cover empty-required, unsatisfied one-of, AND filled-but-invalid rows
  // without ever drifting from what the user sees), and dependency gating
  // (`dependencyLockedNames`), then expand the target row through
  // `expandedOptions` — the row's editor-focus effect does the rest. No DOM
  // scraping, no synthetic clicks, no polling.
  //
  // It opens one row for the life of this instance, keyed on a field's arrival: the first field that needs an
  // answer when it first appears in the form. A schema that arrives after the mount, or in pieces, is covered: the
  // fields of a later piece are looked at when they arrive, as long as the scan has opened nothing yet. A field
  // already in the form that comes to need an answer (a value edited, a server-driven update) is not a reason to
  // open it, nor to re-grab focus; only a genuine remount (a fresh instance) arms the scan again.
  //
  // It waits only for the user's first move. A form opened from a button mounts while that button holds the
  // focus, and the scan waits for it to be free - but the user does not wait: they open a row (which spends
  // the scan, `expandOption`) or come into the form from the keyboard (which runs it, below). Waiting
  // past that, the scan ran the first time the focus rested on nothing, which is the Done that closes the
  // user's row, and opened the next row that needed an answer by itself in the middle of their work.
  useEffect(() => {
    // Two decisions, one scan. Both open the row that needs attention;
    // `autoFocusFirstRequired` additionally promises the caret lands in it, and
    // so refuses to run at all while the reader holds the caret somewhere else
    // (the guard below). An opened row takes the caret either way — that is
    // CompactRow's tap-to-edit rule, and it declines just as firmly to take one
    // that is already somewhere outside the row.
    const wantsFocus = !!autoFocusFirstRequired;
    // the schema the form holds is the one in force: not one a skeleton stands for, nor one the host has replaced
    if ((!wantsFocus && !expandFirstRequired) || !compact || !options || !schemaInForce) {
      return;
    }
    if (hasAutoFocusedRef.current) {
      return;
    }

    const orderedNames = Object.keys(availableOptions);
    // the fields that have appeared since the scan last looked: only they can be what it opens
    const arrived = orderedNames.filter((name) => !scannedFieldsRef.current.has(name));
    if (!arrived.length) {
      return;
    }
    /* Read on the form the schema makes: a required field the schema brings is added to the form's value by the
       sync-down, an effect, so the render after the schema arrives. Read before that, the form had no row for it:
       the scan found nothing to open and was spent, and the field's row stayed closed (the host's pipeline
       processor, whose required field mappings arrive with its schema). */
    const formTheSchemaMakes = fixOptions(fixedValue, options, undefined, isRendererOnly);
    if (Object.keys(formTheSchemaMakes || {}).some((name) => !(name in fixedValue))) {
      return;
    }

    // Never grab focus from a control the user is already in — including a field
    // *inside* this form. If a slow/async schema lets the user start typing
    // before this first-required scan runs, we must not steal their caret. On a
    // clean mount focus rests on the body, so the intended "drop into the first
    // field" still fires. Bailing here leaves `hasAutoFocusedRef` false, so it
    // retries once focus is free.
    //
    // Only the FOCUSING variant waits: opening a row moves no caret, so there is
    // nothing to steal and nothing to wait for. Making the expand-only variant
    // wait here would make it a no-op in its main use — a sub-form mounted by a
    // click, where the button that mounted it still holds focus and never gives
    // it up.
    const active = document.activeElement as HTMLElement | null;
    if (wantsFocus && active && active !== document.body) {
      return;
    }

    // Looked at: a field here now is not looked at again, whatever it comes to hold.
    orderedNames.forEach((name) => scannedFieldsRef.current.add(name));
    const target = firstAttentionRow(arrived);
    if (!target) {
      // nothing that arrived needs an answer: the scan waits for the fields still to come
      return;
    }
    hasAutoFocusedRef.current = true;
    openFirstAttentionRow(target);
  }, [
    autoFocusFirstRequired,
    expandFirstRequired,
    compact,
    options,
    schemaInForce,
    availableOptions,
    isRendererOnly,
    readOnly,
    dependencyLockedNames,
    getOptionBucket,
    expandMode,
    initialExpandedOptions,
  ]);

  /* The two first moves a user makes in a form opened from a button, while the scan above waits for the
     focus to be free:
     - pointing into the form (a click on a row, a field, the toolbar) is choosing where to work, and spends
       the scan, as opening a row does (`expandOption`);
     - coming into it from the keyboard (Tab from the button) chooses nothing, and runs the scan now: the user
       is put in the first row that needs an answer, once. Coming straight into a control they can type in
       (a field already open, the search box) is theirs, and spends the scan without moving them.
     Only while the scan still waits; it never runs twice. */
  const keyboardEntry = useRef<(event: FocusEvent) => void>();
  keyboardEntry.current = (event: FocusEvent) => {
    if (hasAutoFocusedRef.current || !options || !Object.keys(availableOptions).length) {
      return;
    }
    const from = event.relatedTarget as Node | null;
    if (from && compactWrapNode?.contains(from)) {
      return;
    }
    hasAutoFocusedRef.current = true;
    const entered = event.target as HTMLElement;
    if (isTypingControl(entered)) {
      return;
    }
    const target = firstAttentionRow();
    if (!target) {
      return;
    }
    // A row takes the caret only from nothing - never from an element the reader is on (see CompactRow) - so
    // the element the Tab landed on lets it go: the scan is what the reader came in for.
    entered.blur();
    openFirstAttentionRow(target);
  };
  useEffect(() => {
    if (!autoFocusFirstRequired || !compact || !compactWrapNode) {
      return undefined;
    }
    const onPointerDown = () => {
      hasAutoFocusedRef.current = true;
    };
    const onFocusIn = (event: FocusEvent) => keyboardEntry.current?.(event);
    // capture: the pointer is the user's choice before anything in the form answers it
    compactWrapNode.addEventListener('pointerdown', onPointerDown, true);
    compactWrapNode.addEventListener('focusin', onFocusIn);
    return () => {
      compactWrapNode.removeEventListener('pointerdown', onPointerDown, true);
      compactWrapNode.removeEventListener('focusin', onFocusIn);
    };
  }, [autoFocusFirstRequired, compact, compactWrapNode]);

  // A submit that could not go is answered with where to type: each new
  // `focusAttentionRequest` opens the first field that needs attention and puts the
  // caret in it. The host's submit button holds the caret at that moment, and an open
  // row never takes a caret held outside it (CompactRow), so the button lets go of it
  // here first; the person asked to submit, and this is the answer to that. It picks
  // the field the arrival scan above would (`firstAttentionRow`), and spends that scan:
  // the person has been taken to a field now.
  const lastFocusRequest = useRef(focusAttentionRequest);
  useEffect(() => {
    if (focusAttentionRequest === lastFocusRequest.current) {
      return;
    }
    lastFocusRequest.current = focusAttentionRequest;
    if (!focusAttentionRequest || !compact || !options) {
      return;
    }
    const target = firstAttentionRow();
    if (!target) {
      return;
    }
    hasAutoFocusedRef.current = true;
    const wrap = compactWrapNodeRef.current;
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && !wrap?.contains(active)) {
      active.blur();
    }
    if (!expandedOptions.includes(target)) {
      // The row's own open effect reveals it and takes the caret.
      openFirstAttentionRow(target);
      return;
    }
    // Already open (the field the form opened on arrival): its open effect has run,
    // so the caret goes to its control here.
    const row = wrap?.querySelector<HTMLElement>(`[data-field="${target}"]`);
    if (row) {
      revealRow(row, 'auto');
      findRowFocusTarget(row.querySelector<HTMLElement>('.options-readfirst-row-editor'), {
        textEntryOnly: row.classList.contains('options-readfirst-card'),
      })?.focus({ preventScroll: true });
    }
  }, [focusAttentionRequest]);

  // A host's way to one field (`focusFieldRequest`): each new request brings the field out of wherever the form
  // folds it and opens it, as a click on it would. A field another field absorbs opens in the row that holds it (a
  // code field's language is chosen in the code field's row); the box holding the row opens for it
  // (`requestedField`). The host's button holds the caret, so it lets go of it here, as for
  // `focusAttentionRequest`, and the row's own open effect takes it.
  const lastFieldRequest = useRef(focusFieldRequest?.seq);
  useEffect(() => {
    if (!focusFieldRequest || focusFieldRequest.seq === lastFieldRequest.current) {
      return;
    }
    lastFieldRequest.current = focusFieldRequest.seq;
    const { name } = focusFieldRequest;
    if (!compact || !options?.[name]) {
      return;
    }
    hasAutoFocusedRef.current = true;
    const wrap = compactWrapNodeRef.current;
    const active = document.activeElement as HTMLElement | null;
    if (active && active !== document.body && !wrap?.contains(active)) {
      active.blur();
    }
    const rowName = absorbingHosts[name] ?? name;
    setRequestedField(rowName);
    if (!expandedOptions.includes(rowName)) {
      expandOption(rowName);
      return;
    }
    // Already open: its open effect has run, so the caret goes to its control here. A card asked for by name takes
    // it even with no text box: on its checked choice, or its picker (`findAskedFieldFocusTarget`).
    const row = wrap?.querySelector<HTMLElement>(`[data-field="${rowName}"]`);
    if (row) {
      revealRow(row, 'auto');
      const editor = row.querySelector<HTMLElement>('.options-readfirst-row-editor');
      (row.classList.contains('options-readfirst-card') ?
        findAskedFieldFocusTarget(editor)
      : findRowFocusTarget(editor)
      )?.focus({ preventScroll: true });
    }
  }, [focusFieldRequest?.seq]);
  // The request is spent once its row closes: its box folds as the form folds it again.
  useEffect(() => {
    if (requestedField && !expandedOptions.includes(requestedField)) {
      setRequestedField(undefined);
    }
  }, [expandedOptions]);

  // Read-first completion summary (how many shown options have a value set),
  // surfaced as a progress meter at the top of the compact form.
  const readFirstCompletion = useMemo(
    () =>
      getReadFirstCompletion(
        omit(availableOptions, [
          // a hidden field (its `depends_on` does not hold) is not in the form, nor in its meter
          ...dependencyLockedNames,
        ]) as Record<string, IQorusFormField | undefined>,
        (name) => getOptionBucket(name) === 'attention'
      ),
    [JSON.stringify(availableOptions), getOptionBucket, dependencyLockedNames]
  );

  /* The hidden fields (their `depends_on` does not hold) that hold a value: kept, not dropped silently, so the form
     says so in a note - and whether the value is valid, as no field shows it. A field whose value is its own default
     is left out: the form filled it, nobody set it, and "its value is kept" would claim a choice that was never made. */
  const hiddenFieldsWithValues = useMemo(
    (): IHiddenFieldWithValue[] =>
      dependencyLockedNames
        .filter((name) => !isOptionValueEmpty((availableOptions as TQorusForm)?.[name]?.value))
        .filter((name) => {
          const field = (availableOptions as TQorusForm)?.[name] as IQorusFormField | undefined;
          const fallback = getDefaultValue(options?.[name]);
          return (
            fallback === undefined ||
            !!(field as { is_expression?: boolean } | undefined)?.is_expression ||
            !isEqual(field?.value, fallback)
          );
        })
        .map((name) => {
          const field = (availableOptions as TQorusForm)[name] as IQorusFormField;
          const schema = options?.[name];
          const type = getOptionFieldStorageType(
            name,
            field.type,
            options,
            operators,
            field.op,
            isRendererOnly,
            optionHoldsExpression(field)
          );
          const validation = validateFieldWithResult(getType(type), field.value, {
            has_to_have_value: true,
            optionSchema: options,
            options: availableOptions,
            ...schema,
            isFunction: (field as { is_expression?: boolean }).is_expression,
            hasOwnEditor: isRendererOnly(schema?.ui_type as TQorusType),
          } as any);
          return {
            name,
            label: (schema?.display_name as string) || name,
            conditions: describeDependencies(
              (schema?.depends_on || []) as (string | string[])[],
              options || {}
            ),
            invalidReason: validation.isValid ? undefined : validation.reason,
          };
        }),
    [
      dependencyLockedNames,
      JSON.stringify(availableOptions),
      JSON.stringify(options),
      JSON.stringify(operators),
      isRendererOnly,
    ]
  );

  const optionalFields = useMemo(
    () =>
      Object.keys(filteredOptions).map((option) => ({
        value: option,
        desc: options?.[option]?.desc,
        short_desc: options?.[option]?.short_desc,
        disabled: options?.[option]?.disabled,
        display_name: options?.[option]?.display_name,
        intent: (options?.[option] as any)?.intent,
        messages: (options?.[option] as any)?.messages,
      })),
    [JSON.stringify(filteredOptions), JSON.stringify(options)]
  );

  // Compact "Fields" menu — Select all: add every not-yet-selected, enabled
  // optional field (mirrors the host's handleAddAll).
  const handleAddAllOptional = useCallback(() => {
    forEach(filteredOptions, (schema, optionName) => {
      if (!schema?.disabled) {
        handleAddOptionalFieldChange('options', optionName);
      }
    });
  }, [JSON.stringify(filteredOptions), handleAddOptionalFieldChange]);

  // Default fields: drop user-added optionals, keep required/preselected/valued,
  // clear the required-only filter (mirrors the host's handleResetToDefault).
  const handleResetToDefaultFields = useCallback(() => {
    setLocalValue(({ fields }) => {
      const current = (fields || {}) as TQorusForm;
      const next: TQorusForm = {};
      forEach(current, (value, optionName) => {
        const schema = options?.[optionName];
        const isDefault = !!(
          schema?.required ||
          schema?.required_groups ||
          schema?.preselected ||
          originalValue.current?.[optionName]
        );
        if (isDefault) {
          next[optionName] = value as IQorusFormField;
        }
      });
      return {
        fields: fixOptions(next, options || {}, operators, isRendererOnly),
        meta: undefined,
      };
    });
    setRequiredOnly(false);
  }, [JSON.stringify(options), JSON.stringify(operators), isRendererOnly]);

  const getCustomMenuTemplateItems = useCallback<(optionName: string) => TCustomTemplateItems>(
    (optionName) => {
      /* One line each: a type's description, where it says more than its name, is its tooltip. Some types' descriptions
         only repeat their names, and drawn under the others they made a menu of entries of two heights. */
      return compactValue?.map((type) => ({
        label: type.display_name,
        tooltip: descriptionBeyondItsName(type.short_desc, type.display_name),
        onClick: (_e: any, removeTemplate: any) => {
          removeTemplate?.();
          handleValueChange(optionName, undefined, type.name);
        },
      }));
    },
    [compactValue, handleValueChange]
  );

  const getTypeForOption = useCallback((type: string) => type, []);

  const stackedEditors = !!(compact && calm && expandRequiredFields);
  const renderOption = useCallback(
    (
      optionName: string,
      { type, ...other }: IQorusFormField,
      // Inline (in-row) editing renders the editor a size down so it fits the
      // read row's height without shifting the rows around it; a calm form gives
      // every open field one size (`calmEditorSize`).
      editorSize?: 'small' | 'normal',
      // The info panel below the row keeps showing schema messages while editing —
      // rendering them in the editor too would balloon a one-line edit.
      suppressSchemaMessages?: boolean
    ) => {
      const operatorParts = fixOperatorValue(other.op);
      // The RENDERER type for this row — which editor mounts. Distinct from the
      // storage type on the value envelope: a `richtext` field stores a string
      // but must render the richtext editor, so `ui_type` wins here.
      //
      // The exception is an any-like `ui_type`. Those schemas say
      // `ui_type: 'any'` precisely so the user can pick a concrete type, and
      // that pick lives on the field's stored `type` — letting 'any' win would
      // pin the row to the untyped editor forever.
      //
      // The trailing fallbacks keep the row rendering when a server-driven
      // schema has not arrived yet (`type` undefined) instead of crashing.
      const optionSchema = options?.[optionName];
      const schemaUiType = optionSchema?.ui_type as TQorusType;
      const uiTypeIsAnyLike = isUntypedOptionType(schemaUiType);
      /* An EXPRESSION's stored type is skipped in this chain.

         The value is `{ is_expression: true, value: {...} }`, so the type saved
         beside it describes that envelope — `hash` — not what the field holds.
         With no `ui_type` to win first, that `hash` beat the schema's `auto`
         and was handed to the expression editor as the return type to check
         against: `1 + 2` on a field declared `auto` came back "This does not
         fit. The expression returns int, and this field holds hash". A literal
         `1` was fine, because a literal is stored as a plain value whose type
         matches.

         Dropping the stored type here lets the schema decide, which is the
         only party that knows what the field accepts. This is the row
         renderer's OWN resolution and does not go through
         `getOptionFieldStorageType`, so guarding that one alone left this
         untouched. */
      const storedRowType = optionHoldsExpression(other) ? undefined : type;

      /* A RELOADED expression is handed to the editor in the shape the editor
         was written against.

         An expression is written as `{ type, is_expression: true, value: ast }`
         and saved as `{ type, value: { is_expression: true, value: ast } }` —
         the flag moves ONTO the value. The editor was only ever given
         `other.is_expression`, which is absent in the saved shape, so a
         reloaded expression was not recognised as one: an `auto` field then
         resolved its type from the value it could see, decided the envelope was
         a `hash`, and rendered `1 + 2` as a raw tree of `is_expression` /
         `exp` / `args` for the author to edit by hand.

         Both halves have to move together. Flipping the flag alone would put
         the editor into expression mode and then hand it the ENVELOPE where it
         expects the expression, so the value is unwrapped here too — after
         which a saved expression is indistinguishable from one just typed,
         which is what every component downstream already assumes.

         Reported as "after Run assertion the value shows as raw data", but the
         run is incidental: the field beside it, which no run touched, was
         equally raw. The trigger is a RELOAD, which is the only thing that puts
         an expression into its saved shape. */
      const nestedExpression = !!(other as { value?: { is_expression?: unknown } })?.value
        ?.is_expression;
      const expressionAwareValue =
        nestedExpression ?
          (other as unknown as { value: { value: unknown } }).value.value
        : other.value;
      const resolvedType =
        (isFixedCompactAllowedValueOption(optionSchema) ?
          getOptionSchemaStorageType(optionSchema, isRendererOnly)
        : schemaUiType && !uiTypeIsAnyLike ? schemaUiType
        : undefined) ||
        storedRowType ||
        schemaUiType ||
        (optionSchema?.type as TQorusType) ||
        'any';
      const effectiveForceDropdown =
        forceDropdown ??
        (templateFieldProps as { forceDropdown?: boolean } | undefined)?.forceDropdown;

      /* A calm form's number or date asks for a short control (CALM_SHORT_EDITOR_TYPES, `ShortControlContext`);
         everything else takes the value column's width. */
      const shortEditor = calm && !isMobile && CALM_SHORT_EDITOR_TYPES.has(resolvedType);
      const templateField = (
        <TemplateField
          valueLabelSchema={formatValue ? optionSchema : undefined}
          fluid
          {...(options?.[optionName] as any)}
          // resolve the field's `inherit_props` against
          // the CURRENT sibling values (with a fallback to
          // `inheritedFromParent` — the bag threaded in from an outer
          // FormEngine when this scope is an `arg_schema` sub-form),
          // threading each entry as a top-level prop. Each
          // `<prop-name>: <sibling-field-name>` mapping copies the
          // sibling's value onto the rendered field's renderer — e.g. a
          // `code-editor` with `inherit_props: { language: 'language' }`
          // picks up the live `language` value as a `language` prop without
          // a schema refetch. Spread AFTER `{...options?.[optionName]}` so
          // the runtime value wins over any schema-defined default of the
          // same key. Mirrored in qorus-ide's `systemOptions.tsx`; see the
          // CLAUDE.md rule there.
          {...resolveInheritProps(
            options?.[optionName]?.inherit_props,
            availableOptions,
            inheritedFromParent
          )}
          // scope forwarding: merge accumulated
          // inheritance (`inheritedFromParent`) with THIS field's freshly
          // resolved inherit_props, and pass down as a single bag so any
          // nested `arg_schema` sub-form (mounted by AutoFormField for
          // `hash` / `free-hash` / list-of-hash fields) sees every value
          // the ancestor chain forwarded. This is the plumbing that lets a
          // service-method row's `body` sub-field pick up the parent
          // service form's `language` — the parent field declares
          // `inherit_props: { language: 'language' }`, the list renderer
          // forwards it into each row, and the row's body resolves against
          // the accumulated bag.
          //
          // Read from the memoised map rather than built here: this is a
          // PROP, and one built inline is a new object on every render of
          // the form, which re-renders every field that receives it. The
          // `??` chain answers for a field the schema does not describe —
          // `inheritedScopeFor` returns the SAME references, so an
          // undescribed field is as stable as a described one.
          inheritedFromParent={
            inheritedScopes.get(optionName) ?? inheritedFromParent ?? NO_INHERITED_SCOPE
          }
          // Propagate compact so an arg_schema field renders a COMPACT sub-form
          // (consistent with the parent) rather than the classic FormEngine.
          compact={compact}
          // SEAM: forwarded through TemplateField's rest-spread to AutoFormField,
          // which renders consumer-injected editors by field type/ui_type.
          componentOverrides={componentOverrides}
          templateAwareUiTypes={templateAwareUiTypes}
          // `disallow_template` overrules `supports_templates`: the server sets both on a field that picks one
          // object (a connection), and offering templates - and the Value · Expression · Visual tabs that come
          // with them - on a pick-one field asked how to write a value that is only ever chosen
          allowTemplates={
            !!(
              allowTemplates &&
              options?.[optionName]?.supports_templates &&
              !(options?.[optionName] as { disallow_template?: boolean } | undefined)?.disallow_template
            )
          }
          allowFunctions={!!options?.[optionName]?.supports_expressions}
          // reqraft: form-level expression fields get the Visual/Text shell
          // (DPQL text mode); opt out per-form via `templateFieldProps`.
          allowTextExpressions
          // a form's options enter their value on tabs: Value · Expression · Visual, or Value · Template
          // where only templates are taken; opt out per-form via `templateFieldProps`
          valueTabs
          // A fixed allowed-value field still needs its selector even when
          // arbitrary custom values are forbidden. TemplateField uses this
          // flag to decide whether to mount AutoFormField at all; treating
          // `supports_custom_values: false` as "no input" left dependent
          // delivery fields (Discord server/channel, for example) as empty
          // control groups. The allowed-values renderer itself enforces the
          // fixed catalogue and never exposes free-form entry.
          allowCustomValues={
            isFixedCompactAllowedValueOption(optionSchema) ||
            (options?.[optionName]?.supports_custom_values !== false && resolvedType !== 'any')
          }
          // A field may declare a template list OF ITS OWN, and when it does
          // that list is the one to offer. The engine-wide `stringTemplates`
          // are the form's shared vocabulary - config items, system properties
          // - and every field draws on the same set. A per-field list answers a
          // question only that field asks: a test assertion's `$.` references
          // are the values ITS case captured, and no other field in the form
          // should be offering them.
          //
          // Passing the engine's list unconditionally overwrote the schema's,
          // so a field that declared templates had none by the time it
          // rendered. On a typed field that only cost the picker; on an
          // ANY-LIKE one it changed the question, because `TemplateField`
          // opens on the template selector only when there is something to
          // pick and otherwise falls back to the type picker. An untyped field
          // therefore asked the author to choose `string`/`int`/`hash` before
          // it would let them name a value they had already captured.
          templates={
            (optionSchema as TFieldWithOwnTemplates | undefined)?.templates ?? templates.value
          }
          {...getTypeAndCanBeNull(
            // The RENDERER type picks the editor — the storage type lives on
            // the value envelope. Passing storage here rendered a `richtext`
            // field as a plain string input.
            resolvedType,
            options?.[optionName]?.allowed_values,
            other.op
          )}
          ui_type={resolvedType}
          name={optionName}
          uniqueName={`${uniqueName ? `${uniqueName}.` : `${name ? `${name}.` : ''}`}${optionName}`}
          onChange={
            // Identity-stable on purpose: the typed fields debounce on
            // `[localValue, onChange]` — an inline lambda resets the pending emit
            // every render and the typed value can starve.
            handleValueChange
          }
          key={optionName}
          arg_schema={options?.[optionName]?.arg_schema}
          value={expressionAwareValue}
          isFunction={optionHoldsExpression(other)}
          isDefaultFunction={options?.[optionName]?.default_view === 'expression'}
          sensitive={options?.[optionName]?.sensitive}
          default_value={getDefaultValue(options?.[optionName])}
          isDefaultTemplate={options?.[optionName]?.default_view === 'template'}
          allowed_values={options?.[optionName]?.allowed_values}
          allowed_values_creatable={options?.[optionName]?.allowed_values_creatable}
          allowed_values_groups={
            (options?.[optionName] as IOptionsSchemaArg | undefined)?.allowed_values_groups
          }
          templateLabel={(options?.[optionName] as IOptionsSchemaArg | undefined)?.template_label}
          typed_value_label={
            (options?.[optionName] as IOptionsSchemaArg | undefined)?.typed_value_label
          }
          templateTooltip={
            (options?.[optionName] as IOptionsSchemaArg | undefined)?.template_tooltip
          }
          disabled={
            options?.[optionName]?.disabled ||
            // a system-owned field states that as `readonly`; only the older
            // compat projection also sent `disabled`, so honouring only
            // `disabled` rendered an editable control for a value the user
            // cannot change (see CompactRow's `fieldReadonly`)
            (options?.[optionName] as { readonly?: boolean } | undefined)?.readonly ||
            readOnly ||
            !hasAllDependenciesFullfilled(
              options?.[optionName]?.depends_on,
              availableOptions,
              options || {}
            )
          }
          readOnly={readOnly}
          size={editorSize || rest.size}
          menuItems={
            offersTypeChoices(options?.[optionName], anyLikeUiTypes) ?
              getCustomMenuTemplateItems(optionName)
            : undefined
          }
          {...templateFieldProps}
          forceDropdown={effectiveForceDropdown}
        />
      );

      return (
        <>
          {(() => {
            const schemaMsgs = (
              suppressSchemaMessages ?
                []
              : getShownSchemaMessages(
                  (options?.[optionName] as any)?.messages,
                  availableOptions,
                  options,
                  stackedEditors && !!optionSchema?.short_desc
                )) as {
              intent?: string;
              title?: string;
              content?: string;
              details?: string;
              detailsName?: string;
              offers?: IFieldMessageOffer[];
            }[];
            if (!schemaMsgs.length) return null;
            const items = schemaMsgs.map(({ intent, title, content, details, detailsName, offers }, index) => {
              const extras = (
                <>
                  {details ? <FieldMessageDetails details={details} name={detailsName} /> : null}
                  {offers?.length && !readOnly ?
                    <FieldMessageOffers
                      offers={offers}
                      current={other.value}
                      onOffer={(value) => handleValueChange(optionName, value)}
                    />
                  : null}
                </>
              );
              // in the form's look, as its row draws it (`FieldMessage`); the classic message's words are as given
              return (
                <FieldMessage
                  key={title || index}
                  intent={intent}
                  title={title}
                  content={content}
                  markdown={calm}
                  classic={{
                    // Compact: flat (no border) to match the read-row info panels;
                    // classic forms keep the bordered, bottom-margined message.
                    flat: compact || undefined,
                    margin: compact ? undefined : 'bottom',
                  }}
                >
                  {extras}
                </FieldMessage>
              );
            });
            // Compact (and calm): stack them in a 4px-gap panel so a field's messages look
            // identical whether the row is collapsed (read panel) or expanded.
            return compact || calm ?
                <div
                  className='options-readfirst-info-panel'
                  style={{ display: 'flex', flexFlow: 'column', gap: 4, marginBottom: 8 }}
                >
                  {items}
                </div>
              : <>{items}</>;
          })()}
          {operators && size(operators) ?
            <>
              <ReqoreControlGroup fill wrap className='operators'>
                {operatorParts.map((operator, index) => (
                  <React.Fragment key={index}>
                    <SelectFormField
                      items={map(operators, (op) => ({
                        ...op,
                        value: op.name,
                      }))}
                      disabled={readOnly}
                      value={operator && `${(operators as any)?.[operator as string]?.name}`}
                      onChange={(val) => {
                        if (val !== undefined) {
                          handleOperatorChange(
                            optionName,
                            fixedValue,
                            findKey(operators, (op) => op.name === val) as string,
                            index
                          );
                        }
                      }}
                    />
                    {(
                      index === operatorParts.length - 1 &&
                      operator &&
                      (operators as any)[operator as string]?.supports_nesting
                    ) ?
                      <ReqoreButton
                        tapArea
                        icon='AddLine'
                        disabled={readOnly}
                        fixed
                        effect={PositiveColorEffect}
                        onClick={() => handleAddOperator(optionName, fixedValue, index + 1)}
                      />
                    : null}
                    {size(operatorParts) > 1 ?
                      <ReqoreButton
                        tapArea
                        disabled={readOnly}
                        icon='DeleteBinLine'
                        effect={NegativeColorEffect}
                        fixed
                        onClick={() => handleRemoveOperator(optionName, fixedValue, index)}
                      />
                    : null}
                  </React.Fragment>
                ))}
              </ReqoreControlGroup>
              <ReqoreVerticalSpacer height={5} />
            </>
          : null}
          {shortEditor ?
            <ShortControlContext.Provider value>{templateField}</ShortControlContext.Provider>
          : templateField}
          <OptionFieldMessages
            schema={options || {}}
            allOptions={availableOptions}
            name={optionName}
            option={{ type: resolvedType, ...other }}
            getType={getTypeForOption}
            isRendererOnly={isRendererOnly}
            // Open is not left: a field the form opened for typing (the first empty
            // one, on a new form) says what it needs without already being wrong.
            requirementPending={!(revealRequired || visitedOptions.includes(optionName))}
          />
          {operators && size(operators) && size(other.op) ?
            <>
              <ReqoreVerticalSpacer height={5} />
              {/* in names: the option, its operators and the value as the row reads it */}
              <ReqoreMessage size='small' className='options-operator-summary'>
                {operatorSummary({
                  label: optionSchema?.display_name || optionName,
                  operatorKeys: operatorParts,
                  operators: operators as Record<string, { name?: string; display_name?: string }>,
                  value: other.value,
                  shown: hostValuePreview(optionName, { type: resolvedType, ...other } as IQorusFormField, optionSchema, formatValue) ?? formatOptionValue(
                    { type: resolvedType, ...other } as IQorusFormField,
                    optionSchema
                  ),
                })}
              </ReqoreMessage>
            </>
          : null}
        </>
      );
    },
    [
      formatValue,
      stackedEditors,
      options,
      operators,
      readOnly,
      allowTemplates,
      templates,
      name,
      uniqueName,
      componentOverrides,
      templateFieldProps,
      forceDropdown,
      availableOptions,
      fixedValue,
      // Depend on the specific `rest` values used, not the whole `rest` object
      // (which is a fresh `{...rest}` every render and would defeat the memo).
      optionsSchema,
      rest?.size,
      handleValueChange,
      handleOperatorChange,
      handleAddOperator,
      handleRemoveOperator,
      getCustomMenuTemplateItems,
      getTypeForOption,
      inheritedScopes,
      inheritedFromParent,
      revealRequired,
      visitedOptions,
      calm,
      compact,
      isMobile,
    ]
  );

  // Compact (read-first) rendering.
  // Theme-derived colors so the flat-row layout adapts to light/dark/custom themes.
  const cText = getThemeTextColour(theme, '#f1f0ee');
  // Text emphasis tiers via reqore's readable-color helper (key = full readable
  // text, muted = its dimmed variant, faint = the dimmed variant softened
  // further) instead of hand-rolled hex-alpha suffixes on the raw text color.
  const cKey = getReadableColor(theme);
  const cMuted = getReadableColor(theme, undefined, undefined, true);
  const cFaint = `${cMuted}99`;
  const cDivider = `${cText}14`;
  const cHover = `${cText}0d`;
  // Calm: the intents as words that read on the section surface, not the
  // theme's fills (see `getCalmIntentText`). Dots and edges take them too.
  const cDanger = calm ? getCalmIntentText(theme, 'danger') : theme?.intents?.danger || '#e35a5a';
  const cWarning =
    calm ? getCalmIntentText(theme, 'warning') : theme?.intents?.warning || '#ffdf34';
  const cInfo = theme?.intents?.info || '#3b8eea';
  const cSuccess = theme?.intents?.success || '#36b37e';
  // the rows' own words and marks, in colors that read on every surface a row is drawn on
  const rowInks = useMemo(() => getReadFirstInks(theme), [theme]);
  // an option panel's short description, faint: as faint as it still reads in the theme
  const optionDescOpacity = useMemo(() => getReadableTextOpacity(theme, 0.3), [theme]);
  /* an invalid option's mark in its panel's title: the danger, in the shade of it that stands out as reqore draws a
     title icon, at 70% (danger:lighten:5 was 2.9:1) */
  const invalidOptionIconColor = useMemo(
    () =>
      getReadableShade(
        cDanger,
        getThemeSurfaces(theme),
        READABLE_ICON,
        PANEL_TITLE_ICON_ALPHA
      ) as TReqoreHexColor,
    [theme, cDanger]
  );
  const cBg = (theme as { main?: string } | undefined)?.main || '#181818';
  const cRowBg = changeDarkness(getMainBackgroundColor(theme), 0.01);
  const cGroupLine = `${cText}1f`;
  // The "N more fields" row's dashed edge. Well above the divider tint: this
  // one is an affordance the reader has to notice, not a hairline between rows.
  const cMoreBorder = `${cText}4d`;
  // Calm: the section surface and its hairline, from the theme's panel (the
  // same surface and edge Reqore gives the section panels themselves).
  const cPanel = getCalmPanelSurface(theme);
  const cHairline = getCalmPanelHairline(theme);
  /* An open field's card pins its heading while its long body is read (`compactStickyCardHeaders`), on the surface
     the status box headers pin on. A nested sub-form's card sits in the parent's card, whose heading pins instead. */
  const stickyCardHeaders = compact && compactStickyCardHeaders && !compactNested;
  const pinnedHeaderSurface = calm ? cPanel : getMainBackgroundColor(theme);

  // The closure surface the extracted CompactRow reads through context. Refs and
  // setters are stable; the state/memo/handler fields change identity as they do
  // today, so a row re-renders exactly when its inputs do.
  const compactRowContextValue = useMemo<ICompactRowContext>(
    () => ({
      templates: templates.value,
      readOnly,
      onReadOnlyActivate,
      commitMode,
      expandMode,
      options,
      operators,
      focusedEditing,
      editingOption,
      showFieldTypes,
      codePreviewRenderer,
      codeEditor: componentOverrides?.['code-editor'],
      readSummaries,
      cardEditorTypes,
      stickyCardHeaders,
      stickyHostOffset: compactStickyOffset,
      pinnedHeaderSurface,
      showAllDescriptions,
      expandedOptions,
      alwaysExpandedOptions,
      visitedOptions,
      revealRequired,
      highlightedOptions,
      flashedOptions,
      flashGeneration,
      infoPanelOverrides,
      setHighlightedOptions,
      setInfoPanelOverrides,
      setFocusedEditing,
      setEditingOption,
      readRowHeights,
      originalValue,
      availableOptions,
      requiredGroupsInfo,
      handleValueChange,
      handleAddOptionalFieldChange,
      expandOption,
      collapseOption,
      flashOption,
      hasOptionChanged,
      handleOptionLabelClick,
      removeSelectedOption,
      getTypeForOption,
      isRendererOnly,
      isOptionValid,
      confirmAction,
      optionActions,
      collapseOptionActions,
      calmEditorSize,
      renderOption,
      theme,
      cText,
      cMuted,
      cFaint,
      cKey,
      cDivider,
      cHover,
      cDanger,
      cWarning,
      cInfo,
      cBg,
      rowInks,
      requestedField,
    }),
    [
      templates.value,
      readOnly,
      commitMode,
      expandMode,
      options,
      operators,
      focusedEditing,
      editingOption,
      showFieldTypes,
      codePreviewRenderer,
      componentOverrides,
      readSummaries,
      cardEditorTypes,
      stickyCardHeaders,
      compactStickyOffset,
      pinnedHeaderSurface,
      showAllDescriptions,
      expandedOptions,
      alwaysExpandedOptions,
      visitedOptions,
      revealRequired,
      highlightedOptions,
      flashedOptions,
      flashGeneration,
      infoPanelOverrides,
      setHighlightedOptions,
      setInfoPanelOverrides,
      setFocusedEditing,
      setEditingOption,
      readRowHeights,
      originalValue,
      availableOptions,
      requiredGroupsInfo,
      handleValueChange,
      handleAddOptionalFieldChange,
      expandOption,
      collapseOption,
      flashOption,
      hasOptionChanged,
      handleOptionLabelClick,
      removeSelectedOption,
      getTypeForOption,
      isRendererOnly,
      isOptionValid,
      confirmAction,
      optionActions,
      collapseOptionActions,
      calmEditorSize,
      renderOption,
      theme,
      cText,
      cMuted,
      cFaint,
      cKey,
      cDivider,
      cHover,
      cDanger,
      cWarning,
      cInfo,
      cBg,
      rowInks,
      requestedField,
    ]
  );

  // A calm form drawn plainly: a nested sub-form, or one of a few fields (`compactPlainUpTo`) whose host has found
  // nothing wrong outside them (the readiness line is the one place that says so).
  const calmPlain =
    calm &&
    (compactNested ||
      (size(options) <= compactPlainUpTo && !(outsideAttention?.count && outsideAttention.count > 0)));
  // A plain form on its own (not a sub-form in another form's card): it draws no box, so its rows' words sit on its
  // edges and their bands reach into the host's margin (CALM_PLAIN_BLEED).
  const calmPlainEdge = calmPlain && !compactNested;
  // `compactToolbar` resolved to a full object, so neither the context type nor
  // the toolbar itself has to re-default anything. `null` means no toolbar.
  const compactToolbarParts = useMemo(() => {
    if (compactToolbar === false) return null;
    // A calm sub-form nested in a row (a list item, a hash field) draws only its
    // fields. Its readiness is said once, by the item it sits in, and each row
    // says what it lacks; a search over two to six fields helps nobody, and one
    // per item stacked a second search box under the form's own for every item.
    if (calmPlain) return null;
    const all = { completion: true, search: true, fields: true, help: true };
    return compactToolbar === true ? all : { ...all, ...compactToolbar };
  }, [JSON.stringify(compactToolbar), calmPlain]);

  const compactToolbarContextValue = useMemo<ICompactToolbarContext>(
    () => ({
      readOnly,
      invalidCount: size(validityData.invalidFields),
      attentionCount: readFirstAttentionCount + readFirstFaultsOutsideBox,
      attentionFaultCount: readFirstAttentionFaultCount + readFirstFaultsOutsideBox,
      attentionBoxFaults: readFirstAttentionFaultCount > 0,
      outsideAttentionCount,
      onRevealOutside: outsideAttention?.onReveal,
      readinessLabels,
      completion: readFirstCompletion,
      showInvalidOnly: showInvalidOptionsOnly,
      onToggleInvalidOnly: handleToggleInvalidOnly,
      parts: compactToolbarParts ?? {
        completion: false,
        search: false,
        fields: false,
        help: false,
      },
      /* From the SCHEMA, not from the value.
       *
       * `availableOptions` is keyed off the form's VALUE, so it grows as data
       * arrives — and the search row is rendered only when this is true
       * (`CompactToolbar`). A form whose value lands after its first render
       * therefore ADDED a 38px row to its header a beat later, and everything
       * below it moved. Measured on the host's test editor, on the nested
       * sub-form of a case: 33 elements jumped down 51px in one frame, on every
       * cold load.
       *
       * How many fields a form has is a property of its schema. The two agree
       * once the value has arrived — `fixOptions` materialises an entry per
       * declared field — so this only changes the answer during the load, which
       * is the whole point. */
      hasMultipleOptions: size(options) > 1,
      compactQuery,
      setCompactQuery,
      requiredOnly,
      setRequiredOnly,
      compactSort,
      setCompactSort,
      showFieldTypes,
      showAllDescriptions,
      onToggleFieldTypes: handleShowFieldTypesClick,
      onToggleAllDescriptions: handleToggleAllDescriptions,
      filteredCount: size(filteredOptions),
      optionalFields,
      canRevert: !!(originalValue.current && !isEqual(localValue.fields, originalValue.current)),
      onAddOptionalField: (value) => handleAddOptionalFieldChange('options', value),
      onAddAll: handleAddAllOptional,
      onResetDefaults: handleResetToDefaultFields,
      onRevertAll: handleRevertChangesClick,
    }),
    [
      readOnly,
      onReadOnlyActivate,
      validityData,
      readFirstAttentionCount,
      readFirstAttentionFaultCount,
      readFirstFaultsOutsideBox,
      readFirstCompletion,
      outsideAttentionCount,
      outsideAttention?.onReveal,
      readinessLabels?.complete,
      readinessLabels?.incomplete,
      showInvalidOptionsOnly,
      handleToggleInvalidOnly,
      availableOptions,
      compactQuery,
      setCompactQuery,
      requiredOnly,
      setRequiredOnly,
      compactSort,
      setCompactSort,
      showFieldTypes,
      showAllDescriptions,
      handleShowFieldTypesClick,
      handleToggleAllDescriptions,
      filteredOptions,
      optionalFields,
      originalValue,
      localValue,
      handleAddOptionalFieldChange,
      handleAddAllOptional,
      handleResetToDefaultFields,
      handleRevertChangesClick,
    ]
  );

  // The engine's own toolbar action, plus whatever the consumer added through
  // `compactPanelProps.actions` — appended, so an outside action can never
  // knock the form's toolbar out of the header. Only `compactToolbar={false}`
  // removes it, and then the header carries just the consumer's own actions.
  const compactHeaderActions = useMemo(
    () => [
      ...(compactToolbarParts ? [{ as: CompactToolbar, responsive: false }] : []),
      ...(compactPanelProps?.actions || []),
    ],
    [compactPanelProps?.actions, compactToolbarParts]
  );
  const renderCompact = () => {
    /* The rows of this render, each drawn at the stage into its own node; the boxes draw places for them
       (`renderRow`). A row that changes box is moved, not drawn anew (`rowPlaces`). */
    const stagedRows = new Map<string, React.ReactNode>();
    // Whether the box being drawn shows its rows: a collapsed one keeps only their places (`useOpenBoxes`)
    let drawingRows = true;
    // Calm: the host's own color (see `compactHostColour`), so the pinned
    // toolbar is invisible until something scrolls under it - and opaque, so
    // what scrolls under it does not read through. At 88% with a blur the rows
    // still showed through crisply around the readiness line and the search
    // wherever the blur did not apply (headless captures, a browser or a
    // compositor without backdrop-filter): the blur was never something to
    // count on, the host's color is.
    const headerBg =
      calm && compactHostColour ? `rgb(${compactHostColour.join(', ')})`
      : calm ? getMainBackgroundColor(theme)
      : `${changeDarkness(getMainBackgroundColor(theme), 0.02)}${percentToHexAlpha(88)}`;
    // Toolbar filters narrow the listed rows; the meter reflects the full set.
    const query = compactQuery.trim().toLowerCase();
    const matchesQuery = (optionName: string): boolean =>
      !query || (options?.[optionName]?.display_name || optionName).toLowerCase().includes(query);
    const matchesFilters = (optionName: string): boolean => {
      const schema = options?.[optionName];
      if (requiredOnly && !(schema?.required || schema?.required_groups)) {
        return false;
      }
      // A field that absorbs a sibling also answers for it: searching
      // "language" has to surface the row that now holds the language control,
      // or the field becomes unreachable through the filter.
      if (matchesQuery(optionName)) return true;
      const absorb = (schema as { absorb_fields?: string[] } | undefined)?.absorb_fields;
      return !!absorb?.some((absorbedName) => matchesQuery(absorbedName));
    };

    // Fields a sibling absorbs into its own container.
    //
    // A field declaring `absorb_fields: ['language']` renders that sibling's
    // control inside its own row instead of letting it have a row of its own.
    // The pair this exists for is a code editor and its language: they are one
    // decision — "what is this code, and in what language" — and reading them
    // as two unrelated rows one above the other is what the layout used to say.
    //
    // Absorbed fields stay in `grouped`, and therefore in the Set / Optional /
    // Needs-attention counts and in the completion meter. Only the ROW is
    // skipped. Dropping them from the buckets instead would leave the meter
    // ("13/18 set", computed from `availableOptions`) disagreeing with the box
    // badge beside it, which counts row entries.
    // A read-only form absorbs nothing. A host row shows an absorbed
    // sibling only inside its EDITOR, and a read view never opens one — so
    // the language a code field had absorbed would be nowhere on the page.
    // Every set field gets a row of its own instead.
    const absorbedBy: Record<string, string> = readOnly ? {} : absorbingHosts;

    // Group the options by their raw `group` key, remembering the order groups
    // first appear in the schema. Each row carries a `hidden` flag.
    const groupOrder: string[] = [];
    const grouped: Record<string, Array<{ name: string; hidden: boolean }>> = {};
    const pushRow = (optionName: string, hidden: boolean) => {
      const group = getOptionGroup(options?.[optionName]);
      if (!grouped[group]) {
        grouped[group] = [];
        groupOrder.push(group);
      }
      grouped[group].push({ name: optionName, hidden });
    };
    // Listed (added / preselected / required) options that pass the filters.
    forEach(shownOptions, (_option, optionName) => {
      if (matchesFilters(optionName)) {
        pushRow(optionName, false);
      }
    });
    // Surface EVERY not-yet-added optional field as an addable (hidden) row, so
    // the whole schema is browsable inline — they all land in the Optional box
    // (hidden ⇒ 'optional' bucket) instead of being buried in the Fields menu.
    // Narrowed by the same filters as the listed rows (search query + required-
    // only). availableOptions (listed) and filteredOptions (these) are disjoint —
    // the former is built from fixedValue keys, the latter excludes them — so a
    // field is never both a listed and a hidden row.
    // Not in a read-only form: a not-yet-added field is an offer to add it,
    // and a reader cannot take it up.
    if (!readOnly) {
      forEach(filteredOptions, (_schema, optionName) => {
        if (matchesFilters(optionName)) {
          pushRow(optionName, true);
        }
      });
    }

    // User sort (Fields menu → "Sort by"), applied WITHIN each group so the
    // group sections and the required-group rails are preserved. Schema order is
    // the default and the stable tiebreaker (Array.sort is stable, and each
    // group's array is already in schema order). Clustering (renderGroupRows)
    // still pulls required-group members together at the first member's — now
    // sorted — slot.
    if (compactSort !== 'schema') {
      const labelOf = (name: string) => (options?.[name]?.display_name || name).toLowerCase();
      const isUnset = (name: string) =>
        isOptionValueEmpty((shownOptions as TQorusForm)[name]?.value);
      const isFieldInvalid = (name: string) =>
        !isOptionValid(
          name,
          getOptionFieldStorageType(
            name,
            (shownOptions as TQorusForm)[name]?.type,
            options,
            operators,
            (shownOptions as TQorusForm)[name]?.op,
            isRendererOnly
          ),
          (shownOptions as TQorusForm)[name]?.value
        );
      const comparator = (a: { name: string }, b: { name: string }): number => {
        switch (compactSort) {
          case 'alpha':
            return labelOf(a.name).localeCompare(labelOf(b.name));
          case 'alpha-desc':
            return labelOf(b.name).localeCompare(labelOf(a.name));
          // unset/invalid first — falsy(0) sorts after truthy(1), so b - a.
          case 'unset':
            return Number(isUnset(b.name)) - Number(isUnset(a.name));
          case 'invalid':
            return Number(isFieldInvalid(b.name)) - Number(isFieldInvalid(a.name));
          default:
            return 0;
        }
      };
      forEach(grouped, (entries) => entries.sort(comparator));
    }

    // Order groups by the consumer-supplied `sort` (when given), else first-seen.
    const groupKeys = groupOrder.slice().sort((a, b) => {
      const sa = groups?.[a]?.sort;
      const sb = groups?.[b]?.sort;
      if (sa != null && sb != null && sa !== sb) return sa - sb;
      if (sa != null && sb == null) return -1;
      if (sb != null && sa == null) return 1;
      return groupOrder.indexOf(a) - groupOrder.indexOf(b);
    });

    // Read-first STATUS per row → one of three boxes (Needs attention / Set /
    // Optional), via the component-scope getOptionBucket (shared with the header
    // count and the row dot, so box ↔ dot ↔ header always agree). Buckets keep
    // schema-group order (thin sub-labels) and the required-group clustering: an
    // unmet one-of group's members all land in attention and still rail up.
    type TRowEntry = { name: string; hidden: boolean };
    const buckets: Record<TFormEngineBoxKey, Record<string, TRowEntry[]>> = {
      attention: {},
      set: {},
      optional: {},
    };
    const bucketGroups: Record<TFormEngineBoxKey, string[]> = {
      attention: [],
      set: [],
      optional: [],
    };
    /* A box a row being edited cannot move into: a closed one - collapsed on screen, by the form or the reader,
       or not drawn yet and to be drawn collapsed (Optional, with no search). The row's place there is not in the
       page, so the row would leave it, and the caret with it. */
    const boxIsClosed = (box: TFormEngineBoxKey) => {
      if (readOnly || calmPlain) return false;
      if (statusBoxRefs.current[box]?.isConnected) return !openBoxes.isShown(box);
      return (compactCollapsedGroupsProp ?? ['optional']).includes(box) && !query;
    };
    /* A row's box is what it holds now - the one rule the box headers, the readiness line, the meter and the
       host's numbers count by (`getOptionBucket`). A row the person is at work in stays in the box it is shown in
       until they leave it (`rowHold`), and is counted by what it holds meanwhile: the first character typed into an
       optional field does not take it out from under the caret. It then moves, the same row in its new box, open as
       it was (`rowPlaces`). An open row does not move into a closed box until it is closed either: an optional
       value cleared stays where it is, not in a collapsed Optional box. `settledBucket` is the box a row is shown
       in, which is what follows a field across the boxes (the flash below). */
    const stableBucketOf = (entry: TRowEntry): TFormEngineBoxKey => {
      const fresh = getOptionBucket(entry.name, entry.hidden);
      const shownIn = settledBucket.current[entry.name];
      if (
        shownIn &&
        shownIn !== fresh &&
        !entry.hidden &&
        (heldRows.held.includes(entry.name) ||
          (expandedOptions.includes(entry.name) && boxIsClosed(fresh)))
      ) {
        return shownIn;
      }
      settledBucket.current[entry.name] = fresh;
      return fresh;
    };
    // Read-only: one list, not three boxes. "Needs attention" is an
    // instruction, and a reader has nothing to do with it — a required field
    // nobody filled in is shown unset, without the amber. "Optional" holds
    // the fields nobody set, which in a read view is a list of things that
    // are not there, so it is left out altogether.
    const readBucketOf = (entry: TRowEntry): TFormEngineBoxKey | undefined => {
      const fresh = stableBucketOf(entry);
      if (!readOnly) return fresh;
      return fresh === 'optional' ? undefined : 'set';
    };
    // A field holding its default is a field of the form like any other: in the box its value puts it in.
    groupKeys.forEach((groupName) => {
      grouped[groupName].forEach((entry) => {
        const b = readBucketOf(entry);
        if (!b) return;
        if (!buckets[b][groupName]) {
          buckets[b][groupName] = [];
          bucketGroups[b].push(groupName);
        }
        buckets[b][groupName].push(entry);
      });
    });
    const bucketCount = (b: TFormEngineBoxKey) =>
      bucketGroups[b].reduce((n, g) => n + buckets[b][g].length, 0);

    /* The default is to collapse the Optional box, and an explicit pass is
       what waives the "never collapse the sole box" escape below. Resolving it
       here rather than in the parameter list is what makes the two
       distinguishable — `['optional']` as a default and `['optional']` from a
       caller mean different things. */
    const compactCollapsedGroups = compactCollapsedGroupsProp ?? ['optional'];
    const collapsedGroupsRequested = compactCollapsedGroupsProp !== undefined;
    // "Is the Optional box the whole form?" — when nothing needs attention and
    // nothing is set, collapsing it leaves a card with no visible content at all.
    const onlyOptionalRows =
      bucketCount('optional') > 0 && bucketCount('attention') === 0 && bucketCount('set') === 0;
    // …and once the person is at work in it, it stays open when that changes (`optionalKeptOpen`)
    if (
      onlyOptionalRows &&
      !collapsedGroupsRequested &&
      (expandedOptions.length > 0 || heldRows.held.length > 0)
    ) {
      optionalKeptOpen.current = true;
    }
    const groupHeading = (groupName: string) => {
      if (!groups?.[groupName] && (groupName === 'general' || groupName === 'optional')) return undefined;
      const label = getOptionGroupLabel(groupName, groups).trim();
      return calm && /^(info|general|other)$/i.test(label) ? groups?.[groupName]?.subtitle : label;
    };

    // `preselected` means "show this option by default when a new form is
    // loaded, so it's visible to the user". An empty non-required preselected
    // field buckets to 'optional' (nothing is wrong with it, and it has no
    // value), and the Optional box is collapsed by default — so the very
    // fields the schema asked to put in front of the author were the ones
    // nobody could see. A preselected row therefore forces its box open.
    //
    // A hidden row is an addable the author has not put in the form yet, so it
    // is never what `preselected` is talking about, however its schema is
    // flagged.
    const isPreselectedRow = (entry: TRowEntry) =>
      !entry.hidden &&
      !!(options?.[entry.name] as { preselected?: boolean } | undefined)?.preselected;
    // ONLY the Optional box. A preselected field that HAS a value buckets to
    // 'set' and one that fails validation to 'attention'; in both boxes the
    // field is already accounted for, and whether those boxes start collapsed
    // is the consumer's deliberate `compactCollapsedGroups` choice. Overriding
    // them here forced the Set box open against an explicit request.
    const groupHasPreselectedRow = (boxKey: TFormEngineBoxKey, groupName: string) =>
      boxKey === 'optional' && (buckets[boxKey][groupName] || []).some(isPreselectedRow);
    const boxHasPreselectedRows = (boxKey: TFormEngineBoxKey) =>
      boxKey === 'optional' &&
      bucketGroups[boxKey].some((groupName) => groupHasPreselectedRow(boxKey, groupName));
    /* The pin, and where it lands. A nested sub-form sits inside the parent's
       card and owns no scroll context, so it never pins. */
    const stickyBoxHeaders = compactStickyBoxHeaders && !compactNested;
    const boxStickyOffset = compactStickyOffset + compactToolbarHeight;
    const STATUS_BOXES: Array<{
      key: TFormEngineBoxKey;
      label: string;
      intent?: 'warning' | 'success';
      icon: IReqoreIconName;
    }> = [
      // The first box is amber only once something in it is a fault. On a new form it
      // holds the required fields still to fill in, which is not yet anything wrong.
      readFirstAttentionFaultCount ?
        {
          key: 'attention',
          label: compactBoxLabels?.attention ?? feWords.boxAttention,
          intent: 'warning',
          icon: 'ErrorWarningLine',
        }
      : {
          key: 'attention',
          label: compactBoxLabels?.pending ?? feWords.boxPending,
          icon: 'CheckboxBlankCircleLine',
        },
      {
        key: 'set',
        label: compactBoxLabels?.set ?? feWords.boxSet,
        intent: 'success',
        icon: 'CheckLine',
      },
      {
        key: 'optional',
        label: compactBoxLabels?.optional ?? feWords.boxOptional,
        icon: 'CheckboxBlankCircleLine',
      },
    ];

    // Build the rows for one group: contiguous required-group members are pulled
    // together at the first member's slot and rendered as a connected rail (flat
    // rows — no wrapper — so the value surface applies normally; the rail + nodes
    // are drawn per member). Narrow stacks fall back to flat rows.
    // The absorbed siblings a host row must render, in schema order. Empty for
    // every row that absorbs nothing, which is all of them by default.
    const absorbedNamesFor = (hostName: string): string[] =>
      Object.keys(absorbedBy).filter((absorbedName) => absorbedBy[absorbedName] === hostName);

    const renderGroupRows = (names: Array<{ name: string; hidden: boolean }>) => {
      const renderRow = (
        entry: { name: string; hidden?: boolean },
        clustered: boolean,
        clusterFirst?: boolean,
        clusterLast?: boolean
      ) => {
        // a row is in one place at a time
        if (stagedRows.has(entry.name)) return null;
        const host = rowHosts.hostFor(entry.name);
        if (drawingRows) {
          stagedRows.set(
            entry.name,
            stagedRow(drawRow(entry, clustered, clusterFirst, clusterLast), host, entry.name)
          );
        }
        return <RowPlace key={entry.name} host={host} />;
      };
      const drawRow = (
        entry: { name: string; hidden?: boolean },
        clustered: boolean,
        clusterFirst?: boolean,
        clusterLast?: boolean
      ) => (
        <CompactRow
          key={entry.name}
          optionName={entry.name}
          optionField={
            entry.hidden ?
              ({
                type: getOptionSchemaStorageType(options?.[entry.name], isRendererOnly),
                value: undefined,
              } as IQorusFormField)
            : ((shownOptions as TQorusForm)[entry.name] as IQorusFormField)
          }
          stackedEditors={stackedEditors}
          narrow={compactNarrow}
          valid={!invalidFieldNames.has(entry.name)}
          hidden={entry.hidden}
          clustered={clustered}
          clusterFirst={clusterFirst}
          clusterLast={clusterLast}
          // The siblings this row renders inside itself instead of leaving
          // them a row of their own — see `absorbedBy`.
          absorbedFields={absorbedNamesFor(entry.name)}
        />
      );
      // (Clustering runs in narrow mode too now — the "One of the below is
      // required" box wraps the members regardless of width; it no longer relies
      // on a contiguous rail.)
      const emitted = new Set<string>();
      const groupOf = (name: string) =>
        (options?.[name]?.required_groups as string[] | undefined)?.[0];
      // An absorbed field keeps its place in the buckets — so the Set /
      // Optional counts and the completion meter still see it — but its host
      // renders its control, so it gets no row of its own here.
      names = names.filter((entry) => !absorbedBy[entry.name]);
      return names.map((entry) => {
        const grp = groupOf(entry.name);
        if (!grp) return renderRow(entry, false);
        if (emitted.has(grp)) return null;
        const memberEntries = names.filter((e) => !e.hidden && groupOf(e.name) === grp);
        if (memberEntries.length < 2) return renderRow(entry, false);
        emitted.add(grp);
        const railed = memberEntries.map((e, idx) =>
          renderRow(e, true, idx === 0, idx === memberEntries.length - 1)
        );
        // An UNMET one-of group gets the explicit "One of the below is required"
        // box (the Focus cluster). A met group needs no banner — the rail + the
        // "Covers"/"Covered by" chips already say which member satisfies it.
        if (requiredGroupsInfo.satisfiedBy[grp]) return railed;
        // Amber once someone has been to the group (or a submit was attempted); until
        // then it is still to fill in, in the quiet color, like its members.
        const clusterVisited = memberEntries.some((e) => getOptionStatus(e.name) !== 'pending');
        const clusterColor = clusterVisited ? cWarning : cMuted;
        // its words and mark: the same color, in the shade of it that reads on the tint
        const clusterInk = clusterVisited ? rowInks.warning : rowInks.mutedReason;
        return (
          <StyledRequiredClusterBox
            key={grp}
            className='options-readfirst-required-cluster'
            $border={`${clusterColor}33`}
            $tint={`${clusterColor}0d`}
            $calm={calm}
          >
            {/* the words and the mark in a shade that reads on the cluster's tint: the warning's, or the
                quiet color's while the group is still only to fill in */}
            <StyledRequiredClusterHeader
              className='options-readfirst-required-cluster-header'
              $color={clusterInk}
              $calm={calm}
            >
              <ReqoreIcon
                icon='LinkM'
                size={calm ? '13px' : '11px'}
                style={{ color: clusterInk }}
              />
              {feWords.oneOfRequired}
            </StyledRequiredClusterHeader>
            {railed}
          </StyledRequiredClusterBox>
        );
      });
    };

    // One schema group inside a status box: its thin sub-label, the group's
    // subtitle, then its rows. Factored out of the box body so the SAME markup
    // renders both the groups a box shows directly and the ones it defers
    // behind the inner collapse.
    /** @param only when given, render just these rows of the group — the group
        can be split across the shown and folded halves of a capped box, and its
        label must appear above whichever half holds its first row. */
    const renderBoxGroup = (boxKey: TFormEngineBoxKey, groupName: string, only?: Set<string>) => {
      const rows =
        only ?
          (buckets[boxKey][groupName] || []).filter((entry) => only.has(entry.name))
        : buckets[boxKey][groupName];
      if (only && !rows.length) {
        return null;
      }
      return renderGroupBlock(groupName, rows);
    };
    /** A group's sub-label, subtitle and rows. `key` tells two halves of one
        group apart when both render in the same body. */
    const renderGroupBlock = (groupName: string, rows: TRowEntry[], key: string = groupName) => {
      const groupConfig = groups?.[groupName];
      const heading = groupHeading(groupName);
      return (
        <React.Fragment key={key}>
          {heading ?
            <StyledStatusBoxGroupLabel
              className='options-readfirst-group-label'
              $calm={calm}
              $color={calm ? `${cText}8c` : cKey}
            >
              {heading}
            </StyledStatusBoxGroupLabel>
          : null}
          {groupConfig?.subtitle && groupConfig.subtitle !== heading ?
            <ReqoreP
              className='options-readfirst-group-subtitle'
              size='small'
              effect={{ opacity: 0.6 }}
              style={
                calm ?
                  // Under the calm heading, at the rows' inset; the space below
                  // it is the next row's own padding.
                  { margin: 0, padding: `2px ${CALM_INSET} 4px` }
                : {
                    marginTop: 2,
                    marginBottom: 8,
                    marginLeft: GROUP_INDENT,
                    paddingRight: 10,
                  }
              }
            >
              {groupConfig.subtitle}
            </ReqoreP>
          : null}
          {renderGroupRows(rows)}
        </React.Fragment>
      );
    };

    /* The quiet row a card ends with where rows of it are folded away: a capped box's more row, and the line a
       folded box shows in its card's place (`foldedHolds`). One look for "there is more here". The folded box's
       line draws no chevron: its heading's, just above it, already says it opens. */
    const renderRevealRow = (
      className: string,
      words: string,
      open: boolean,
      onClick: () => void,
      chevron = true
    ) => (
      <button
        type='button'
        className={`readfirst-row readfirst-more-row ${className}`}
        aria-expanded={open}
        onClick={onClick}
      >
        <ReqoreP size='small' effect={{ opacity: 0.8 }}>
          {words}
        </ReqoreP>
        {chevron ?
          <ReqoreIcon
            icon='ArrowDownSLine'
            size='small'
            className='readfirst-more-chevron'
            effect={{ opacity: 0.8 }}
          />
        : null}
      </button>
    );
    /** The "N more fields" control: a quiet last row of the body it folds. */
    const renderMoreRow = (boxKey: TFormEngineBoxKey, count: number, open: boolean) =>
      renderRevealRow(
        'options-readfirst-more',
        open ? feWords.showFewer : feWords.moreFields(count, boxKey === 'optional'),
        open,
        () =>
          setExpandedMoreBoxes((prev) =>
            prev.includes(boxKey) ? prev.filter((k) => k !== boxKey) : [...prev, boxKey]
          )
      );

    const groupBodyProps = {
      $calm: calm,
      $hairline: cHairline,
      $divider: cDivider,
      $hover: cHover,
      // The keyboard's ring in the one ring color every control shares; amber said a good row was at fault
      $focus: getFocusRingColor(theme),
      // Calm: the text color's wash, as a hovered row has; amber would say the group is wrong (a satisfied one
      // stayed amber under the pointer)
      $groupHighlight: calm ? cHover : `${cWarning}1f`,
      $success: cSuccess,
      $rowBg: cRowBg,
      $lineColor: cGroupLine,
      $moreBorder: cMoreBorder,
    };

    /* Calm, nested in a row (a list item, a hash field's sub-form): the item is
       already the card, so its fields sit in it directly instead of in status
       boxes, which drew a card inside the card. In schema order, so a row does
       not move to another box under the caret as it is filled; a row that lacks
       a value still says so where the value would be. The fields nobody has
       added fold behind one quiet last row, the same control a capped box ends
       with — and when nothing else is listed they ARE the form, so they show. */
    const renderNestedRows = () => {
      // Fields with no named group are one list here. The engine files them under
      // two synthetic keys (the required ones and the rest), which the boxes
      // never showed; in one list that split put a set Description above an
      // empty Method Name. Named groups keep their sub-labels and their order.
      const UNLABELLED = '';
      const keyOf = (groupName: string) => (groupHeading(groupName) ? groupName : UNLABELLED);
      const nestedKeys = uniq(groupKeys.map(keyOf));
      const listedByGroup: Record<string, TRowEntry[]> = {};
      const addableByGroup: Record<string, TRowEntry[]> = {};
      groupKeys.forEach((groupName) => {
        grouped[groupName].forEach((entry) => {
          const target = entry.hidden ? addableByGroup : listedByGroup;
          (target[keyOf(groupName)] ||= []).push(entry);
        });
      });
      // In the schema's order, not the order the values arrived in.
      const schemaOrder = Object.keys(options || {});
      const bySchema = (a: TRowEntry, b: TRowEntry) =>
        schemaOrder.indexOf(a.name) - schemaOrder.indexOf(b.name);
      forEach(listedByGroup, (rows) => rows.sort(bySchema));
      forEach(addableByGroup, (rows) => rows.sort(bySchema));
      const renderNestedGroup = (key: string, rows: TRowEntry[], half: string) =>
        key === UNLABELLED ?
          <React.Fragment key={`${half}-fields`}>{renderGroupRows(rows)}</React.Fragment>
        : renderGroupBlock(key, rows, `${half}-${key}`);
      const listedGroups = nestedKeys.filter((key) => listedByGroup[key]?.length);
      const addableGroups = nestedKeys.filter((key) => addableByGroup[key]?.length);
      const addableCount = addableGroups.reduce(
        (total, key) => total + addableByGroup[key].length,
        0
      );
      const folds = listedGroups.length > 0;
      const addableOpen = !folds || expandedMoreBoxes.includes('optional');
      return (
        <StyledGroupBody
          {...groupBodyProps}
          className={`readfirst-nested-list ${calmPlainEdge ? 'readfirst-plain-list ' : ''}${compactNarrowClass}`.trim()}
        >
          {listedGroups.map((key) => renderNestedGroup(key, listedByGroup[key], 'listed'))}
          {folds && addableCount ? renderMoreRow('optional', addableCount, addableOpen) : null}
          {addableOpen ?
            addableGroups.map((key) => renderNestedGroup(key, addableByGroup[key], 'addable'))
          : null}
        </StyledGroupBody>
      );
    };

    return (
      <OptionsContext.Provider value={optionsContextValue}>
        <CompactRowContext.Provider value={compactRowContextValue}>
          <ReqoreErrorBoundary>
            {showHelpForOption && (
              <OptionsHelpDialog
                onClose={() => setShowHelpForOption(undefined)}
                includeSupplementalNotes={stackedEditors}
                option={options[showHelpForOption]}
              />
            )}
            <CompactToolbarContext.Provider value={compactToolbarContextValue}>
              <StyledCompactWrap
                ref={setCompactWrap}
                className='options-readfirst-scroll'
                // A nested sub-form is never the scroller — it sits inside the
                // parent form's card, which is inside whatever actually scrolls.
                $ownScroll={compactScroll === 'own' && !compactNested}
                $bleed={calmPlainEdge ? CALM_PLAIN_BLEED : undefined}
              >
                <StyledCompactPanel
                  // Mirrors the toolbar's own search-row gate: when no search
                  // row renders, the header is a thin strip and sits tight to
                  // the first status box (see StyledCompactPanel).
                  $tightHeader={!(compactToolbarParts?.search && size(options) > 1)}
                  // The top-level form scrolls, so its toolbar STICKS and carries a
                  // dark blurred backdrop so content ghosts cleanly beneath it. A
                  // nested (arg_schema) sub-form owns no scroll context — drop the
                  // sticky, the backdrop, and the stacking context so its header is
                  // transparent inside the parent's card.
                  $headerBg={compactNested ? 'transparent' : headerBg}
                  $nested={compactNested}
                  $calm={calm}
                  // Keeps the wrapper from clipping, which is what anything pinned inside it
                  // needs: a box header, a card heading, or a host editor's own band — see
                  // StyledCompactPanel.
                  $stickyBoxes={compactStickyBoxHeaders || stickyCardHeaders}
                  $letPin={!compactNested}
                  // A narrow header the consumer dressed stacks its toolbar under
                  // the label and actions; one dressed with actions alone keeps
                  // them on the toolbar's line (see StyledCompactPanel).
                  $headerShape={
                    !compactNarrow ? undefined
                    : compactPanelProps?.label || compactPanelProps?.icon ? 'stack'
                    : compactPanelProps?.actions?.length ? 'toolbarLine'
                    : undefined
                  }
                  $searchFirst={calm && compactToolbarParts?.completion !== 'concise'}
                  flat
                  // Calm: no surface and no lift at all. A theme that gives
                  // panels a surface of their own (Reqore's `theme.panel`) would
                  // otherwise paint this wrapper as a card around the section
                  // cards inside it. Transparent and un-raised, Reqore also drops
                  // the wrapper's horizontal padding, so the readiness line, the
                  // search and the sections share one left edge with the host.
                  raised={!calm}
                  minimal
                  transparent={calm || undefined}
                  // No panel background: the form sits transparently on whatever
                  // hosts it (page, drawer, or — for an arg_schema field — the
                  // parent's edit card) instead of stacking its own dark surface.
                  // The status boxes keep their own tints; the sticky toolbar keeps
                  // its blurred header via the $headerBg override.
                  // NARROW: the toolbar gives up its pin so the box headers
                  // can keep theirs.
                  //
                  // Measured at 380px, a pinned toolbar is 124px and a pinned
                  // box header is 48 — together a third of a phone's readable
                  // body, before the form has drawn a line. Only one of them
                  // can be afforded there, and the box header is the better
                  // buy: the toolbar is chrome you GO to (a search, a field
                  // picker, a meter — all of it still one scroll away at the
                  // top of the form), while the box header is chrome you READ,
                  // and it is the only thing that says which bucket the rows
                  // under the pointer are in.
                  //
                  // Same shape of decision the engine already makes one level
                  // down, where `optionActionsCollapse: 'auto'` folds a row's
                  // actions into a menu because a narrow row has no width for
                  // a button strip.
                  //
                  // A consumer can still force either way: `compactPanelProps`
                  // spreads after this.
                  stickyHeader={!compactNested && !(compactNarrow && compactStickyBoxHeaders)}
                  // Below the host's own pinned chrome, if it has any — see
                  // `compactStickyOffset`.
                  stickyHeaderOffset={compactStickyOffset || undefined}
                  // Consumer overrides land last so they win over every default
                  // above; `actions` and `contentStyle` below merge rather than
                  // replace (see `compactPanelProps`).
                  {...compactPanelProps}
                  actions={compactHeaderActions}
                  contentStyle={{
                    display: 'flex',
                    flexFlow: 'column',
                    // calm: a section's heading is nearer its own card than the card above it
                    gap: calm ? '28px' : '10px',
                    /* The panel body must not be a SCROLL CONTAINER.
                    
                       `StyledPanelContent` ships `overflow: auto` so a
                       height-capped panel can scroll its body. This one is never
                       capped — in `compactScroll: 'host'` the page scrolls and in
                       'own' the wrap above does — so the `auto` never engages and
                       reads as inert. It is not: an `overflow: auto` box is a
                       scrollport whether or not it scrolls, and every
                       `position: sticky` inside resolves against IT. The status
                       box headers (and the toolbar, in a nested host) would pin
                       to a box that never moves, which looks exactly like sticky
                       being ignored.
                    
                       `overflow-x: clip`, NOT `hidden`, for the reason spelled
                       out on `StyledCompactWrap`: CSS coerces an `overflow-y:
                       visible` to `auto` unless the other axis is visible or
                       clip, which would put the scrollport straight back. `clip`
                       keeps the horizontal guard the row ellipsis relies on. */
                    overflowY: 'visible',
                    // a plain form's row bands reach past this box, to the form's own clip (`$bleed`)
                    overflowX: calmPlainEdge ? 'visible' : 'clip',
                    ...compactPanelProps?.contentStyle,
                  }}
                >
                  {/* the hidden fields that hold a value: kept, and said */}
                  <HiddenFieldsNote fields={hiddenFieldsWithValues} />
                  {size(groupKeys) === 0 || (readOnly && !bucketCount('set')) ?
                    <ReqoreMessage flat opaque={false} size='small'>
                      {readOnly && !query ? feWords.nothingSet : feWords.noFieldsMatch}
                    </ReqoreMessage>
                  : null}

                  {/* A read-only form is one flat list of what is set: no
                      "Set" heading with a count over it (there is nothing else
                      it could be), no green tint (a color that means "done"
                      on a form nobody is doing), nothing to collapse — and no
                      `maxFieldsShown` fold: "12 more fields" behind a click is
                      the reader's record withheld, and a page scrolls. */}
                  {readOnly ?
                    bucketCount('set') ?
                      <div
                        className='options-readfirst-read'
                        style={{ padding: calm ? 0 : '4px 4px 6px' }}
                      >
                        <StyledGroupBody
                          {...groupBodyProps}
                          className={`readfirst-read-list ${compactNarrowClass}`.trim()}
                        >
                          {bucketGroups.set.map((groupName) => renderBoxGroup('set', groupName))}
                        </StyledGroupBody>
                      </div>
                    : null
                  : calmPlain ? renderNestedRows()
                  : STATUS_BOXES.map((box) => {
                      const groupsInBox = bucketGroups[box.key];
                      const count = bucketCount(box.key);
                      if (!count) return null;
                      /* A row being edited is on show in the box it is in: neither the preselected split
                         nor a cap folds it away (it moves only into an open box - `boxIsClosed`), nor one the
                         person is at work in (`rowHold`). */
                      const isOpenRow = (entry: TRowEntry) =>
                        expandedOptions.includes(entry.name) || heldRows.held.includes(entry.name);
                      const hasPreselectedRows = boxHasPreselectedRows(box.key);
                      // a box holding the field a host asked to open opens for it (`focusFieldRequest`)
                      const holdsRequestedField =
                        !!requestedField &&
                        groupsInBox.some((groupName) =>
                          (buckets[box.key][groupName] || []).some(
                            (entry) => entry.name === requestedField
                          )
                        );
                      // and for a row that stays open (`alwaysExpandedOptions`): folded, its editor and the
                      // message it carries are never seen
                      const holdsAlwaysOpenField =
                        !!alwaysExpandedOptions.length &&
                        groupsInBox.some((groupName) =>
                          (buckets[box.key][groupName] || []).some((entry) =>
                            alwaysExpandedOptions.includes(entry.name)
                          )
                        );
                      const wouldCollapse =
                        compactCollapsedGroups.includes(box.key) &&
                        !query &&
                        !holdsRequestedField &&
                        !holdsAlwaysOpenField &&
                        !(
                          box.key === 'optional' &&
                          ((onlyOptionalRows && !collapsedGroupsRequested) || optionalKeptOpen.current)
                        );
                      // Only a box that was opened SOLELY to reveal a preselected
                      // row splits its body; a box that renders open anyway shows
                      // all of its groups as before.
                      const splitForPreselected = wouldCollapse && hasPreselectedRows;
                      const opensCollapsed = wouldCollapse && !hasPreselectedRows;
                      // Calm: as the reader left it (`boxFoldChoice`), unless the form has to show what is in it
                      const mustOpen = !!query || holdsRequestedField || holdsAlwaysOpenField;
                      const folded =
                        calm && !mustOpen ? (boxFoldChoice[box.key] ?? opensCollapsed) : opensCollapsed;
                      // Its rows are drawn while it is open: as the form opens it, or as the reader just
                      // did (the reveal below needs them in the box it scrolls to), or as its content says
                      drawingRows = openBoxes.drawsRows(
                        box.key,
                        !folded || openedStatusBox === box.key
                      );

                      // Which rows this box shows, and which fold away, decided at
                      // ROW level because `maxFieldsShown` counts fields — a
                      // group-level split can only ever cut at a group boundary.
                      // Group order is preserved so the visible rows read in the
                      // same order they would if nothing were folded.
                      const orderedRows: TRowEntry[] = groupsInBox.flatMap(
                        (groupName) => buckets[box.key][groupName] || []
                      );
                      // The number in the box's header counts the rows in it that belong
                      // there by what they hold now, as the line and the host count them: a
                      // row the person is at work in waits in the box it was in, and is
                      // counted where it goes (`stableBucketOf`).
                      const countedRows =
                        readOnly ? orderedRows : (
                          orderedRows.filter(
                            (entry) => getOptionBucket(entry.name, entry.hidden) === box.key
                          )
                        );
                      const headerCount = readOnly ? count : countedRows.length;
                      // Optional's own rule first: a box opened solely to reveal
                      // preselected rows offers those, not an arbitrary first-N.
                      const candidateRows =
                        splitForPreselected ?
                          orderedRows.filter((entry) => isPreselectedRow(entry) || isOpenRow(entry))
                        : orderedRows;
                      // …then the cap applies to whatever that left - but for a row being edited.
                      const capped =
                        maxFieldsShown !== undefined && candidateRows.length > maxFieldsShown;
                      const shownRows =
                        capped ?
                          candidateRows.filter(
                            (entry, index) => index < maxFieldsShown! || isOpenRow(entry)
                          )
                        : candidateRows;
                      const shownRowSet = new Set(shownRows.map((entry) => entry.name));
                      // Everything the box holds that is not on show. Once the
                      // reader asks for more they get the whole box — withholding
                      // the non-preselected remainder behind a second control is
                      // the same defect one level down.
                      const deferredRowSet = new Set(
                        orderedRows
                          .filter((entry) => !shownRowSet.has(entry.name))
                          .map((entry) => entry.name)
                      );
                      const deferredCount = deferredRowSet.size;
                      const shownGroups = groupsInBox.filter((groupName) =>
                        (buckets[box.key][groupName] || []).some((entry) =>
                          shownRowSet.has(entry.name)
                        )
                      );
                      const deferredGroups = groupsInBox.filter((groupName) =>
                        (buckets[box.key][groupName] || []).some(
                          (entry) => !shownRowSet.has(entry.name)
                        )
                      );
                      const moreOpen = Boolean(query) || expandedMoreBoxes.includes(box.key);
                      const accent =
                        box.key === 'attention' && readFirstAttentionFaultCount ? cWarning
                        : box.key === 'set' ? cSuccess
                        : cMuted;
                      // The muted "Optional" box reads as a quieter, recessed
                      // surface — a touch darker than the page rather than the
                      // faint grey tint the accent would give.
                      // Calm: every box is the same panel — no recessed one.
                      const boxBg =
                        box.key === 'optional' && !calm ?
                          changeDarkness(getMainBackgroundColor(theme), 0.06)
                        : undefined;
                      return (
                        <StyledStatusBox
                          $accent={accent}
                          $bg={boxBg}
                          $calm={calm}
                          // Only a box that PINS needs an opaque header (see
                          // StyledStatusBox); passing it unconditionally would
                          // repaint every form's boxes for nothing. A calm box's
                          // heading is on the page, above its card, so it pins on
                          // the color the form sits on.
                          $surface={
                            stickyBoxHeaders ?
                              calm && compactHostColour ? `rgb(${compactHostColour.join(', ')})`
                              : getMainBackgroundColor(theme)
                            : undefined
                          }
                          key={box.key}
                          ref={(node: HTMLDivElement | null) => {
                            statusBoxRefs.current[box.key] = node;
                          }}
                          // Opening arms the reveal; collapsing disarms it, so a
                          // close never scrolls.
                          onCollapseChange={(collapsed) => {
                            setOpenedStatusBox(collapsed ? undefined : box.key);
                            setBoxFoldChoice((choice) => ({ ...choice, [box.key]: !!collapsed }));
                          }}
                          // Calm: the heading is on the page, above its card. The
                          // panel itself draws nothing (no surface, no edge); its
                          // content is the card, on the theme's panel surface with
                          // its hairline edge (`contentStyle`).
                          flat
                          transparent={calm}
                          minimal
                          /* The header stays on screen while its own box is
                             being read — see `compactStickyBoxHeaders`. Sticky
                             is bounded by its containing block, so the header
                             leaves with its box and only one is ever pinned. */
                          stickyHeader={stickyBoxHeaders}
                          stickyHeaderOffset={stickyBoxHeaders ? boxStickyOffset : undefined}
                          // A box whose own header stays put still lets what is inside it pin: a card's
                          // heading, or a host editor's own band (the host's open test case).
                          $letPin={!stickyBoxHeaders}
                          collapseButtonProps={{
                            className: 'options-readfirst-group-fold',
                            flat: true,
                            minimal: true,
                            size: 'small',
                            tapArea: true,
                          }}
                          collapsible
                          // Which boxes start closed is the consumer's call
                          // (`compactCollapsedGroups`, default `['optional']`: the
                          // Optional box holds every not-yet-added field, so a form
                          // opens on what is in use). Two rules override it:
                          //
                          // A SEARCH forces every box open — ReqorePanel unmounts
                          // collapsed content, so a match inside a closed box would
                          // be unreachable. (isCollapsed is the panel's controllable
                          // state; manual toggling still works with no query set.)
                          //
                          // The Optional box stays open when it is the ONLY box,
                          // because collapsing it renders a card that looks empty and
                          // broken: an auth profile's Authorization block, whose nine
                          // requirement fields are all optional, showed as a titled
                          // card containing one collapsed "Optional 9" strip and
                          // nothing else. This does not generalise to the other two —
                          // a lone Set box collapsed is a deliberate ask, and its
                          // header still reports what is in there.
                          //
                          // A PRESELECTED row overrides it too: the schema asked
                          // for that field to be visible on a new form, so the
                          // box it lands in opens. The groups it does NOT appear
                          // in stay behind an inner collapse below, so opening
                          // the box reveals the preselected fields without also
                          // dumping every not-yet-added optional field on the
                          // author.
                          isCollapsed={folded}
                          /* Calm: a folded box says what it holds, in its card's place - the names its count
                             counts, in the form's order - as the row a capped box ends with; a press there opens it,
                             as its heading does. */
                          collapsedContent={
                            calm ?
                              <StyledGroupBody
                                {...groupBodyProps}
                                $boxCorners
                                className={compactNarrowClass || undefined}
                              >
                                {renderRevealRow(
                                  'options-readfirst-folded',
                                  foldedHolds(
                                    countedRows.map(
                                      (entry) => options?.[entry.name]?.display_name || entry.name
                                    ),
                                    feWords
                                  ),
                                  false,
                                  () => {
                                    setOpenedStatusBox(box.key);
                                    setBoxFoldChoice((choice) => ({ ...choice, [box.key]: false }));
                                  },
                                  false
                                )}
                              </StyledGroupBody>
                            : undefined
                          }
                          label={
                            calm ?
                              // A heading on the page, above its card: the word and a quiet count.
                              // One amber dot, and only where something is wrong: "Needs
                              // attention". A new form's "To fill in" is the next step, not a
                              // fault, and carries none.
                              <StyledGroupHeader $calm>
                                {box.key === 'attention' && readFirstAttentionFaultCount ?
                                  <StyledStatusDot
                                    className='options-readfirst-group-dot'
                                    $color={cWarning}
                                    aria-hidden
                                  />
                                : null}
                                <StyledSectionHeading
                                  className='options-readfirst-group-heading'
                                  $color={`${cText}cc`}
                                >
                                  {box.label}
                                </StyledSectionHeading>
                                {headerCount ?
                                  <StyledSectionCount
                                    className='options-readfirst-group-count'
                                    $color={`${cText}8c`}
                                  >
                                    {headerCount}
                                  </StyledSectionCount>
                                : null}
                              </StyledGroupHeader>
                            : <StyledGroupHeader>
                                <ReqoreP effect={{ weight: 'bold' }} size='normal'>
                                  {box.label}
                                </ReqoreP>
                                {headerCount ?
                                  <ReqoreTag
                                    size='small'
                                    minimal
                                    compact
                                    intent={box.intent}
                                    label={String(headerCount)}
                                  />
                                : null}
                              </StyledGroupHeader>
                          }
                          icon={calm ? undefined : box.icon}
                          /* ONE left edge: the title and the rows start where Reqore puts them.
                             Reqore pads the title bar and the padded content by the same amount
                             at their sides - its size's padding, or as much as clears the
                             corner (#715) - and the rows add nothing to it: a calm body draws
                             its rows full-bleed and takes their inset back (`$boxCorners`);
                             a classic row's text sits its own padding into its pill, and the
                             icon that starts the title moves in by as much. Neither knows what
                             Reqore pads by: a title padded for the corner and rows padded by a
                             number of their own were two edges (22px and 17px under a 14px
                             corner). */
                          iconProps={calm ? undefined : { style: { marginLeft: COMPACT_ROW_PAD_X } }}
                          className='options-readfirst-group'
                          contentStyle={
                            calm ?
                              {
                                paddingTop: 0,
                                paddingBottom: 0,
                                // the card: the panel surface and its hairline edge, under the heading
                                marginTop: 8,
                                background: cPanel,
                                border: `1px solid ${cHairline}`,
                                /* A panel that draws nothing has its title and content flush (the heading sits on
                                   the card's edge); the card insets its rows itself, and says by how much, so the
                                   body takes it back and the rows' bands and hairlines still reach its edges. */
                                paddingLeft: CALM_SECTION_INSET,
                                paddingRight: CALM_SECTION_INSET,
                                ...({
                                  '--reqore-panel-inset-x': `${CALM_SECTION_INSET}px`,
                                } as React.CSSProperties),
                                // the rows' bands and hairlines reach the card's edges, its
                                // corners too, and no further
                                overflow: 'clip',
                                borderRadius: 'inherit',
                              }
                            : {
                                paddingTop: 4,
                                paddingBottom: 6,
                                /* Reqore's body is `overflow: auto`, a scrollport that never scrolls here and
                                   that anything pinned inside it would pin to instead of the page. `clip`
                                   keeps the horizontal guard (see the form's body), `flow-root` the
                                   formatting context the `auto` gave. */
                                overflowY: 'visible',
                                overflowX: 'clip',
                                display: 'flow-root',
                              }
                          }
                        >
                          {/* ONE group body per box: every field block (and the
                            thin schema sub-labels) is a direct flex child, so the
                            inter-field gap is identical everywhere — including
                            across schema-group boundaries. */}
                          <OpenBoxMark box={box.key} onShown={openBoxes.onShown} />
                          <StyledGroupBody
                            {...groupBodyProps}
                            $boxCorners
                            className={compactNarrowClass || undefined}
                          >
                            {shownGroups.map((groupName) =>
                              renderBoxGroup(box.key, groupName, shownRowSet)
                            )}
                            {/* The control lives INSIDE the group body, as the last
                              row, so it inherits the rows' grid, padding and
                              hover and lines up with them. Outside it was a bare
                              line of text in the box's corner, which is what a
                              Qlip review rejected. */}
                            {deferredCount ? renderMoreRow(box.key, deferredCount, moreOpen) : null}
                            {/* A search forces the fold open for the same reason
                              the boxes open: an unmounted row cannot be found. */}
                            {deferredCount && moreOpen ?
                              deferredGroups.map((groupName) =>
                                renderBoxGroup(box.key, groupName, deferredRowSet)
                              )
                            : null}
                          </StyledGroupBody>
                        </StyledStatusBox>
                      );
                    })
                  }
                </StyledCompactPanel>
                {/* The rows, each drawn once into its own node; the boxes above show them (`rowPlaces`). After the
                    boxes, so the places they draw are in the page when the rows' own effects run. */}
                <RowStage rows={Array.from(stagedRows.values())} />

                {/* Batched commit: the Save/Discard bar docks bottom-right, floating
                over the rows while anything is staged — the product's draft
                convention (edits are a draft until explicitly applied). Save is
                gated on overall validity; Discard is the existing revert-all. */}
                {commitMode === 'batched' && !readOnly && dirtyOptionNames.length ?
                  <StyledCommitDock $bg={cBg} $border={cDivider}>
                    <ReqoreControlGroup
                      className='options-readfirst-commitbar'
                      verticalAlign='center'
                      wrap
                    >
                      <ReqoreTag
                        size='tiny'
                        minimal
                        flat
                        compact
                        effect={{ uppercase: true, spaced: 1 }}
                        intent='warning'
                        icon='EditLine'
                        label={feWords.unsavedChanges(dirtyOptionNames.length)}
                      />
                      {/* Why Save refuses, as text: a disabled button fires no hover, and a phone has none. */}
                      {validityData.isValid ? null : (
                        <ReqoreTag
                          size='tiny'
                          minimal
                          flat
                          wrap
                          intent='danger'
                          icon='ErrorWarningLine'
                          className='options-readfirst-commit-blocked'
                          label={describeBlockedSave(validityData.invalidFields, options as any)}
                        />
                      )}
                      <ReqoreButton
                        size='small'
                        intent='success'
                        icon='CheckLine'
                        fixed
                        className='options-readfirst-save'
                        disabled={!validityData.isValid}
                        tooltip={
                          validityData.isValid ? feWords.applyChanges : feWords.resolveInvalid
                        }
                        onClick={handleCommitClick}
                      >
                        {feWords.save}
                      </ReqoreButton>
                      <ReqoreButton
                        size='small'
                        minimal
                        flat
                        fixed
                        icon='HistoryLine'
                        className='options-readfirst-discard'
                        onClick={handleRevertChangesClick}
                      >
                        {feWords.discard}
                      </ReqoreButton>
                    </ReqoreControlGroup>
                  </StyledCommitDock>
                : null}
              </StyledCompactWrap>
            </CompactToolbarContext.Provider>
          </ReqoreErrorBoundary>
        </CompactRowContext.Provider>
      </OptionsContext.Provider>
    );
  };

  /* Which of the seven waits is holding the form, in the order they are
     tested. Rendered as `data-wait` on the placeholder so a page can be asked
     what it is waiting FOR instead of only that it is waiting. */
  const waitReason =
    rest.skeleton ?
      skeletonReason ?
        `host:${skeletonReason}`
      : 'host'
    : templates.loading ? 'templates'
    : typesLoading ? 'types'
    : optionsLoading ? 'options'
    : loading ? 'fetch'
    : operatorsUrl && !operators ? 'operators'
    : (url || customUrl) && !options ? 'schema'
    : undefined;

  if (waitReason) {
    /* The shape of the FORM, not a generic block arrangement. This used to be
       three bars over three big panels, which resembles nothing this gate is
       waiting for and shared no vocabulary with the other waits on the same
       page — see `FormFieldsSkeleton`. */
    return <FormFieldsSkeleton fill className='options-loading-skeleton' reason={waitReason} />;
  }

  // A loader that rejected (and produced no usable schema) surfaces its error
  // instead of the generic "No options available" empty state.
  if (optionsError && (!options || !size(options))) {
    return (
      <ReqoreMessage intent='danger' opaque={false}>
        {optionsError}
      </ReqoreMessage>
    );
  }

  if (!options || !size(options)) {
    return (
      <ReqoreMessage intent='warning' opaque={false}>
        {feWords.noOptions}
      </ReqoreMessage>
    );
  }

  if (compact) {
    return renderCompact();
  }

  return (
    <OptionsContext.Provider value={optionsContextValue}>
      <ReqoreErrorBoundary>
        {showHelpForOption && (
          <OptionsHelpDialog
            onClose={() => setShowHelpForOption(undefined)}
            option={options[showHelpForOption]}
          />
        )}
        {recordRequiresSearchOptions && !readOnly ?
          <>
            <ReqoreMessage intent={calmNoteIntent('info', calm)}>
              {feWords.searchOptionsRequired}
            </ReqoreMessage>
            <ReqoreVerticalSpacer height={10} />
          </>
        : null}
        <ReqoreCollection
          minColumnWidth='350px'
          flat
          padded={false}
          minimal
          {...rest}
          label={compact ? undefined : rest.label}
          responsiveTitle={false}
          inputProps={{
            disabled: size(availableOptions) < 2,
          }}
          labelSize={4}
          filterable={'filterable' in rest ? rest.filterable : !compact}
          sortable={'sortable' in rest ? rest.sortable : !compact && size(availableOptions) > 1}
          defaultSortBy={null}
          contentRenderer={(children) => (
            <>
              {size(validityData.invalidFields) && !readOnly ?
                <ReqoreMessage
                  intent={showInvalidOptionsOnly ? 'info' : 'danger'}
                  opaque={false}
                  size='small'
                  margin='bottom'
                  onClick={() => setShowInvalidOptionsOnly(!showInvalidOptionsOnly)}
                >
                  {showInvalidOptionsOnly ?
                    feWords.showingInvalidOnly
                  : feWords.invalidFields(size(validityData.invalidFields))}
                </ReqoreMessage>
              : null}
              {unavailableOptionsCount.current ?
                <>
                  <ReqoreMessage intent='warning' opaque={false} size='small' margin='bottom'>
                    {feWords.fieldsNotSupported(unavailableOptionsCount.current)}
                  </ReqoreMessage>
                  <ReqoreVerticalSpacer height={10} />
                </>
              : null}
              {/* the hidden fields that hold a value: kept, and said */}
              <HiddenFieldsNote fields={hiddenFieldsWithValues} />
              {children}
              {size(filteredOptions) >= 1 && !readOnly ?
                <>
                  <ReqoreVerticalSpacer height={10} />
                  <SelectFormField
                    items={optionalFields}
                    onChange={(val) => handleAddOptionalFieldChange('options', val)}
                    placeholder={placeholder || feWords.moreOptions}
                    minimal
                    icon='ListView'
                    showDescription={false}
                    fluid
                    size={rest.size}
                  />
                </>
              : null}
            </>
          )}
          sortButtonProps={{ minimal: true }}
          showLayoutSwitch={false}
          style={{ width: '100%' }}
          items={map(
            shownOptions,
            ({ type, ...other }, optionName): IReqoreCollectionItemProps => ({
              label: options[optionName]?.display_name || optionName,
              tags: (options[optionName] as any)?.tags,
              labelEffect: {
                textSize: '11px',
                uppercase: true,
                opacity: 0.9,
              },
              labelProps: {
                style:
                  options[optionName]?.short_desc ?
                    {
                      cursor: 'help',
                    }
                  : undefined,
                onClick:
                  fieldHasLongDescription(options[optionName]) ?
                    () => handleOptionLabelClick(optionName)
                  : undefined,
              },
              showLabelTooltip: !!options[optionName]?.short_desc,
              customLabelTooltip: {
                delay: 300,
                content: (
                  <Description
                    longDescription={`${options[optionName]?.short_desc}${fieldHasLongDescription(options[optionName]) ? feWords.clickToLearnMore : ''}`}
                    margin='none'
                  />
                ),
              },
              description:
                showFieldTypes ?
                  [optionTypeWords(options[optionName], typeName), options[optionName].short_desc]
                    .filter(Boolean)
                    .join(' · ')
                : options[optionName].short_desc || '',
              descriptionEffect: {
                textSize: '11px',
                opacity: optionDescOpacity,
                underline:
                  fieldHasLongDescription(options[optionName]) ? 'underline dotted #878787' : undefined,
              },
              customTheme: {
                main: 'main:darken:1',
              },
              flat: false,
              icon:
                !isOptionValid(optionName, type as TQorusType, (other as any).value) ? 'SpamFill'
                : undefined,
              iconColor:
                !isOptionValid(optionName, type as TQorusType, (other as any).value) ?
                  invalidOptionIconColor
                : undefined,
              transparent: false,
              intent: getIntent(
                optionName,
                type as TQorusType,
                (other as any).value,
                (other as any).op
              ),
              badge: buildBadges(options[optionName], optionName),
              className: 'system-option',
              // Ported from IDE Options (commit 8e6b7781): full-width layout
              // for stretchable option types.
              stretch:
                STRECHABLE_TYPES.has(options[optionName].type as TQorusType) ||
                (options[optionName] as { stretch?: boolean }).stretch,
              size: 'small',
              /* No floating bar. It is portalled over whatever sits above the
                 row — on the first row, the form's own header buttons, which it
                 made unclickable — and a bar that only appears on a hover is out
                 of reach on a phone. The row's actions render in its own
                 header: injected ones as buttons (all of them in the menu on
                 touch or a narrow viewport), the row's own secondary ones in
                 its ⋯ menu. */
              actions: optionRowActions({
                injected: resolveOptionActions(optionActions, {
                  name: optionName,
                  schema: options[optionName],
                  value: availableOptions?.[optionName] as TOption,
                }).filter((action) => action.show !== false),
                collapse: collapseOptionActions,
                menu: [
                  !readOnly &&
                    type !== 'code-editor' &&
                    ((options[optionName] as any)?.ui_type || options[optionName]?.type) !==
                      'code-editor' && {
                      label: feWords.focusedEditing,
                      icon: 'FullscreenLine',
                      className: 'options-item-fullscreen',
                      onClick: () => setFocusedEditing(optionName),
                    },
                  !readOnly &&
                    hasOptionChanged((other as any).value, optionName) && {
                      label: feWords.revertChanges,
                      icon: 'HistoryLine',
                      className: 'options-item-revert',
                      onClick: () => {
                        handleValueChange(
                          optionName,
                          ...restoredFieldChange(originalValue.current?.[optionName])
                        );
                      },
                    },
                  !readOnly &&
                    (other as any).value &&
                    !isEqual((other as any).value, getDefaultValue(options[optionName])) &&
                    !(options[optionName]?.disabled || (options[optionName] as any)?.readonly) && {
                      label: feWords.removeValue,
                      icon: 'CloseLine',
                      className: 'options-item-remove',
                      onClick: () => handleValueChange(optionName, undefined),
                    },
                  !readOnly &&
                    !options[optionName]?.preselected &&
                    !options[optionName]?.required && {
                      label: feWords.removeOption,
                      icon: 'DeleteBinLine',
                      intent: 'danger',
                      className: 'options-optional-remove',
                      onClick: () => {
                        confirmAction({
                          title: feWords.removeSelectedOption,
                          onConfirm: () => {
                            removeSelectedOption(optionName);
                          },
                        });
                      },
                    },
                ],
              }),
              content: (
                <FocusedEditing
                  isFullscreen={focusedEditing === optionName}
                  onClose={() => setFocusedEditing(undefined)}
                  description={options[optionName]?.display_name}
                  intent={getIntent(
                    optionName,
                    type as TQorusType,
                    (other as any).value,
                    (other as any).op
                  )}
                >
                  {focusedEditing === optionName ?
                    <Description
                      longDescription={options[optionName]?.desc}
                      shortDescription={options[optionName]?.short_desc}
                      longDescriptionShownByDefault
                    />
                  : null}
                  {renderOption(optionName, { type, ...other } as IQorusFormField)}
                </FocusedEditing>
              ),
            })
          )}
          defaultZoom={1}
          zoomable={false}
          actions={[
            ...(rest.actions || []).map((action) => ({
              ...action,
              minimal: true,
            })),
            {
              icon: 'HistoryLine',
              // no tap area yet: Reqore's fit check takes it for overflow and folds this bar into its menu
              className: 'fields-revert',
              tooltip: feWords.revertChangesTitle,
              minimal: true,
              position: 'right',
              show:
                showTypeToggle &&
                !readOnly &&
                !!originalValue.current &&
                !isEqual(localValue.fields, originalValue.current),
              onClick: handleRevertChangesClick,
            },
            {
              icon: 'CodeLine',
              // no tap area yet: Reqore's fit check takes it for overflow and folds this bar into its menu
              minimal: true,
              className: 'fields-show-types',
              tooltip: showFieldTypes ? feWords.hideFieldTypes : feWords.showFieldTypes,
              intent: showFieldTypes ? 'info' : undefined,
              show: showTypeToggle,
              position: 'right',
              onClick: handleShowFieldTypesClick,
            },
          ]}
        />
      </ReqoreErrorBoundary>
    </OptionsContext.Provider>
  );
};

/**
 * Publishes the host's markdown renderer to every description this form draws.
 *
 * A provider rather than prop-drilling because the descriptions are not in one
 * place: the inline row description, the focused-editing header and the field
 * help dialog are three components at three depths, and the dialog is not even
 * a child of the row it belongs to. Threading a renderer to each of them by
 * hand is how one of them gets missed.
 */
export const FormEngine = (props: IFormEngineProps) => {
  // The form's own `appearance` wins; without one it follows the form (or the
  // host's provider) it sits in, so a nested sub-form never changes look
  // halfway down its parent.
  const inheritedFormatter = useFormValueLabel();
  const formatValue = props.formatValue ?? inheritedFormatter;
  const inherited = useFormAppearance();
  const appearance = props.appearance ?? inherited;
  // where a read row's reveal sits: the form's own, else the form's it sits in
  const inheritedRevealPlacement = useReadRevealPlacement();
  const readRevealPlacement = props.readRevealPlacement ?? inheritedRevealPlacement;
  // what the host knows of references beyond the catalogue, for every chip the form draws
  const referenceNames = useMemo(
    () => props.templateReferences ?? NO_REFERENCE_NAMES,
    [props.templateReferences]
  );
  // The edits this form's fields still hold back: part of the host's scope when the host made one, so the
  // host's submit sends them (`flushPendingEdits`), and what the form's own Save sends.
  const formEdits = usePendingEdits();

  return (
    <PendingEditsContext.Provider value={formEdits}>
      <MarkdownRendererContext.Provider value={props.markdownRenderer}>
        <FormAppearanceProvider value={appearance}>
          <ReadRevealPlacementProvider value={readRevealPlacement}>
            {/* and the server's words for each type, which a reference's hover says */}
            <TypeSentenceFormProvider>
              <TemplateReferenceNamesProvider value={referenceNames}>
                <FormValueLabelContext.Provider value={formatValue}>
                  <FormEngineImpl {...props} formatValue={formatValue} />
                </FormValueLabelContext.Provider>
              </TemplateReferenceNamesProvider>
            </TypeSentenceFormProvider>
          </ReadRevealPlacementProvider>
        </FormAppearanceProvider>
      </MarkdownRendererContext.Provider>
    </PendingEditsContext.Provider>
  );
};

const NO_REFERENCE_NAMES: ITemplateReferenceNames = {};

export default FormEngine;
