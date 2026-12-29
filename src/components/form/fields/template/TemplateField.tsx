// Verbatim port of qorus-ide `src/components/Field/template.tsx` (774 LOC,
// FIELD_STACK_REPORT batch) — keep edits to the documented seams (leaf-API
// onChange adapters, the reqraft `useExpressions` signature, dropped
// SaveValueButton / useGetAppActionData). Full seam list:
// `.tasks/FIELD_STACK_REPORT.md`.
import {
  DEFAULT_REQRAFT_LABELS,
  IValueTabsLabels,
  useReqraftLabels,
} from '../../../../helpers/reqraftLabels';
import {
  ReqoreButton,
  ReqoreControlGroup,
  ReqoreErrorBoundary,
  ReqoreMenu,
  ReqoreMenuItem,
  ReqoreMenuSection,
  ReqoreMessage,
  ReqorePopover,
  ReqoreSkeleton,
} from '@qoretechnologies/reqore';
import { IReqoreButtonProps } from '@qoretechnologies/reqore/dist/components/Button';
import { IReqoreDropdownProps } from '@qoretechnologies/reqore/dist/components/Dropdown';
import { TReqoreDropdownItem } from '@qoretechnologies/reqore/dist/components/Dropdown/list';
import { IReqoreMenuItemProps } from '@qoretechnologies/reqore/dist/components/Menu/item';
import { IReqoreIconName } from '@qoretechnologies/reqore/dist/types/icons';
import ReqoreMenuDivider, {
  IReqoreMenuDividerProps,
} from '@qoretechnologies/reqore/dist/components/Menu/divider';
import { IReqoreRichTextEditorProps } from '@qoretechnologies/reqore/dist/components/RichTextEditor';
import {
  IReqoreFormTemplates,
  IReqoreTextareaProps,
} from '@qoretechnologies/reqore/dist/components/Textarea';
import { IQorusFormFieldSchemaBase, TQorusFormFieldSchema, TQorusType } from '@qoretechnologies/ts-toolkit';
import { isEqual, size } from 'lodash';
import React, { memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { IFormAttention } from '../../engine/FormEngine';
import { useUpdateEffect } from 'react-use';
import { ControlKeepsItsSizeContext } from '../controlKeepsItsSize';
import {
  filterTemplatesByType as templatesFilterFunc,
  getTemplateKey,
  getTemplateValue,
  findTemplate,
  isCompleteTemplateToken,
  describeTemplateReference,
  isValueTemplate,
  templateType,
} from '../../../../helpers/templates';
import { classifyTypedText, mightBeDpqlExpression } from '../../../../helpers/dpqlDetection';
import { templateItemsToShow } from '../../../../helpers/templateItems';
import { getTypeFromValue } from '../../../../helpers/validations';
import { useDpqlProbe } from '../../../dpqlEditor/useDpqlProbe';
import { useQorusTypes } from '../../../../hooks/useQorusTypes';
import { useWhyDidYouUpdate } from '../../../../hooks/useWhyDidYouUpdate';
import { ExpressionBuilder, IExpressionBuilderProps } from '../../expressions/builder';
// Direct import — the cycle (TemplateField → ExpressionField → builder →
// TemplateField) is render-time only, safe like the other Field cycles.
import {
  ExpressionField,
  IExpressionModeLabels,
  TExpressionMode,
} from '../../expressions/ExpressionField';
import { IExpression, TExpressionReorder } from '../../expressions/types';
import { useExpressions } from '../../expressions/useExpressions';
import { AutoFormField as Auto, IQorusType as IQorusFormType } from '../auto/AutoFormField';
import BooleanFormField, { yesNoShown } from '../boolean/Boolean';
import { DateFormField } from '../date/Date';
import { ReqraftFileFormField } from '../file/File';
import LongStringFormField from '../long-string/LongString';
import NumberFormField, { numberKindOf } from '../number/Number';
import { ReadOnlyTemplateTag } from './ReadOnlyTemplateTag';
import { useEmittedValues } from '../emittedValues';
import { RichTextFormField } from '../rich-text/RichText';
import { TemplateBrowser } from './TemplateBrowser';
import { richtextToString } from '../../../../helpers/common';
import { isUntypedOptionType } from '../../../../helpers/optionUiTypes';
import { qorusTypeTakesRecords } from '../../../../helpers/qorusTypeCatalogue';
import { isConditionOption } from '../../../../helpers/expressions';
import { withTemplateSources } from '../../../smartEditor/templateCompletions';
import {
  expressionSeedOf,
  isWrittenAsText,
  isYesNoType,
  yesNoChoices,
  loneTemplateOf,
  loneValueOf,
  expressionTextOfValue,
  readConditionValueText,
  sameValueType,
  valueTextOf,
  TValueTab,
  templateOfExpression,
  templateTextValue,
  untypedTextOf,
} from './writtenAsText';
import {
  IRowMenuRegistration,
  RowMenuContext,
  useRowMenu,
  useRowMenuPublisher,
} from '../../engine/rowMenuContext';
import { SavedValuesContext } from '../allowed-values/savedValues';
import { useTemplatesListProps } from './templatesListProps';
import { DynamicValueActions, DynamicValueButton, dynamicValueOffer } from './DynamicValueButton';
import { useDestructiveButtonProps } from '../../../../hooks/useDestructiveButtonProps';

// Re-export template utilities for consumers
export { getTemplateKey, getTemplateValue, isValueTemplate };
export type { IQorusFormType as IQorusType };

/**
 * How long the author must pause before typed text is sent to the DPQL
 * probe. Long enough that a probe is not sent for every prefix of what is
 * being typed, short enough that the offer appears while they are still
 * looking at the field.
 */
const DPQL_DETECT_DEBOUNCE_MS = 400;

export { TemplatesListProps, useTemplatesListProps } from './templatesListProps';

// IDE leaf-field modules take `onChange(name, value)` and a `name` prop;
// reqraft leaf fields are single-arg. These wrappers restore the IDE API for
// the ComponentMap (and the template-string editor below) so the ported
// markup stays verbatim. `type`/`level`/`allowTemplates` are destructured
// only to keep them off the underlying ReQore component / DOM.
/* eslint-disable @typescript-eslint/no-unused-vars */
// `type` is FORWARDED here, unlike the other wrappers below: the long-string
// field consumes it to decide whether it holds one line (a `string` does, a
// `long-string`, `hash` or `list` does not) and never spreads it to the DOM.
// Dropping it made every string field in every FormEngine form a growing
// textarea, so an alert rule's Internal Name took Enter.
const LongStringField = ({ name, onChange, type, level, allowTemplates, ...rest }: any) => (
  <LongStringFormField
    {...rest}
    type={type}
    onChange={(value: string) => onChange?.(name, value)}
  />
);
// `type` becomes the kind of number it holds: without it, a float field took every number for a
// whole one.
const Number = ({ name, onChange, type, level, allowTemplates, ...rest }: any) => (
  <NumberFormField
    {...rest}
    type={numberKindOf(type)}
    onChange={(value: number | string) => onChange?.(name, value)}
  />
);
const BooleanField = ({ name, onChange, value, type, level, allowTemplates, ...rest }: any) => (
  <BooleanFormField
    {...rest}
    checked={yesNoShown(value)}
    onChange={(checked: boolean) => onChange?.(name, checked)}
  />
);
const DateField = ({ name, onChange, type, level, allowTemplates, ...rest }: any) => (
  <DateFormField {...rest} onChange={(value: string) => onChange?.(name, value)} />
);
const RichTextField = ({ name, onChange, type, level, ...rest }: any) => (
  <RichTextFormField {...rest} onChange={(value: any) => onChange?.(name, value)} />
);
const FileField = ({ name, onChange, type, level, allowTemplates, ...rest }: any) => (
  <ReqraftFileFormField {...rest} onChange={(value: any) => onChange?.(name, value)} />
);
/* eslint-enable @typescript-eslint/no-unused-vars */

export interface ITemplateFieldProps extends Partial<
  Omit<IQorusFormFieldSchemaBase, 'default_value'>
> {
  /**
   * For the caller's field component only (`AutoFormField`, which hands them to its nested
   * `FormEngine`): ArrayAuto sets them per row. TemplateField never spreads them onto its own
   * editors or its wrapper, which put whatever they are given on the DOM: React warned "Unknown
   * event handler property `onSubFormAttentionChange`" for a list of strings (an OAuth2 client's
   * redirect URIs in the IDE).
   */
  valueLabelSchema?: TQorusFormFieldSchema;
  expandFirstRequired?: boolean;
  onSubFormAttentionChange?: (attention: IFormAttention) => void;
  /** Suppresses a nested AutoFormField's type picker when FormEngine renders it. */
  hideTypePicker?: boolean;
  /** Keeps text editing multiline for open-type options whose current value is `string`. */
  multilineText?: boolean;
  value?: any;
  name?: string;
  uniqueName?: string;
  label?: string;
  onChange?: (name: string, value: any, type?: TQorusType, isFunction?: boolean) => void;
  // React element
  component?: React.FC<any>;
  interfaceContext?: string;
  allowTemplates?: boolean;
  templates?: IReqoreTextareaProps['templates'];
  componentFromType?: boolean;
  allowCustomValues?: boolean;
  allowFunctions?: boolean;

  filterTemplatesByType?: boolean;
  filterTemplatesFunc?: (templates: IReqoreFormTemplates) => IReqoreFormTemplates;
  returnType?: TQorusType | IQorusFormType[];
  level?: number;
  className?: string;

  isFunction?: boolean;
  isDefaultFunction?: boolean;
  isDefaultTemplate?: boolean;
  menuItems?: TCustomTemplateItems;
  /**
   * SEAM (reqraft, additive): a collapsed section in the field's `⋮` menu,
   * rendered before "Set custom value"; a row click closes the menu. The
   * expression builder puts its operand reorder actions here.
   */
  menuActions?: ITemplateMenuActions;
  /**
   * SEAM (reqraft, additive): rows appended at the end of the `⋮` menu, after
   * a divider — where an operand's destructive action goes on a phone, whose
   * row has no room for it inline. Clicking a row closes the menu.
   */
  menuTrailingItems?: IReqoreMenuItemProps[];
  /** SEAM (reqraft, additive): forwarded to a nested expression builder. */
  reorder?: TExpressionReorder;
  /**
   * SEAM (reqraft, additive): render expression mode through the
   * `ExpressionField` shell — Visual (the ported builder) + Text (the
   * net-new DPQL editor) — instead of the IDE's bare builder. FormEngine
   * turns this on for its (top-level) fields; nested operands (builder
   * arguments, array items) never receive it and stay IDE-verbatim.
   */
  allowTextExpressions?: boolean;
  /**
   * The form's way of entering a value (the name is older than the look): a text, a number or a yes / no is one
   * input, straight away. Its own choices (a yes / no's Yes and No) are offered from inside it, then its values from
   * where it is, grouped by where they come from, each a chip in the text, and, where the field takes expressions
   * written as text, "Write an expression" and "Build it visually". A small insert button at its end
   * (`DynamicValueButton`) opens the same list. A field with a control of its own (fixed choices, a date, binary
   * data) keeps it, with the insert button beside it offering the rest. A form's options set it (FormEngine); an
   * expression's operands and other hosts keep the field as it was.
   */
  valueTabs?: boolean;
  /** SEAM (reqraft): values the host keeps for reuse - see `ITemplateFieldSavedValues`. */
  savedValues?: ITemplateFieldSavedValues;
  /** SEAM (reqraft): the badge a template shows in the template picker - see `TTemplateBadge`. */
  templateBadge?: TTemplateBadge;
  /** The words of the value (its button, its expression views), for a host that translates them; English where not given. */
  valueTabsLabels?: Partial<IValueTabsLabels>;
  /**
   * This field's own words for its way into its templates, where the page's (`setReqraftLabels`) do not fit it: its
   * "Use template" (the button and the ⋮ item), the name and hover of its insert button where it takes no
   * expression, and the picker they open. A test's value field picks
   * from the values a run captured, so it says "Pick a captured value". The page's words where not given (a field's
   * `template_label`).
   */
  templateLabel?: string;
  /** The hover of that way in, likewise (a field's `template_tooltip`); the page's where not given. */
  templateTooltip?: string;
  /** The words of an expression's own Text / Visual toggle (no value tabs), for a host that translates them. */
  expressionModeLabels?: Partial<IExpressionModeLabels>;
  /**
   * How wide the value is when it is written as text:
   * - `field` (the default): 150px, as a free text field is, wider for what it holds, and narrower only
   *   where its row has less room;
   * - `content`: as wide as what it holds, from 150px, and narrower than that only where its row has less
   *   room, where the editor is cut at the field's edge (a chip's name is still on its hover). An
   *   expression's operand is drawn so: a reference chip takes the font of the text it sits in, so a long
   *   one is wider than a narrow condition's column, and a field never narrower than what it holds pushed
   *   its own ⋮ out of the row.
   */
  textWidth?: 'field' | 'content';
  /**
   * SEAM (reqraft): host-injected per-card actions for the expression editor
   * this field renders in expression mode (the IDE's AI-assist button).
   * Declared here — not left to the index signature — so it is destructured
   * out of `rest` and never spread onto a leaf input.
   */
  extraActions?: IExpressionBuilderProps['extraActions'];
  /**
   * SEAM (reqraft): the host's per-`ui_type` editors, forwarded to the field
   * component and to the expression editor's operand rows. Declared here — not
   * left to the index signature — for the same reason as `extraActions` above:
   * so it is destructured out of `rest` and never spread onto a leaf input or a
   * Reqore layout component, both of which pass unknown props to the DOM.
   */
  componentOverrides?: Record<string, React.FC<any>>;
  [key: string]: any;
  default_value?: unknown;
}

/** The box a value written as text is drawn in, by `textWidth` (see it). */
const FIELD_WIDTH_BOX: React.CSSProperties = {
  width: '150px',
  maxWidth: '100%',
  minWidth: 'fit-content',
};
const CONTENT_WIDTH_BOX: React.CSSProperties = { width: 'auto', maxWidth: '100%', minWidth: 0 };
/** A value beside the offer of an expression: the row's room left of the offer, never narrower than a text field. */
const OFFER_BESIDE_VALUE_BOX: React.CSSProperties = { flex: '1 1 150px', width: 'auto', minWidth: '150px' };
/** The editor in a `content` box: never narrower than a free text field. */
const CONTENT_WIDTH_EDITOR: React.CSSProperties = { minWidth: '150px' };

export const ComponentMap = {
  string: LongStringField,
  number: Number,
  int: Number,
  float: Number,
  list: LongStringField,
  hash: LongStringField,
  binary: LongStringField,
  bool: BooleanField,
  boolean: BooleanField,
  date: DateField,
  richtext: RichTextField,
  file: FileField,
};

export type { IValueTabsLabels };

/** Why a field that takes templates offers none here: its context's catalogue has none of its type. */
export const NO_TEMPLATES_ON_OFFER = DEFAULT_REQRAFT_LABELS.templateField.noTemplatesOnOffer;

/** The width a form's value field grows from; it shrinks below it in a narrow row, its insert button kept at its end. */
export const VALUE_ROW_CONTROL_MIN_WIDTH_PX = 240;

/** The insert button's box: the height of its line, up to the height of a control of one line. */
const VALUE_BUTTON_LINE_STYLE: React.CSSProperties = { alignSelf: 'stretch', maxHeight: 40 };

/** The input's share of the value row: it grows into the row, and shrinks to fit a narrow one beside its button. */
const VALUE_ROW_CONTROL_STYLE: React.CSSProperties = {
  flex: `1 1 ${VALUE_ROW_CONTROL_MIN_WIDTH_PX}px`,
  minWidth: 0,
};

/** The keyboard a whole number or a number is typed on, on the Value tab. */
const TEXTABLE_INPUT_MODES: Record<string, 'numeric' | 'decimal'> = {
  int: 'numeric',
  integer: 'numeric',
  softint: 'numeric',
  number: 'decimal',
  float: 'decimal',
  softfloat: 'decimal',
  softnumber: 'decimal',
};

export const DEFAULT_VALUE_TABS_LABELS: IValueTabsLabels = DEFAULT_REQRAFT_LABELS.valueTabs;

/** A value the host keeps for reuse: saved from one field, offered in every field of its type. */
export interface ITemplateFieldSavedValue {
  id: string;
  label: string;
  description?: string;
  /** The type of the field it was saved from; it is offered in fields of that type. */
  type: string;
  value: unknown;
}

/**
 * SEAM (reqraft): values the host keeps for reuse. The field's `⋮` offers "Save this value", which hands the
 * value to the host (it asks for a name and keeps it), and "Use a saved value", which lists the values saved
 * for the field's type. The host owns the storage; the field only offers and takes them.
 */
export interface ITemplateFieldSavedValues {
  items: ITemplateFieldSavedValue[];
  onSave?: (value: unknown, type: string) => void;
  onRemove?: (id: string) => void;
  /** The menu's words, English where not given. */
  labels?: Partial<{ save: string; saveTooltip: string; use: string; remove: string }>;
}

/** A form host's saved values are the field's choices, not its menu's (see `savedValues` in the field). */
const NO_SAVED_VALUE_ITEMS: ITemplateFieldSavedValue[] = [];

/** SEAM (reqraft): the badge a template shows in the template picker - where it comes from, as the host knows. */
export type TTemplateBadge = (
  template: TReqoreDropdownItem
) => IReqoreButtonProps['badge'] | undefined;

/** A badge's words: its label, or the badge itself when it is a string or a number. */
const badgeText = (badge: unknown): string | undefined => {
  const label =
    badge !== null && typeof badge === 'object' && 'label' in badge ?
      (badge as { label?: unknown }).label
    : badge;
  return typeof label === 'string' || typeof label === 'number' ? String(label) : undefined;
};

export interface ITemplateDropdownSelectorProps extends IReqoreDropdownProps {
  onRemoveClick?: IReqoreButtonProps['onClick'];
  templateBadge?: TTemplateBadge;
  allowCustomValues?: boolean;
  hasOnlyAllowedValues?: boolean;
  templates?: IReqoreFormTemplates;
  value?: string;
  size?: IReqoreButtonProps['size'];
  /** Whether the field takes a record whole (`ITemplateTreeOptions.wholeRecords`). */
  wholeRecords?: boolean;
}

export type TCustomTemplateItems = (
  | (Omit<IReqoreButtonProps, 'onClick'> & {
      onClick?: (e?: React.MouseEvent<HTMLButtonElement>, removeTemplate?: () => void) => void;
    })
  | (IReqoreMenuDividerProps & { isDivider?: true })
)[];

/**
 * The `menuActions` seam: a collapsed section of menu items, dividers, nested
 * sections, or custom content — rendered with the popover's close callback so
 * an inline control can shut the menu after acting.
 */
export interface ITemplateMenuActions {
  label: string;
  icon?: IReqoreIconName;
  className?: string;
  items: (
    | IReqoreMenuItemProps
    | (IReqoreMenuDividerProps & { isDivider: true })
    | (ITemplateMenuActions & { isSection: true })
    | { isCustom: true; content: (closePopover?: () => void) => React.ReactNode }
  )[];
}

const renderMenuActionRows = (
  actions: ITemplateMenuActions,
  closePopover: (() => void) | undefined,
  size: IReqoreButtonProps['size']
): React.ReactNode =>
  actions.items.map((item, index) => {
    if ('isDivider' in item) {
      return <ReqoreMenuDivider key={index} {...item} />;
    }

    if ('isCustom' in item) {
      return <React.Fragment key={index}>{item.content(closePopover)}</React.Fragment>;
    }

    if ('isSection' in item) {
      return (
        <ReqoreMenuSection
          key={index}
          label={item.label}
          icon={item.icon}
          className={item.className}
          isCollapsed
          transparent
          size={size}
        >
          {renderMenuActionRows(item, closePopover, size)}
        </ReqoreMenuSection>
      );
    }

    // The menu hands its size to direct children only; rows inside a
    // section get it from here, or they render at the default size next to
    // rows that do not.
    return (
      <ReqoreMenuItem
        size={size}
        {...item}
        key={index}
        onClick={(event, itemId) => {
          item.onClick?.(event, itemId, closePopover);
          closePopover?.();
        }}
      />
    );
  });

// The `menuTrailingItems` rows: last in the menu, behind a divider. A direct
// child of `ReqoreMenu` for the same reason as `MenuActionsSection` below.
const MenuTrailingItems = memo(
  ({
    items,
    closePopover,
    size,
  }: {
    items: IReqoreMenuItemProps[];
    closePopover?: () => void;
    size?: IReqoreButtonProps['size'];
  }) => (
    <>
      <ReqoreMenuDivider size={size} />
      {items.map((item, index) => (
        <ReqoreMenuItem
          size={size}
          {...item}
          key={index}
          onClick={(event, itemId) => {
            item.onClick?.(event, itemId);
            closePopover?.();
          }}
        />
      ))}
    </>
  )
);

// A direct child of `ReqoreMenu`, like `CustomMenuItems`, so the menu hands it
// the popover's `closePopover` — a section does not pass it on to its rows.
const MenuActionsSection = memo(
  ({
    actions,
    closePopover,
    size,
    startExpanded,
    ...rest
  }: {
    actions: ITemplateMenuActions;
    closePopover?: () => void;
    size?: IReqoreButtonProps['size'];
    /** @see `loneSectionStartsExpanded` — the menu's only group opens itself. */
    startExpanded?: boolean;
  }) => (
    <ReqoreMenuSection
      label={actions.label}
      icon={actions.icon}
      isCollapsed={!startExpanded}
      transparent
      className='template-menu-actions'
      size={size}
      {...rest}
    >
      {renderMenuActionRows(actions, closePopover, size)}
    </ReqoreMenuSection>
  )
);

export const CustomMenuItems = memo(
  ({
    items,
    closePopover,
    setIsTemplate,
    setTemplateValue,
    startExpanded,
    ...rest
  }: {
    items: TCustomTemplateItems | undefined;
    closePopover?: () => void;
    setIsTemplate: React.Dispatch<React.SetStateAction<boolean>>;
    setTemplateValue: React.Dispatch<React.SetStateAction<string | null>>;
    /** @see `loneSectionStartsExpanded` — the menu's only group opens itself. */
    startExpanded?: boolean;
  }) => {
    const fieldWords = useReqraftLabels().templateField;
    return (
      <ReqoreMenuSection
        label={fieldWords.setCustomValue}
        isCollapsed={!startExpanded}
        transparent
        icon='Text'
        {...rest}
      >
        {items.map((menuItem, index) =>
          'isDivider' in menuItem ?
            <ReqoreMenuDivider key={index} {...menuItem} />
          : <ReqoreButton
              {...(rest as any)}
              {...menuItem}
              key={index}
              onClick={(e) => {
                (menuItem as any).onClick?.(e, () => {
                  setIsTemplate(false);
                  setTemplateValue(null);
                  closePopover?.();
                });
              }}
            />
        )}
      </ReqoreMenuSection>
    );
  }
);

export const TemplateDropdownSelector = memo(
  ({
    onItemSelect,
    onRemoveClick,
    items,
    templates,
    allowCustomValues,
    hasOnlyAllowedValues,
    value,
    size,
    templateBadge,
    wholeRecords,
    ...rest
  }: ITemplateDropdownSelectorProps) => {
    const fieldWords = useReqraftLabels().templateField;
    const listProps = useTemplatesListProps();
    /* The catalogue browsed: `TemplateBrowser` draws its descriptions at the hand-off to Reqore. */
    const browsed = useMemo(() => ({ items }) as IReqoreFormTemplates, [items]);

    // One resolver for every surface that names a reference — the picker chip
    // here, the read-only tag, and the compact row's expression summary. The
    // row and this editor must agree: a reference that reads as its path when
    // the row is closed cannot read as `$data:{…}` the moment it is opened.
    const resolved = describeTemplateReference(templates, value);
    const template = resolved.item;
    const label = resolved.label || rest.label || fieldWords.selectTemplate;
    const leftIconProps = useMemo(
      (): IReqoreButtonProps['leftIconProps'] => ({
        image: template?.metadata?.image,
        icon: 'ExchangeDollarLine',
      }),
      [template]
    );
    // SEAM (reqraft): where the template comes from (the IDE: the app action that captures it), as the
    // host says, beside its name
    const badge = template && templateBadge ? templateBadge(template) : undefined;

    return (
      <ReqoreControlGroup vertical fluid>
        {hasOnlyAllowedValues && (
          <ReqoreMessage intent='warning' size='small' opaque={false}>
            {fieldWords.allowedValuesWarning}
          </ReqoreMessage>
        )}
        <ReqoreControlGroup stack>
          <TemplateBrowser
            className='template-selector'
            customTheme={listProps.listCustomTheme}
            minimal
            compact
            onItemSelect={onItemSelect}
            templates={browsed}
            wholeRecords={wholeRecords}
            focusFilter
            label={label}
            leftIconProps={leftIconProps}
            badge={badge}
            caretPosition='right'
            size={size}
            {...listProps}
          />
          {allowCustomValues || value ?
            <ReqoreButton
              customTheme={listProps.listCustomTheme}
              fixed
              icon='CloseLine'
              tooltip={fieldWords.removeTemplateValue}
              minimal
              className='template-remove'
              compact
              size={size}
              onClick={onRemoveClick}
            />
          : null}
        </ReqoreControlGroup>
      </ReqoreControlGroup>
    );
  }
);

/**
 * `ui_type`s whose OWN editor renders templates as chips inline.
 *
 * For these the template SELECTOR must not take over: it replaces a control the
 * author can type in with one they can only pick from. A Qorus test assertion's
 * `Value` is the case this was written for — the IDE's own `auto.tsx` already
 * renders it as template rich text (type freely, references become chips), and
 * the same field reached through this form engine offered a dropdown and no way
 * to type at all.
 *
 * `richtext` is reqraft's own; a consumer adds its types through the
 * `templateAwareUiTypes` prop, exactly as it adds `rendererOnlyUiTypes`.
 */
export const BuiltInTemplateAwareUiTypes = ['richtext'];

export const isTemplateAwareUiType = (uiType?: string, extra?: string[]): boolean =>
  !!uiType && [...BuiltInTemplateAwareUiTypes, ...(extra ?? [])].includes(uiType);

/**
 * One entry of the "set a value of this type" menu an untyped field offers.
 *
 * `onClick` is typed by what the caller actually invokes it with — the chosen
 * value and a reset callback — rather than as `Function`, which accepts a class
 * declaration as readily as a handler and gives no help at the call site.
 */
interface IUntypedFieldMenuItem {
  label?: unknown;
  description?: unknown;
  isDivider?: boolean;
  onClick?: (value: unknown, reset: () => void) => void;
}

const TemplateFieldImpl = memo(
  ({
    rowMenu,
    value,
    name,
    onChange: reportChange,
    component: Comp = Auto,
    templates,
    interfaceContext, // eslint-disable-line @typescript-eslint/no-unused-vars
    allowTemplates = true,
    allowFunctions,
    allowTextExpressions,
    valueTabs,
    valueTabsLabels,
    templateLabel,
    templateTooltip,
    expressionModeLabels,
    textWidth = 'field',
    savedValues: savedValuesProp,
    templateBadge,
    extraActions,
    componentOverrides,
    allowCustomValues = true,
    filterTemplatesByType = true,
    filterTemplatesFunc,
    componentFromType,
    isFunction,
    isDefaultFunction,
    isDefaultTemplate,
    returnType,
    level,
    className,
    menuItems,
    menuActions,
    menuTrailingItems,
    reorder,
    label,
    valueLabelSchema,
    expandFirstRequired,
    onSubFormAttentionChange,
    hideTypePicker,
    multilineText,
    ...rest
  }: ITemplateFieldProps & { rowMenu?: IRowMenuRegistration }) => {
    /* The caller's field component takes these; nothing else TemplateField draws does (see the
       props). Memoised so a field component that is memoised keeps its props stable. */
    const fieldComponentProps = useMemo(
      () => ({
        valueLabelSchema,
        expandFirstRequired,
        onSubFormAttentionChange,
        hideTypePicker,
        multilineText,
      }),
      [
        valueLabelSchema,
        expandFirstRequired,
        onSubFormAttentionChange,
        hideTypePicker,
        multilineText,
      ]
    );
    const fieldLabels = useReqraftLabels();
    const templatesListProps = useTemplatesListProps();
    // a destructive control's look, the same wherever reqraft draws one (`useDestructiveButtonProps`)
    const destructive = useDestructiveButtonProps();
    const fieldWords = fieldLabels.templateField;
    const qorusTypes = useQorusTypes();
    const functions = useExpressions({
      allow: !!allowFunctions,
      expressionsUrl: rest.expressions_url,
      extraExpressions: rest.expressions,
    });
    const type = rest.ui_type || rest.type || rest.defaultType;

    /* The type an EXPRESSION must return, and is stored with, is a DATA type.
       `type` above deliberately prefers `ui_type`, because that is what decides
       which editor to render — but a ui_type says how a value is EDITED, not
       what it is. The IDE's reference fields carry `ui_type: 'test-reference'`
       (a rich-text editor that turns `$.` paths into chips), and feeding that
       to the expression builder asked it for an expression RETURNING
       `test-reference`: no expression returns one, so every choice was refused
       with *"the expected return type is test-reference"*, and the ui_type was
       then stored on the saved expression as its declared type.

       The declared data type is the constraint; the ui_type is only a fallback
       for a field that declares no type at all. */
    const expressionDataType = rest.type || rest.defaultType || rest.ui_type;

    const filteredTemplates = useMemo<IReqoreFormTemplates>(():
      IReqoreFormTemplates | undefined => {
      if (!allowTemplates) {
        return undefined;
      }

      let result: IReqoreFormTemplates = templates;

      if (filterTemplatesByType) {
        result = templatesFilterFunc(
          templates,
          type,
          !!rest.arg_schema,
          qorusTypes.value,
          rest.base_type
        );
      }

      if (filterTemplatesFunc) {
        result = filterTemplatesFunc(result);
      }

      /* A lone category is opened, once, HERE — where this control resolves the
         templates every one of its pickers then reads: the "Select template"
         dropdown, the in-editor `$` list, the numeric field's focus dropdown and
         the expression builder's argument picker. Applying it per picker meant
         each new one had to remember, and the ones that forgot made the author
         click through a header naming the only category on offer to reach the
         only values on offer.

         LAST, after both filters. `filterTemplatesFunc` is given the grouped
         shape on purpose — the Qog expression builder filters top-level items by
         `metadata.dataRole`, which is a property of the CATEGORY — so flattening
         before it would hand it values and quietly change what it keeps. This
         only changes what is finally shown. */
      return { ...result, items: templateItemsToShow(result?.items) };
    }, [
      JSON.stringify(templates),
      type,
      allowTemplates,
      filterTemplatesByType,
      JSON.stringify(rest.arg_schema),
      filterTemplatesFunc,
      qorusTypes.value,
      rest.base_type,
    ]);
    /* Where each template comes from, as the host says (`templateBadge`): the template picker showed it beside
       the template held, and the lists of templates the value's text and an expression's text open show it in
       the template's row - a text field's templates are picked there, not on a tab of their own. */
    const sourceOfTemplate = useMemo(
      () =>
        templateBadge ?
          (template: unknown) => badgeText(templateBadge(template as TReqoreDropdownItem))
        : undefined,
      [templateBadge]
    );
    const listedTemplates = useMemo(
      () => withTemplateSources(filteredTemplates, sourceOfTemplate),
      [filteredTemplates, sourceOfTemplate]
    );
    const listedCatalogue = useMemo(
      () => withTemplateSources(templates, sourceOfTemplate),
      [templates, sourceOfTemplate]
    );

    // An `any`-typed field has no editor of its own until a concrete type is
    // chosen, so it opened on the TYPE PICKER: before an author could say what
    // they meant, they had to answer a question about storage — "is this a Text
    // or a Number?" — that they often cannot answer, because the value they
    // want is a reference to something else whose type is not theirs to pick.
    //
    // So an untyped field that accepts templates now opens on the template
    // selector, which is the answer most of them want, and "Set custom value"
    // in the ⋮ menu is the way to a literal of a chosen type. That is the
    // reverse of the old default, and it is the right way round: choosing a
    // template is picking from a list, choosing a literal is a decision.
    //
    // Only while the field is EMPTY. A field already holding a literal must
    // open showing that literal — flipping to the template view would hide a
    // value the author put there and make it look lost.
    //
    // A field that may hold a custom value opens there whether or not templates
    // are on offer, and whether or not they have ARRIVED: template mode gives it
    // a typable editor, which offers the list once there is one. Waiting for the
    // list decided the landing from data that is async — on a cold load the
    // type-filtered list did not exist at mount, so the field fell to the type
    // picker and stayed there. A pick-only field (no custom values) is in
    // template mode regardless, by the `!allowCustomValues` term.
    const typeIsAnyLike = isUntypedOptionType(type);
    /* a field of any type or a hash takes a record whole: a record and a Qog state's data are offered whole as well
       as opened; a scalar field's are only opened */
    const takesRecords =
      typeIsAnyLike ||
      qorusTypeTakesRecords(qorusTypes.value, type, rest.base_type as string | undefined);
    /* An EMPTY field, for the purpose of offering the template selector.
   
       `null` is deliberately not empty. It is the DPQL null literal — a value
       an author writes to say "this is nothing", and the only way to assert
       that a call returned no value. Counted as emptiness here, an argument
       holding it was treated as a field the author had just cleared: with a
       type of `any` and templates on offer, the selector-restore effect below
       flipped the field into template mode with a null template value, and
       that reported the field as cleared — so writing `null` in the Text tab
       and switching to Visual silently erased it, leaving `{type: "any"}` in
       the draft and the message "Value for argument 1 ("any") is invalid:
       Value is empty".
   
       `undefined` is the cleared state; `null` is a value. Same rule as
       `expressions/argumentPresence`, which states it canonically. */
    const isEmptyValue = value === undefined || value === '';
    const hasTemplatesOnOffer = !!size(filteredTemplates?.items);
    /* The field's own editor already renders templates inline, so the selector
       is not merely unnecessary here — it is a downgrade, swapping a typable
       control for a pick-only one. Derived rather than folded into the state
       below so every `setIsTemplate` path keeps working untouched; they simply
       stop having anything to say for these fields. */
    const editorHandlesTemplates =
      !!allowTemplates && isTemplateAwareUiType(type as string, (rest as any).templateAwareUiTypes);

    const hasOnlyAllowedValues = useMemo(
      () => !!size(rest.allowed_values) && !rest.allowed_values_creatable,
      [rest.allowed_values, rest.allowed_values_creatable]
    );

    /** Where this field lands when it is empty: an untyped one in template mode — see above. */
    const emptyLandsOnTemplates =
      typeIsAnyLike && (hasTemplatesOnOffer || (!!allowCustomValues && !hasOnlyAllowedValues));
    const opensOnTemplates = isEmptyValue && emptyLandsOnTemplates;
    /* An untyped field holding null is written in the same text field, as `null`: the editor an untyped
       field otherwise falls to drew null as an empty box, the same as a field holding nothing, so the
       author could not tell the two apart. */
    const nullWrittenAsText =
      value === null && typeIsAnyLike && !!allowCustomValues && !hasOnlyAllowedValues;

    /* The views a value is shown in (no tabs: the last rows of the field's list move between them): the one input
       (`value`), a template as its chip (`template`) where the field's own control cannot show one (fixed choices,
       a date, binary data), and an expression as text or built (`expression`, `visual`) where the field takes expressions written
       as text. See `selectTab`. */
    const valueTabIsText = isWrittenAsText(type as string) && !hasOnlyAllowedValues;
    const tabsKind: 'full' | 'template' | undefined =
      !valueTabs || !allowTemplates || editorHandlesTemplates || rest.arg_schema ? undefined
      : allowFunctions && allowTextExpressions && !hasOnlyAllowedValues ? 'full'
      : 'template';
    /* Whether a template is shown as its chip (the `template` view): where the field's own control (fixed choices,
       binary data, a date) takes no templates. Where the field is the one input, the input takes the template as a chip. */
    const offersTemplateTab = !!tabsKind && !valueTabIsText;
    /** The value is an expression (its AST), as the host says. */
    const valueIsExpression =
      !!(isFunction || isDefaultFunction) && value !== null && typeof value === 'object';
    /** An expression that is nothing but one template (`value($record:{pos})`, as a host may hold a reference to
     *  a field): the Value tab shows it as that template, where it can show no other expression. */
    const expressionTemplate = valueIsExpression ? templateOfExpression(value) : undefined;
    /** Whether this field is a condition option (`metadata.condition === true`). */
    const isConditionField = isConditionOption(rest);
    /** Where a saved value opens: an expression on Expression; an empty field whose schema defaults to
     *  expression on Expression; a template on Value where it is written as text, else on Template;
     *  anything else (including existing saved text) on Value unchanged. */
    const [tab, setTab] = useState<TValueTab>(() => {
      if (!tabsKind) return 'value';
      if (valueIsExpression) return tabsKind === 'full' ? 'expression' : 'value';
      if (isDefaultFunction && isEmptyValue && tabsKind === 'full') return 'expression';
      if (typeof value === 'string' && isValueTemplate(value) && offersTemplateTab) {
        return 'template';
      }
      return 'value';
    });
    const opensInExpressionText = tabsKind === 'full' && tab === 'expression' && !valueIsExpression;
    const tabsKindRef = useRef(tabsKind);
    tabsKindRef.current = tabsKind;
    /** What the Text view is seeded with when the value is not an expression yet; null outside it. */
    const [expressionSeed, setExpressionSeed] = useState<string | null>(
      opensInExpressionText ? expressionTextOfValue(value, { isCondition: isConditionField }) : null
    );
    /** Whether the current `expressionSeed` came from an explicit "Write as expression" click and should commit once parsed. */
    const [commitExpressionSeed, setCommitExpressionSeed] = useState(false);
    /* What the author wrote on the Expression tab that the field does not hold (it did not parse), and the value
       it was written over. The tab's editor goes when the tab is left; the next visit shows the text as it was
       written while the field still holds that value, not the value written out. */
    const expressionDraft = useRef<{ text: string; over: unknown } | null>(null);
    const valueRef = useRef(value);
    valueRef.current = value;
    /* What this field has sent its parent and not had back yet. The parent hands a value back as `value`, often
       late: it waits for a pause, or passes the value through a form of its own. The text a value is written in
       keeps a copy (`templateValue`), and a value coming back was copied into it and sent on as an edit. So the
       echo of an earlier edit, arriving while the next keys were typed, replaced them, and the text editor, which
       had had that edit back already, took it as a change from outside and put the caret at the end. (Only a text
       that starts with a reference was copied, so only such a text lost keys.) The echo of a value this field has
       replaced since is out of date and not copied; the echo of the latest one is (a template picked from the list
       reaches the text that way), as is any other value. See `EmittedValues`. */
    const sent = useEmittedValues<unknown>(isEqual);
    const onChange = useCallback(
      (...args: Parameters<NonNullable<typeof reportChange>>) => {
        // a value the parent holds already does not come back
        if (!isEqual(args[1], valueRef.current)) {
          sent.record(args[1]);
        }
        // passed on as given: a caller that says no type says none
        reportChange?.(...args);
      },
      [reportChange]
    );
    const handleExpressionDraft = useCallback((text: string | undefined) => {
      expressionDraft.current = text === undefined ? null : { text, over: valueRef.current };
    }, []);
    /** The draft the Expression tab's editor is given back on this visit; null when there is none. */
    const [expressionDraftText, setExpressionDraftText] = useState<string | null>(null);
    /** Whether the Expression tab was left with a draft (see the Value tab's note); read with the value it holds. */
    const [leftWithDraft, setLeftWithDraft] = useState(false);
    const hasExpressionDraft =
      leftWithDraft && !!expressionDraft.current && isEqual(expressionDraft.current.over, value);

    const [isTemplateState, setIsTemplate] = useState<boolean>(
      tabsKind ?
        tab === 'template' || (tab === 'value' && valueTabIsText)
      : (isDefaultTemplate ||
          isValueTemplate(value) ||
          !allowCustomValues ||
          opensOnTemplates ||
          nullWrittenAsText) &&
          !!allowTemplates
    );

    const isTemplate = editorHandlesTemplates ? false : isTemplateState;
    const [internalIsFunction, setInternalIsFunction] = useState<boolean>(
      tabsKind ? tab === 'expression' || tab === 'visual' : !!isDefaultFunction && !!allowFunctions
    );
    const [templateValue, setTemplateValue] = useState<string | null>(value);

    // Typed text that turned out to be an expression the author may accept.
    const [dpqlOffer, setDpqlOffer] = useState<{ text: string; expression: any } | null>(null);
    // The literal this field held before typed text switched it into
    // expression mode — kept so the switch is undoable, and so the editor
    // opens on the Text view the author was already writing in.
    const [expressionFromText, setExpressionFromText] = useState<string | null>(null);
    /* The view the expression editor (without value tabs) is on. It opens on Text; when it
       is mounted again - an expression removed in Visual and put back empty by its host, as a row rule's
       condition is - it opens where the author was, not back on Text. */
    const [expressionMode, setExpressionMode] = useState<TExpressionMode>('text');
    // Texts the author has said no to. Without this, dismissing an offer (or
    // undoing a switch) would re-detect the same text on the next render and
    // ask again forever.
    const declinedTexts = useRef<Set<string>>(new Set());
    /* What detection found for each text: the server's expression, and whether the text could stay a value of
       the field's type ('offer') or could not ('switch'). An undone switch is asked about again (see
       `undoExpressionFromText`), so the expression it would become is kept here. */
    const detectedTexts = useRef<Map<string, { expression: any; outcome: 'offer' | 'switch' }>>(
      new Map()
    );
    const detectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const probeDpql = useDpqlProbe();

    const effectiveIsFunction = isFunction || internalIsFunction;
    /** What opens the list of the field's input, for its insert button (`RichTextFormField`'s `openPickerRef`). */
    const openValuePicker = useRef<(() => void) | null>(null);
    /** Whether the control drawn on the value view keeps its own size (a group of radios): it says so itself. */
    const [controlKeepsItsSize, setControlKeepsItsSize] = useState(false);

    useWhyDidYouUpdate(`Template field ${name}`, {
      name,
      onChange,
      value,
      ...rest,
    });

    /* Whether the value the parent holds now is the echo of one this field has replaced since (see `sent`): asked
       once, as the value arrives, before the effects below copy it into the text. */
    const valueIsOutOfDate = useRef(false);
    useEffect(() => {
      valueIsOutOfDate.current = sent.isEcho(value) && sent.inFlight;
    }, [JSON.stringify(value)]);

    useEffect(() => {
      // the echo of a value replaced since: the text holds what was typed after it
      if (valueIsOutOfDate.current) {
        return;
      }
      if (isTemplate && isValueTemplate(value)) {
        setTemplateValue(value);
      }
      /* Emptied from outside the editor - the card's "Clear value", an undo, a host's reset - the text the
         value is written in is emptied too. It kept its own copy, so a cleared value went on showing what it
         had held ("Clear value" had no effect). The editor's own emptying sets this already. */
      if (isEmptyValue && templateValue) {
        setTemplateValue(null);
      }
    }, [JSON.stringify(value)]);

    /* Clearing an untyped field returns it to the template selector, which is
       where mounting it empty already lands.

       The rule above that opens an `any`-like field on the template selector is
       a `useState` INITIALISER, so it only ever ran on mount. Clearing a value
       in place does not remount anything, so the field fell through to the TYPE
       picker and demanded `string`/`int`/`hash` before it would let the author
       name a value they had already captured -- the very question that rule
       exists to stop asking. Reloading the page fixed it, which is the tell:
       same field, same empty value, different landing, because only one of the
       two paths ran the rule.

       Watched as a TRANSITION from a value to no value, not as "the value is
       empty": an author who picks `Set custom value` on an empty field is
       asking for the type picker, and re-asserting the template view on every
       render while the field sat empty would take it away again immediately. */
    const hadValue = useRef(!isEmptyValue);
    /* A clear is REMEMBERED rather than acted on in the same render.

       While the field holds a value its resolved type is that VALUE's type — a
       reference reads as `test-reference`, not `auto` — and clearing reverts it
       to the schema's `auto` one render LATER than the value empties. Acting
       only on the transition therefore ran while `typeIsAnyLike` was still
       false and did nothing, and by the time the type settled the transition
       had passed. Measured in the live IDE at the moment of the clear:
       `{ wasCleared: true, typeIsAnyLike: false, type: "test-reference",
       hasTemplatesOnOffer: true }`, then `typeIsAnyLike: true` on the very next
       render with `wasCleared` already false. */
    const restoreSelectorWhenSettled = useRef(false);
    /** Set by the template control's own `×`, which is an author saying "not a
     *  template" — that clear must not be answered with the selector again. */
    const suppressSelectorRestore = useRef(false);

    useEffect(() => {
      if (hadValue.current && isEmptyValue) {
        restoreSelectorWhenSettled.current = !suppressSelectorRestore.current;
        suppressSelectorRestore.current = false;
      }
      if (!isEmptyValue) {
        // A value arrived: whatever the author did, they are not sitting on an
        // empty field waiting to be offered the list.
        restoreSelectorWhenSettled.current = false;
      }
      hadValue.current = !isEmptyValue;

      if (
        restoreSelectorWhenSettled.current &&
        opensOnTemplates &&
        allowTemplates &&
        !effectiveIsFunction &&
        // the echo of the field's own emptying, come back after something was typed again: that text stays
        !(valueIsOutOfDate.current && templateValue)
      ) {
        restoreSelectorWhenSettled.current = false;
        setTemplateValue(null);
        setIsTemplate(true);
      }
    }, [isEmptyValue, opensOnTemplates, allowTemplates, effectiveIsFunction]);

    // When the parent's inline type selector switches an open field to a
    // concrete type (either clearing or losslessly converting the value), leave
    // legacy template mode just as "Set custom value" used to.
    const prevTypeRef = useRef(type);
    useEffect(() => {
      const changed = prevTypeRef.current !== type;
      prevTypeRef.current = type;
      if (changed && isTemplate && !typeIsAnyLike && (isEmptyValue || !isValueTemplate(value))) {
        setIsTemplate(false);
        setTemplateValue(null);
      }
    }, [type, isTemplate, typeIsAnyLike, isEmptyValue, value]);

    useEffect(() => {
      if (allowCustomValues && isTemplate && value && !isValueTemplate(value)) {
        setIsTemplate(false);
      }
    }, [allowCustomValues]);

    // null arriving later (written in the Text tab, say) is written in the text field too - see above
    useEffect(() => {
      if (!isTemplate && nullWrittenAsText && allowTemplates) {
        setTemplateValue(null);
        setIsTemplate(true);
      }
    }, [nullWrittenAsText, allowTemplates]);

    useEffect(() => {
      // the echo of a value replaced since is no value to switch to
      if (valueIsOutOfDate.current) {
        return;
      }
      // a template on the Expression tab stays there: it is the expression editor's to show
      if (
        !isTemplate &&
        isValueTemplate(value) &&
        allowTemplates &&
        !(tabsKind && internalIsFunction)
      ) {
        // In auto mode, leave user-typed dollar-strings alone ('$foo: hello'
        // passes the loose check) — but a string that IS one well-formed token
        // ($data:{…}, $config:item) must still flip into template mode, or an
        // arg whose value hydrates after mount is stuck rendering raw text.
        if (
          isUntypedOptionType(type) &&
          getTypeFromValue(value) === 'string' &&
          !isCompleteTemplateToken(value)
        ) {
          return;
        }

        // A template reference with an OPERATOR on it (`$local:count + 1`) is
        // an expression, not a template. The loose check above passes it —
        // it starts with `$` and has a colon — so without this every such
        // string was swallowed into template mode, where the arithmetic is
        // dead text and no affordance can reach it. A token standing alone
        // (`$local:count`, `$data:{1.field}`) has no operator and still
        // flips, which is the case template mode is for.
        if (!isCompleteTemplateToken(value) && mightBeDpqlExpression(value)) {
          return;
        }

        setIsTemplate(true);
        setTemplateValue(value);
      }
    }, [JSON.stringify(value), allowTemplates]);

    // When template key or template value change run the onChange function
    useUpdateEffect(() => {
      if (templateValue) {
        /* On the tabs this text is the Value or the Template tab's - a value, never an expression -
           whichever tab is open by the time it arrives: an edit sent as its field goes away (the tab
           switched straight after it) arrives on the next tab. */
        const asExpression = tabsKindRef.current ? false : effectiveIsFunction;
        /* A condition's Value view parses Yes/No, a finite number, or one complete template token.
           Refused text (comparisons, arbitrary text) is still reported to the form as text so form
           validation marks the field invalid until the author fixes it or switches to Expression. */
        if (
          isConditionField &&
          (templateSupportsCustomValues || (tabsKindRef.current && valueTabIsText))
        ) {
          const conditionRead = readConditionValueText(templateValue, type as string);
          onChange?.(
            name,
            conditionRead.ok ? conditionRead.value : templateValue,
            (conditionRead.ok ? conditionRead.type : type) as TQorusType,
            asExpression
          );
          return;
        }
        /* Read from the text where the field is written as text: a lone template takes its own
           type in an untyped field, a scalar's literal is that literal, other text is text. The Value
           tab's text is the value written as text too, even where the field takes no value of the
           author's own (an untyped field's templates are picked there). */
        if (templateSupportsCustomValues || (tabsKindRef.current && valueTabIsText)) {
          const read = templateTextValue(templateValue, type as string, filteredTemplates);
          onChange?.(name, read.value, read.type as TQorusType, asExpression);
          return;
        }
        onChange?.(name, templateValue, type as TQorusType, asExpression);
      }
    }, [JSON.stringify(templateValue)]);

    // an editor that takes templates into its own text has no template mode to switch to: "Use template"
    // there emptied the field and showed nothing in its place
    const showTemplateToggle =
      allowCustomValues && allowTemplates && !rest.arg_schema && !editorHandlesTemplates;

    /* An UNTYPED field can be typed into as well as picked from.
    
       Template mode has a typable editor whenever the field's type can hold
       arbitrary text, and `any`/`auto` can — it is the type that has not been
       narrowed yet, not a type that excludes text. Restricting this to
       `string` meant an empty untyped field opened on template mode with no
       editor to offer, so it fell through to the pick-only "Select template"
       dropdown: a control that can only choose from a list, on exactly the
       fields where an author most often needs to write something the list
       cannot hold — a deeper walk, a literal, or an expression.
    
       Reported against a Qorus assertion's Expected Value, and it was never
       specific to that field: every empty untyped field with templates on
       offer got the same downgrade. The editor still offers the same templates
       on focus, so nothing is lost by being able to type as well. */
    /* And so can a scalar: a whole number, a number or a yes/no is written as text too.
       A template chosen into it is a chip in that text, not a pick-only
       control that holds the template and nothing else, so text can be written around it;
       what the field then holds is read from the text (writtenAsText). A date keeps its
       date control. */
    const templateSupportsCustomValues =
      allowCustomValues && isWrittenAsText(type as string) && !hasOnlyAllowedValues;
    const showTemplatesDropdown =
      allowTemplates && (!allowCustomValues || (isTemplate && !templateSupportsCustomValues));
    const hasOnlyExpressions = !allowCustomValues && !allowTemplates && allowFunctions;
    /** A date field with templates on offer: they are offered beside its date control. */
    const dateTakesTemplates =
      type === 'date' && !!allowTemplates && hasTemplatesOnOffer && !hasOnlyAllowedValues;
    // True when some input control renders besides the ⋮ menu. When nothing
    // does (an empty `any` field: custom values are disallowed and the value's
    // type is picked FROM the menu), the menu trigger is the field's only
    // affordance and gets a label — a bare ⋮ alone reads as a broken editor.
    const hasInputAffordance =
      (!isTemplate && allowCustomValues) ||
      (isTemplate && templateSupportsCustomValues) ||
      showTemplatesDropdown;

    const Component = componentFromType ? ComponentMap[type] : Comp;
    // Only a ComponentMap component gets `type`: it is ours and CONSUMES the
    // prop (the long-string field needs it to know whether it holds one line)
    // rather than spreading it onto the DOM. A caller-supplied `Comp` is someone
    // else's, which is why `type` was kept off this call in the first place.
    const componentTypeProp = componentFromType ? { type } : {};
    // A ComponentMap field is ours and spreads what it does not use onto the DOM.
    const callerComponentProps = componentFromType ? {} : fieldComponentProps;
    const fieldAriaLabel = rest['aria-label'] ?? label ?? rest.display_name ?? name;

    const handleTemplateFieldChange = useCallback(
      (_name: string, val: string) => {
        if (!val) {
          /* Emptying the text leaves the field where an empty field lands. For
             an untyped field that is THIS editor: switching to custom mode here
             mounted a different editor in its place, so deleting the last
             character lost the cursor. A field written as text (a whole number, a
             number, a yes/no) is the same: deleting the template in it left a
             different, empty editor in its place, and what was typed next went
             nowhere. */
          if (!((emptyLandsOnTemplates || templateSupportsCustomValues) && allowTemplates)) {
            setIsTemplate(false);
          }
          setTemplateValue(null);
          onChange(name, undefined);
        } else {
          setTemplateValue(val);
        }
      },
      [name, onChange, emptyLandsOnTemplates, templateSupportsCustomValues, allowTemplates]
    );

    const handleTemplateTextChange = useCallback(
      (val: unknown) => handleTemplateFieldChange(name, typeof val === 'string' ? val : ''),
      [handleTemplateFieldChange, name]
    );

    const handleSelectTemplateFromList = useCallback(
      // If the field has allowed values and supports templates, we do not want to overwrite the field type with the template type
      (item) => {
        // If the template type is richtext, we need to wrap the template value in the richtext template format
        // the template's type (`templateType`): a list's badge is its type's name
        const value =
          templateType(item) === 'richtext' ?
            ([
              {
                type: 'paragraph',
                /* The empty text nodes on either side are load-bearing. A
                     chip is an inline VOID: it holds no text of its own, so the
                     only places a cursor can go are the text nodes AROUND it.
                     Slate treats that as an invariant and repairs it during
                     normalisation, which runs on edits but NOT on a document
                     handed in whole as a controlled value — which is what this
                     is. Without them the picked template renders as a chip that
                     cannot be typed after, so it can never be extended by hand. */
                children: [
                  { text: '' },
                  {
                    children: [{ text: '' }],
                    label: item.label,
                    type: 'tag',
                    value: item.value,
                    metadata: item.metadata,
                  },
                  { text: '' },
                ],
              },
            ] as IReqoreRichTextEditorProps['value'])
          : item.value;

        onChange(
          name,
          value,
          hasOnlyAllowedValues ? (type as TQorusType) : (templateType(item) as TQorusType)
        );
      },
      [name, onChange]
    );

    /* Saving a value for reuse goes to the HOST, which keeps saved values and asks what to call this one. A
       host that draws this field itself passes `savedValues`; a form's host provides them to every form through
       `SavedValuesContext`, whose save this field offers only where its option allows saving (`allowSaving`).
       Those values are offered as the field's own choices (`showSavedValues`, see `AllowedValues`), so they are
       not listed in the menu a second time. */
    const savedValuesContext = useContext(SavedValuesContext);
    const savedValues = useMemo<ITemplateFieldSavedValues | undefined>(
      () =>
        savedValuesProp ??
        (rest.allowSaving && savedValuesContext?.saveValue ?
          {
            items: NO_SAVED_VALUE_ITEMS,
            onSave: (saved, savedType) =>
              savedValuesContext.saveValue?.({ value: saved, type: savedType }),
            labels: savedValuesContext.saveLabel ? { save: savedValuesContext.saveLabel } : undefined,
          }
        : undefined),
      [savedValuesProp, savedValuesContext, rest.allowSaving]
    );

    /* A template chosen beside a date control is the value at once, IN the template control: handed to
       the form while the field was still drawing its date control, the reference reached the date
       picker first, which threw on it ("Invalid ISO 8601 date time string"). */
    const handleSelectDateTemplate = useCallback((item: { value?: unknown }) => {
      if (typeof item?.value !== 'string') return;
      setIsTemplate(true);
      setTemplateValue(item.value);
    }, []);

    const handleRemoveTemplateClick = useCallback(() => {
      /* This is the `×` ON the template control, and it means "I do not want a
         template here" — on a field whose menu offers no `Set custom value` it
         is the ONLY way to reach a literal. So it still drops to the custom
         value editor, and it tells the empty-field rule below to keep its hands
         off this particular clear: that rule watches the value going away, and
         this handler clears the value too, so without the flag it would send
         the author straight back to the selector they just dismissed. */
      if (allowCustomValues) {
        suppressSelectorRestore.current = true;
        setIsTemplate(false);
      }

      setTemplateValue(null);
      onChange?.(name, undefined);
    }, [allowCustomValues, name, onChange]);

    const handleSelectFunctionChange = useCallback(() => {
      setInternalIsFunction(true);
      setIsTemplate(false);
      setTemplateValue(null);

      let firstArg: IExpression;

      if (type !== 'bool' && value !== undefined && value !== rest.default_value) {
        firstArg = {
          type: type as TQorusType,
          value,
        };
      }

      onChange?.(
        name,
        {
          args: [firstArg],
        },
        undefined,
        true
      );
    }, [
      JSON.stringify(functions.expressions),
      JSON.stringify(qorusTypes.value),
      name,
      onChange,
      type,
      value,
    ]);

    /* Leaving template mode from the ⋮ — the counterpart of "Use template".
       Template mode's editor has no `×` of its own, so without this the author
       who switched to a template had no way back and no menu to ask with. */
    const handleUseCustomValueClick = useCallback(() => {
      setIsTemplate(false);
      /* A reference cannot stay in the custom editor: the field reads it as a
         template again and switches straight back. Anything else is text the
         author wrote, and it survives the switch. */
      if (isValueTemplate(value as string) || isCompleteTemplateToken(templateValue)) {
        /* Only where the value is actually cleared. The flag is read by the
           "emptied" effect, which never runs when the text survives — setting
           it unconditionally left it armed to swallow the NEXT genuine clear's
           selector restore. */
        suppressSelectorRestore.current = true;
        setTemplateValue(null);
        onChange?.(name, undefined);
      }
    }, [name, onChange, value, templateValue]);

    /* One value, three views. Value → Expression writes the literal or template as
       expression text, emitting nothing until it is edited. Expression ↔ Visual is the editor's own toggle.
       Expression → Value converts only a literal or a lone template; any other expression stays, and the
       Value tab says it cannot show it and offers to replace it. Nothing is lost silently. */
    /** Reads the Expression tab's text typed and not yet read (see `ExpressionField.flushRef`). */
    const expressionFlush = useRef<(() => Promise<IExpression | undefined>) | null>(null);

    const selectTab = useCallback(
      async (next: TValueTab, opts?: { commitSeed?: boolean }) => {
        if (next === tab) return;
        /* What was just typed on the Expression tab is read before the tab goes, and is the expression the
           field now holds; it was lost with the editor when the tab was left before it was read. */
        const flushed = tab === 'expression' ? await expressionFlush.current?.() : undefined;
        // left with text that did not parse: the Value tab says the field keeps its value
        setLeftWithDraft(tab === 'expression' && !flushed && !!expressionDraft.current);
        const envelope =
          flushed ?? (valueIsExpression ? { is_expression: true, value } : undefined);
        if (next === 'value' || next === 'template') {
          if (envelope) {
            const template = loneTemplateOf(envelope);
            const literal = template === undefined ? loneValueOf(envelope) : undefined;
            if (template !== undefined) {
              setTemplateValue(template);
              onChange?.(name, template, type as TQorusType, false);
            } else if (literal !== undefined) {
              setTemplateValue(valueTextOf(literal.value, type as string) || null);
              onChange?.(name, literal.value, type as TQorusType, false);
            }
          }
          setCommitExpressionSeed(false);
          setInternalIsFunction(false);
          setExpressionFromText(null);
          setIsTemplate(next === 'template' || valueTabIsText);
        } else {
          /* The seed is the value written as text while it is not an expression yet. On a condition
             field where invalid text was typed in Value (and intentionally not emitted), carry that
             typed text into the Expression view so switching keeps what the user wrote. */
          const seedSource =
            isConditionField && typeof templateValue === 'string' && templateValue.trim() !== ''
              ? templateValue
              : value;
          setExpressionSeed(
            !flushed && !valueIsExpression
              ? expressionTextOfValue(seedSource, { isCondition: isConditionField })
              : null
          );
          setCommitExpressionSeed(next === 'expression' && !!opts?.commitSeed && !flushed && !valueIsExpression);
          // the text written there that did not parse, while the field still holds what it was written over
          const draft = expressionDraft.current;
          const keepsDraft = !flushed && !!draft && isEqual(draft.over, value);
          if (!keepsDraft) expressionDraft.current = null;
          setExpressionDraftText(keepsDraft ? draft.text : null);
          setInternalIsFunction(true);
        }
        setTab(next);
      },
      [tab, valueIsExpression, value, name, onChange, type, valueTabIsText, isConditionField, templateValue]
    );

    /** Replace what a tab cannot show with an empty value of its own kind. */
    const replaceWithAValue = useCallback(() => {
      setInternalIsFunction(false);
      setTemplateValue(null);
      setExpressionSeed(null);
      onChange?.(name, undefined, type as TQorusType, false);
    }, [name, onChange, type]);

    /* A saved value is the value at once, shown where its kind is: a template on the Value tab where the
       field is written as text, else on the Template tab; any other value on the Value tab - or, without
       tabs, in template mode for a template. */
    const takeSavedValue = useCallback(
      (saved: unknown) => {
        const isSavedTemplate = typeof saved === 'string' && isValueTemplate(saved);
        setExpressionFromText(null);
        setTemplateValue(typeof saved === 'string' ? saved : null);
        if (tabsKindRef.current) {
          const next: TValueTab = isSavedTemplate && !valueTabIsText ? 'template' : 'value';
          // a saved value is never an expression: it opens on Value, or a template on Template
          setExpressionSeed(null);
          setInternalIsFunction(false);
          setIsTemplate(next === 'template' || (next === 'value' && valueTabIsText));
          setTab(next);
        } else {
          setExpressionSeed(null);
          setInternalIsFunction(false);
          setIsTemplate(isSavedTemplate && !!allowTemplates);
        }
        onChange?.(name, saved, type as TQorusType, false);
      },
      [name, onChange, type, valueTabIsText, allowTemplates]
    );

    // the values saved for this field's type, and whether this value can be saved
    const savedWords = { ...fieldLabels.savedValues, ...savedValues?.labels };
    const savedForType = useMemo(
      () => (savedValues?.items ?? []).filter((item) => item.type === type),
      [savedValues?.items, type]
    );
    const editable = !rest.readonly && !rest.readOnly && !rest.disabled;
    const canSaveValue =
      !!savedValues?.onSave &&
      editable &&
      type !== 'bool' &&
      type !== 'boolean' &&
      !hasOnlyAllowedValues &&
      !valueIsExpression &&
      !isEmptyValue &&
      value !== null;
    const canUseSavedValue = editable && savedForType.length > 0;
    const savedValueItems = [
      ...(canSaveValue ?
        [
          {
            label: savedWords.save,
            icon: 'SaveLine' as const,
            tooltip: savedWords.saveTooltip,
            className: 'save-value',
            onClick: () => savedValues!.onSave!(value, type as string),
          },
        ]
      : []),
      ...(canUseSavedValue ?
        [
          {
            label: savedWords.use,
            icon: 'HistoryLine' as const,
            className: 'use-saved-value',
            items: savedForType.map((item) => ({
              label: item.label,
              description: item.description,
              className: 'saved-value',
              onClick: () => takeSavedValue(item.value),
              ...(savedValues?.onRemove ?
                {
                  rightAction: {
                    icon: 'DeleteBinLine' as const,
                    ...destructive,
                    minimal: true,
                    className: 'saved-value-remove',
                    tooltip: savedWords.remove,
                    onClick: (event: React.MouseEvent<HTMLElement>) => {
                      event.stopPropagation();
                      savedValues.onRemove!(item.id);
                    },
                  },
                }
              : {}),
            })),
          },
        ]
      : []),
    ];

    const handleTemplateToggleClick = useCallback(() => {
      setInternalIsFunction(false);
      onChange(name, undefined, undefined, false);
      setTemplateValue(null);
      setIsTemplate(true);
    }, [onChange, name]);

    const handleExpressionChange = useCallback(
      (expressionValue: IExpression | undefined, remove: boolean) => {
        if (remove) {
          setInternalIsFunction(false);
          setExpressionSeed(null);
          // The expression is gone, so there is no longer a switch to undo.
          setExpressionFromText(null);
        }
        /* On the Expression tab a lone template is kept as the expression the server parses it into,
           template(...): the option takes expressions. A template-only option has no
           Expression tab and keeps the bare template. A lone value (12, true) is that value, the field's own
           shape (see `loneValueOf`). */
        const onTabs = !!tabsKindRef.current;
        const literal = remove || !onTabs ? undefined : loneValueOf(expressionValue);
        if (literal !== undefined) {
          setExpressionSeed(expressionSeedOf(literal.value));
          onChange(name, literal.value, type as TQorusType, false);
          return;
        }
        onChange(name, expressionValue?.value, expressionDataType as TQorusType, !remove);
      },
      [name, onChange, expressionDataType, value, type]
    );

    // ─── Text typed into a plain field that is really a DPQL expression ───
    //
    // A field that accepts expressions still gets DPQL TYPED into it, in the
    // ordinary editor, by an author who never opened the expression view.
    // What happens then depends on the field's own type, and the asymmetry is
    // deliberate: text that could stand as a literal here is only ever
    // OFFERED, because silently rewriting the string `a + b` into a
    // concatenation would destroy a value the author meant. Text that could
    // NOT be a literal here was already an error the moment it was typed, so
    // switching costs nothing and explains the error.
    //
    // The server decides whether the text is an expression at all — see
    // `helpers/dpqlDetection` for why a successful parse alone means nothing.
    const validationField = useMemo(
      () => ({
        validation_regex: rest.validation_regex,
        validation_regex_desc: rest.validation_regex_desc,
        example_value: rest.example_value,
        has_to_be_valid_identifier: rest.has_to_be_valid_identifier,
        has_to_have_value: rest.has_to_have_value,
        rules: rest.rules,
        arg_schema: rest.arg_schema,
        metadata: rest.metadata,
      }),
      [
        rest.validation_regex,
        rest.validation_regex_desc,
        JSON.stringify(rest.example_value),
        rest.has_to_be_valid_identifier,
        rest.has_to_have_value,
        JSON.stringify(rest.rules),
        JSON.stringify(rest.arg_schema),
        JSON.stringify(rest.metadata),
      ]
    );

    const enterExpressionFromText = useCallback(
      (text: string, expression: any) => {
        setDpqlOffer(null);
        setExpressionFromText(text);
        /* The value is an expression now, and the Text view shows it. A seed left from an earlier visit to
           the Expression tab - the value as it was then - was shown in its place, and leaving the tab saved
           it: what had just been typed was lost. */
        setExpressionSeed(null);
        setInternalIsFunction(true);
        setIsTemplate(false);
        setTemplateValue(null);
        // the Value tab never holds an expression: detected, it moves to the Expression tab, with an undo
        if (tabsKindRef.current === 'full') setTab('expression');
        // `dpql/parse` answers with the field-ready envelope
        // (`{is_expression, value}`); this field stores the inner AST and
        // signals the flag through `onChange`'s fourth argument, exactly as
        // `handleExpressionChange` does.
        onChange?.(name, expression?.value ?? expression, expressionDataType as TQorusType, true);
      },
      [name, onChange, expressionDataType]
    );

    const undoExpressionFromText = useCallback(() => {
      if (expressionFromText === null) {
        return;
      }

      declinedTexts.current.add(expressionFromText);
      setInternalIsFunction(false);
      if (tabsKind) {
        setTab('value');
        setIsTemplate(valueTabIsText);
      }
      setExpressionFromText(null);
      onChange?.(name, expressionFromText, type as TQorusType, false);
      /* Text that cannot be a value of the field's type (`12 + 2` in a whole number) is not a value it can
         keep: put back, it is a value the field refuses. It is offered again as an expression, beside that
         refusal, so the way back is in sight; text that can be a value is kept as one
         (FormEngine · Expression Typed On Value Switches With Undo). */
      const detected = detectedTexts.current.get(expressionFromText);
      if (detected?.outcome === 'switch') {
        setDpqlOffer({ text: expressionFromText, expression: detected.expression });
      }
    }, [expressionFromText, name, onChange, type, isConditionField, tabsKind, valueTabIsText]);

    const declineDpqlOffer = useCallback(() => {
      if (dpqlOffer) {
        declinedTexts.current.add(dpqlOffer.text);
      }

      setDpqlOffer(null);
    }, [dpqlOffer]);

    const acceptDpqlOffer = useCallback(() => {
      if (dpqlOffer) {
        enterExpressionFromText(dpqlOffer.text, dpqlOffer.expression);
      }
    }, [dpqlOffer, enterExpressionFromText]);

    /* The offer of an expression detected in text the field keeps, beside the field, in every layout: on the
       Value tab of a form's tabs too, where it is how an undone switch's text is made an expression again. */
    const dpqlOfferPrompt =
      dpqlOffer ?
        <ReqoreControlGroup fixed stack size={rest.size}>
          <ReqoreButton
            compact
            icon='Functions'
            intent='info'
            className='dpql-detected-offer'
            tooltip={fieldWords.expressionOffer(dpqlOffer.text)}
            onClick={acceptDpqlOffer}
          >
            {fieldWords.useAsExpression}
          </ReqoreButton>
          <ReqoreButton
            compact
            icon='CloseLine'
            intent='info'
            className='dpql-detected-dismiss'
            tooltip={fieldWords.keepAsPlainText}
            onClick={declineDpqlOffer}
          />
        </ReqoreControlGroup>
      : null;

    /* The offer beside the field it is of, to its right, and under it only where the row has no room for both: under
       it, with the field's message under that, an offer was one more line to read before the value. */
    const withOfferBeside = (field: React.ReactNode) =>
      dpqlOfferPrompt ?
        <ReqoreControlGroup fluid wrap gapSize='small' verticalAlign='flex-start' className='dpql-offer-beside'>
          {field}
          {dpqlOfferPrompt}
        </ReqoreControlGroup>
      : field;

    // Detection only runs on a field that could hold an expression and is
    // currently showing a plain editor — never on a read-only field, a
    // fixed-value list, or one already in template or expression mode.
    const canDetectDpql =
      !!allowFunctions &&
      !!allowTextExpressions &&
      !effectiveIsFunction &&
      /* the template editor is text too: an expression written around a template is detected there; and a
         form's Value tab written as text takes any text, whatever the field says of custom values (an untyped
         option's did, and an expression typed there was kept as text, offered as nothing). A condition field
         with value tabs already shows its own inline error and "Write as expression" button, so skip the
         delayed offer there rather than shifting the row and replacing the button 500 ms later. */
      !(isConditionField && tabsKind === 'full') &&
      (!isTemplate || templateSupportsCustomValues || (tabsKind === 'full' && valueTabIsText)) &&
      !hasOnlyAllowedValues &&
      !rest.readonly &&
      !rest.readOnly &&
      !rest.disabled;

    useEffect(() => {
      if (detectTimer.current) {
        clearTimeout(detectTimer.current);
        detectTimer.current = null;
      }

      /* A richtext field is still text. It hands its value back as a Slate
         DOCUMENT rather than a flattened string — deliberately, so a chosen
         reference cannot fuse with text typed beside it — and reading only
         `typeof value === 'string'` here silently switched detection off for
         every one of them the moment the field changed shape. A test
         assertion's Value is exactly that field, and `1 + 2` typed into it
         stopped being offered as an expression.

         `richtextToString` flattens a tag to its raw value, so a document
         holding only a chosen reference reads as `$.result` — no operator, so
         `mightBeDpqlExpression` rejects it below and the server is never
         asked. */
      const text =
        isConditionField && typeof templateValue === 'string' && templateValue.trim() !== ''
          ? templateValue
          : typeof value === 'string'
            ? value
            : Array.isArray(value)
              ? richtextToString(value as never)
              : undefined;

      if (text && canDetectDpql && declinedTexts.current.has(text)) {
        // asked about already: an offer made for this very text (an undone switch's) stands, any other goes
        setDpqlOffer((offer) => (offer?.text === text ? offer : null));
        return undefined;
      }
      if (!canDetectDpql || !text || !mightBeDpqlExpression(text)) {
        setDpqlOffer(null);
        return undefined;
      }

      let cancelled = false;

      detectTimer.current = setTimeout(() => {
        detectTimer.current = null;

        void probeDpql(text)
          .then((parsed) => {
            if (cancelled) {
              return;
            }

            const outcome = classifyTypedText({ text, type, field: validationField, parsed });
            if (outcome !== 'none') {
              detectedTexts.current.set(text, { expression: parsed.expression, outcome });
            }

            /* An expression detected is offered, never switched to: the author chooses (text
               such as "@pos + @bezeichnung" became an expression without asking). Text that cannot be a value
               of the field's type is said to be one it refuses, beside the offer. */
            if (outcome !== 'none') {
              setDpqlOffer({ text, expression: parsed.expression });
            } else {
              setDpqlOffer(null);
            }
          })
          .catch(() => {
            // Detection is an offer of help, never a reason for a field to
            // break: an unreachable instance or a classifier that threw leaves
            // the author's text exactly where they put it.
            if (!cancelled) {
              setDpqlOffer(null);
            }
          });
      }, DPQL_DETECT_DEBOUNCE_MS);

      return () => {
        cancelled = true;

        if (detectTimer.current) {
          clearTimeout(detectTimer.current);
          detectTimer.current = null;
        }
      };
    }, [value, templateValue, isConditionField, canDetectDpql, type, validationField, probeDpql]);

    const canOfferExpression =
      allowFunctions && !hasOnlyAllowedValues && !rest.readonly && !internalIsFunction;
    const canOfferTemplate = showTemplateToggle && !isTemplate;
    /* The way back out, published on the same terms the field's own ⋮ draws it.
       A field inside a form ROW draws no menu of its own — it publishes into
       the row's — so leaving this out of the published list meant template mode
       was a one-way door on the surface most options are edited from. */
    const canOfferCustomValue = showTemplateToggle && isTemplate && templateSupportsCustomValues;

    const publishedItems = useMemo(
      () => [
        // on tabs, the menu keeps value actions only: the tabs are the mode switch
        ...(tabsKind ?
          []
        : [
            // a field whose only input is an expression draws its own way in (see `hasOnlyExpressions`)
            ...(canOfferExpression && !hasOnlyExpressions && !functions.loading ?
              [
                {
                  // in a condition field the label says what it is for; the value's tooltip would only repeat it
                  label:
                    isConditionOption(rest) ? fieldWords.writeCondition : fieldWords.useExpression,
                  icon: 'Functions' as const,
                  ...(isConditionOption(rest) ? {} : { tooltip: fieldWords.runFunction }),
                  onClick: handleSelectFunctionChange,
                },
              ]
            : []),
            ...(canOfferTemplate ?
              [
                {
                  label: templateLabel ?? fieldWords.useTemplate,
                  icon: 'MoneyDollarCircleLine' as const,
                  /* With no template on offer here - a context whose catalogue has none, or none of this
                     type - the way in leads to an empty list: it is shown, not taken, and says why
                     (a context can offer no templates or fields at all). */
                  ...(hasTemplatesOnOffer ?
                    { tooltip: templateTooltip ?? fieldWords.useTemplateTooltip }
                  : {
                      disabled: true,
                      description: fieldWords.noTemplatesOnOffer,
                      tooltip: fieldWords.noTemplatesOnOffer,
                    }),
                  onClick: handleTemplateToggleClick,
                },
              ]
            : []),
          ]),
        ...(canOfferCustomValue && !tabsKind ?
          [
            {
              label: fieldWords.useCustomValue,
              icon: 'EditLine' as const,
              tooltip: fieldWords.useCustomValueTooltip,
              onClick: handleUseCustomValueClick,
            },
          ]
        : []),
        /* The "set a value of this type" choices an untyped field offers.
           Dividers are dropped: they grouped items in a menu this field drew
           itself, and in the row's shared menu they would divide other
           people's. */
        ...((menuItems ?? []) as IUntypedFieldMenuItem[])
          .filter((item) => !('isDivider' in item))
          .map((item) => ({
            label: item.label as string,
            description: item.description as string | undefined,
            onClick: () =>
              item.onClick?.(undefined, () => {
                setIsTemplate(false);
                setTemplateValue(null);
              }),
          })),
        ...savedValueItems,
      ],
      [
        canOfferExpression,
        functions.loading,
        canOfferTemplate,
        hasTemplatesOnOffer,
        canOfferCustomValue,
        menuItems,
        handleSelectFunctionChange,
        handleTemplateToggleClick,
        handleUseCustomValueClick,
        // the saved values offered, and whether this value can be saved
        canSaveValue,
        value,
        savedForType,
        takeSavedValue,
        hasOnlyExpressions,
        fieldWords,
        templateLabel,
        templateTooltip,
      ]
    );

    /* Keyed on WHICH items are offered, never on the items: they carry
       handlers, so they are a new array every render and a row comparing them
       by value would loop. */
    const publishedKey = [
      canOfferExpression && !hasOnlyExpressions && !functions.loading ? 'expression' : '',
      canOfferTemplate ?
        `template${hasTemplatesOnOffer ? '' : '-none-on-offer'}:${templateLabel ?? ''}:${templateTooltip ?? ''}`
      : '',
      canOfferCustomValue ? 'custom-value' : '',
      canSaveValue ? 'save-value' : '',
      `custom:${((menuItems ?? []) as { label?: unknown }[]).map((item) => String(item.label ?? '')).join('|')}`,
      canSaveValue ? `save:${JSON.stringify(value)}` : '',
      canUseSavedValue ? `saved:${savedForType.map((item) => item.id).join('|')}` : '',
    ].join(',');

    useRowMenuPublisher(rowMenu, publishedKey, publishedItems as never);

    const renderControls = useCallback(() => {
      // on tabs, the tabs are the mode switch: the menu keeps value actions only
      const showFunctionsDropdown =
        !tabsKind &&
        allowFunctions &&
        !hasOnlyAllowedValues &&
        !rest.readonly &&
        !internalIsFunction;
      const showTemplatesButton = !tabsKind && showTemplateToggle && !isTemplate;
      // The way back out of template mode, where the editor draws no `×`.
      const showCustomValueButton =
        !tabsKind && showTemplateToggle && isTemplate && templateSupportsCustomValues;
      // The "Set value" label promises a way to set one — reorder rows alone don't.
      const hasValueRows =
        showFunctionsDropdown ||
        showTemplatesButton ||
        showCustomValueButton ||
        size(menuItems) > 0 ||
        savedValueItems.length > 0;

      /* A lone group opens itself. Two of the menu's groups are collapsed
         sections, so a menu holding nothing but one of them asked for a click
         to reach the only thing on offer — on an untyped field, "Set Custom
         Value" hiding the type rows behind it. Expanded, it still names what
         its rows are and can still be collapsed. The same rule the template
         list follows for a lone category, and the row menu already publishes
         these rows flat. */
      const loneSectionStartsExpanded =
        [
          showFunctionsDropdown,
          showTemplatesButton,
          showCustomValueButton,
          size(menuActions?.items) > 0,
          size(menuItems) > 0,
          canUseSavedValue,
        ].filter(Boolean).length === 1;

      /* A field that takes nothing BUT an expression has one way in, and it is
         its editor, not a menu item — so it is drawn in a form row too. Behind
         the row's ⋮ the field read as having nowhere to write anything. */
      if (hasOnlyExpressions) {
        return (
          showFunctionsDropdown ?
            functions.loading ?
              <ReqoreSkeleton size={rest.size} />
            : <ReqoreButton
                compact
                minimal
                label={fieldWords.createNewExpression}
                className='function-selector'
                icon='Functions'
                tooltip={fieldWords.takesExpression}
                onClick={() => {
                  setIsTemplate(false);
                  setTemplateValue(null);
                  onChange?.(
                    name,
                    {
                      args: [],
                    },
                    undefined,
                    true
                  );
                }}
              />
          : null
        );
      }

      /* ONE menu per control. Where this field sits in a form ROW, the row
         already renders a ⋮ of its own, and drawing a second one beside it
         put two menus of slightly different widths on the same control —
         with the type choices an `any` field offers hidden in the narrower
         one. The items are published to the row instead (see
         `rowMenuContext`); outside a row there is nothing to publish into,
         so the field goes on drawing its own. */
      if (rowMenu) {
        return null;
      }

      if (hasValueRows || size(menuActions?.items) > 0 || size(menuTrailingItems) > 0) {
        return (
          <ReqorePopover
            component={ReqoreButton}
            closeOnTargetClick
            closeOnInsideClick={false}
            isReqoreComponent
            noWrapper
            noArrow
            placement='bottom-end'
            componentProps={
              {
                icon: 'More2Fill',
                className: 'template-more',
                compact: true,
                transparent: true,
                size: rest.size,
                fixed: true,
                /* Centre the trailing menu in its flex line so it lines up
                   with sibling action buttons (reqore alignSelf; replaces a
                   reqraft `align-self !important` override of this button).
                
                   Centring is only right beside a ONE-LINE editor. The
                   expression shell is a toolbar with an editor, a type message
                   and a preview stacked under it, so centring put this menu
                   somewhere down the side of that block — level with nothing,
                   over the editor, and a long way from the Undo it belongs
                   beside. There it goes to the top, which is where the shell's
                   own toolbar is. */
                alignSelf: effectiveIsFunction ? 'flex-start' : 'center',
                label: hasInputAffordance || !hasValueRows ? undefined : fieldWords.setValue,
                style:
                  hasInputAffordance ?
                    {
                      paddingLeft: 0,
                      paddingRight: 0,
                      minWidth: '10px',
                    }
                  : undefined,
                effect: {
                  gradient: {
                    direction: 'to bottom right',
                    colors: {
                      0: '#444444',
                      40: '#161616',
                      60: '#161616',
                      100: '#444444',
                    },
                  },
                },
              } as IReqoreButtonProps
            }
            handler='click'
            content={
              <ReqoreMenu size={rest.size} maxHeight='400px' style={{ overflow: 'auto' }}>
                {showFunctionsDropdown ?
                  functions.loading ?
                    <ReqoreSkeleton size={rest.size} />
                  : <ReqoreButton
                      compact
                      transparent
                      label={
                        isConditionOption(rest) ?
                          fieldWords.writeCondition
                        : fieldWords.useExpression
                      }
                      className='function-selector'
                      icon='Functions'
                      tooltip={isConditionOption(rest) ? undefined : fieldWords.runFunction}
                      onClick={handleSelectFunctionChange}
                    />

                : null}

                {showTemplatesButton && !(showFunctionsDropdown && allowTextExpressions) ?
                  <ReqoreButton
                    transparent
                    icon='MoneyDollarCircleLine'
                    className='template-toggle'
                    // none on offer: shown, not taken, and saying why (as the menu's item does)
                    tooltip={
                      hasTemplatesOnOffer ?
                        (templateTooltip ?? fieldWords.useTemplateTooltip)
                      : fieldWords.noTemplatesOnOffer
                    }
                    disabled={!hasTemplatesOnOffer}
                    compact
                    size={rest.size}
                    onClick={handleTemplateToggleClick}
                  >
                    {' '}
                    {templateLabel ?? fieldWords.useTemplate}{' '}
                  </ReqoreButton>
                : null}

                {showCustomValueButton ?
                  <ReqoreButton
                    transparent
                    icon='EditLine'
                    className='template-custom-value'
                    tooltip={fieldWords.useCustomValueTooltip}
                    compact
                    size={rest.size}
                    onClick={handleUseCustomValueClick}
                  >
                    {' '}
                    {fieldWords.useCustomValue}{' '}
                  </ReqoreButton>
                : null}

                {size(menuActions?.items) > 0 ?
                  <MenuActionsSection
                    actions={menuActions}
                    size={rest.size}
                    startExpanded={loneSectionStartsExpanded}
                  />
                : null}

                {size(menuItems) > 0 ?
                  <CustomMenuItems
                    items={menuItems}
                    setIsTemplate={setIsTemplate}
                    setTemplateValue={setTemplateValue}
                    startExpanded={loneSectionStartsExpanded}
                  />
                : null}

                {canSaveValue ?
                  <ReqoreButton
                    compact
                    transparent
                    icon='SaveLine'
                    className='save-value'
                    tooltip={savedWords.saveTooltip}
                    size={rest.size}
                    onClick={() => savedValues!.onSave!(value, type as string)}
                  >
                    {savedWords.save}
                  </ReqoreButton>
                : null}

                {canUseSavedValue ?
                  <ReqoreMenuSection
                    label={savedWords.use}
                    icon='HistoryLine'
                    className='use-saved-value'
                    transparent
                    isCollapsed={!loneSectionStartsExpanded}
                  >
                    {savedForType.map((item) => (
                      <ReqoreMenuItem
                        key={item.id}
                        className='saved-value'
                        label={item.label}
                        description={item.description}
                        onClick={() => takeSavedValue(item.value)}
                        rightAction={
                          savedValues?.onRemove ?
                            {
                              icon: 'DeleteBinLine',
                              ...destructive,
                              minimal: true,
                              className: 'saved-value-remove',
                              tooltip: savedWords.remove,
                              onClick: (event) => {
                                event.stopPropagation();
                                savedValues.onRemove!(item.id);
                              },
                            }
                          : undefined
                        }
                      />
                    ))}
                  </ReqoreMenuSection>
                : null}

                {size(menuTrailingItems) > 0 ?
                  <MenuTrailingItems items={menuTrailingItems} size={rest.size} />
                : null}
              </ReqoreMenu>
            }
          />
        );
      }

      return null;
    }, [
      allowFunctions,
      functions.expressions,
      handleSelectFunctionChange,
      handleTemplateToggleClick,
      handleUseCustomValueClick,
      allowTextExpressions,
      hasOnlyAllowedValues,
      isTemplate,
      rest.readonly,
      rest.size,
      showTemplateToggle,
      hasTemplatesOnOffer,
      // reaches the menu through `templateSupportsCustomValues`
      allowCustomValues,
      hasOnlyExpressions,
      type,
      value,
      menuItems,
      menuActions,
      menuTrailingItems,
      internalIsFunction,
      effectiveIsFunction,
      hasInputAffordance,
      // the row decides whether this field draws a menu at all
      rowMenu,
      tabsKind,
      canSaveValue,
      canUseSavedValue,
      savedForType,
      takeSavedValue,
      savedValues,
      fieldWords,
    ]);

    // When the type is a list, and it has an element type - that element type is different
    // from the field type, so we need to send down the full templates object
    // and the actual rendered field will filter it's own templates
    // This is a special case only for lists with element types
    /* `undefined` when nothing is on offer, rather than a list with no items:
       an editor given a list draws the control that opens it, so a field whose
       templates were all filtered out by type opened an EMPTY menu. */
    const componentTemplates = useMemo(() => {
      if (type === 'list' && (rest.ui_element_type || rest.element_type)) {
        return templates;
      }
      return size(filteredTemplates?.items) ?
          {
            ...filteredTemplates,
            ...templatesListProps,
          }
        : undefined;
    }, [
      templatesListProps,
      JSON.stringify(filteredTemplates),
      // the list-with-element-type branch hands this back untouched
      templates,
      rest.ui_element_type,
      rest.element_type,
      type,
    ]);


    const isMultilineValueText =
      type === 'long-string' ||
      isUntypedOptionType(type) ||
      (!!multilineText && type === 'string');

    // ─── Value · [Template ·] Expression · Visual (or Value · Template) ─────────────────────────────
    if (tabsKind && !rest.disabled) {
      const words: IValueTabsLabels = {
        ...fieldLabels.valueTabs,
        ...valueTabsLabels,
        // the field's own words for its way into its templates, where it has them
        ...(templateLabel ? { template: templateLabel } : {}),
        ...(templateTooltip ? { templateTooltip } : {}),
        /* A field that takes templates and no expression: its button is its way into its templates, named in the
           field's own words where it has them. */
        ...(tabsKind === 'template' && templateLabel ? { insertAValue: templateLabel } : {}),
        ...(tabsKind === 'template' && templateTooltip ? { insertAValueTooltip: templateTooltip } : {}),
      };
      /** A type named inside a sentence: the host's own words, or the type catalogue's sentence form (none for no type). */
      const typeInSentence: (type: string | undefined) => string | undefined =
        words.typeName ?? qorusTypes.getTypeSentenceForm;
      // a condition field (its host marks it one): its menu says it is written as an expression
      const conditionField = isConditionOption(rest);
      /* No value tabs and no mode: the field is one input, its own choices and its values offered from inside it,
         and a small insert button at its end opens the same list - the same on every field type. The tab rules
         stay behind it: leaving the expression keeps a literal or a lone template and nothing else silently. */
      /** A yes / no's Yes and No, in the host's words: its choices, drawn as their chips. */
      const choicesOfYesNo =
        valueTabIsText && isYesNoType(type as string) ?
          yesNoChoices(fieldLabels.formEngine.yes, fieldLabels.formEngine.no)
        : undefined;
      const hasChoices = !!choicesOfYesNo || (valueTabIsText && !!size(rest.allowed_values));
      const holdsTemplateValue =
        typeof value === 'string' && isValueTemplate(value) && !valueTabIsText;
      const usePlainValue = async () => {
        // a template the field's own control cannot show is replaced, as its own remove did
        if (
          !valueTabIsText &&
          (tab === 'template' || holdsTemplateValue || expressionTemplate !== undefined)
        ) {
          replaceWithAValue();
          setExpressionFromText(null);
          setIsTemplate(false);
          setTab('value');
          return;
        }
        await selectTab('value');
      };
      // a condition is written as an expression: its menu says so, as its tabs' hovers did
      const buttonWords =
        conditionField ?
          {
            ...words,
            writeExpression: words.conditionTooltip,
            buildVisually: words.conditionVisualTooltip,
          }
        : words;
      const offer = dynamicValueOffer({
        hasValues: hasTemplatesOnOffer,
        takesExpressions: tabsKind === 'full',
        holdsOther: tab !== 'value',
      });
      /** The value view holds an expression it cannot write as a value: it says so, and draws no input. */
      const valueCannotBeShown = valueIsExpression && expressionTemplate === undefined;
      /* The field's input lists something (its choices, its values): its insert button opens that list, a value
         picked written where the caret is. Otherwise, and where no input is drawn, the button lists what it offers
         itself: handing it to an input that is not there opened nothing. */
      const inputOpensTheList =
        tab === 'value' && valueTabIsText && !valueCannotBeShown && (hasChoices || offer.values);
      /** The rows after the input's choices and values: an expression written or built. */
      const inputListEnd =
        offer.expressions ?
          (close: () => void) => (
            <DynamicValueActions
              offer={{ ...offer, plainValue: false }}
              words={buttonWords}
              size={rest.size}
              close={close}
              onWriteExpression={() => selectTab('expression')}
              onBuildVisually={() => selectTab('visual')}
            />
          )
        : undefined;
      const valueButton = (
        <DynamicValueButton
          offer={offer}
          templates={listedTemplates}
          wholeRecords={takesRecords}
          words={buttonWords}
          size={rest.size}
          disabled={rest.readOnly || rest.readonly}
          listCustomTheme={templatesListProps.listCustomTheme}
          onPickValue={takeSavedValue}
          onWriteExpression={() => selectTab('expression')}
          onBuildVisually={() => selectTab('visual')}
          onUsePlainValue={usePlainValue}
          onOpen={inputOpensTheList ? () => openValuePicker.current?.() : undefined}
        />
      );
      /* A lone template of another type than the field's is converted when the value is used: said as a
         warning, not a block - whether it converts depends on the data. */
      const loneTemplate =
        typeof value === 'string' && isCompleteTemplateToken(value) ? value : expressionTemplate;
      const loneTemplateType =
        loneTemplate && !typeIsAnyLike ?
          templateType(findTemplate(templates ?? {}, loneTemplate))
        : undefined;
      // the types inside the sentence; with either one not known there is nothing to say converts to what
      const conversionFrom =
        typeof loneTemplateType === 'string' && !sameValueType(loneTemplateType, type as string) ?
          typeInSentence(loneTemplateType)
        : undefined;
      const conversionTo = conversionFrom ? typeInSentence(type as string) : undefined;
      const conversionNote =
        conversionFrom && conversionTo ? words.conversion(conversionFrom, conversionTo) : undefined;
      const cannotShow = (message: string) => (
        <ReqoreMessage
          size='small'
          flat
          opaque={false}
          intent='muted'
          className='value-tab-cannot-show'
        >
          {message}{' '}
          <ReqoreButton
            compact
            size={rest.size}
            className='value-tab-replace'
            onClick={replaceWithAValue}
            disabled={rest.readOnly || rest.readonly}
          >
            {words.replaceWithAValue}
          </ReqoreButton>
        </ReqoreMessage>
      );
      const valueBody = () => {
        if (valueCannotBeShown) {
          return cannotShow(conditionField ? words.cannotShowCondition : words.cannotShowExpression);
        }
        if (valueTabIsText) {
          const valueText = (
            <RichTextFormField
                wholeRecords={takesRecords}
                className='template-selector value-tab-text'
                // a secret is masked here too: the value tab's text is the secret itself
                sensitive={(rest as { sensitive?: boolean }).sensitive}
                valueFormat='text'
                /* A whole number or a number is typed on a numeric keyboard where the device has one, as its own
                   input was; templates are picked from the list the field opens, and an expression
                   is written on the Expression tab. */
                inputMode={TEXTABLE_INPUT_MODES[type as string]}
                singleLine={!isMultilineValueText}
                value={
                  typeof templateValue === 'string' ? templateValue : (
                    (expressionTemplate ?? valueTextOf(value, type as string))
                  )
                }
                templates={listedTemplates}
                // a chip of a field not of this type is named as the catalogue names it
                namingTemplates={templates}
                allowTemplates
                onChange={handleTemplateTextChange}
                {...rest}
                // a yes / no offers its Yes and No from inside the input, drawn as their chips
                {...(choicesOfYesNo ? { allowed_values: choicesOfYesNo } : {})}
                // the field's insert button opens this input's list; its last rows, an expression
                openPickerRef={openValuePicker}
                afterPicker={inputListEnd}
                fixed={false}
                fluid
                /* The value takes the row the tabs give it (a small box beside empty room
                   was clicked beside, and offered nothing). An operand's own field sizes itself to its
                   column instead - that is the field outside the tabs. */
                panelProps={{
                  ...(rest as { panelProps?: object }).panelProps,
                  style: {
                    ...(rest as { panelProps?: { style?: object } }).panelProps?.style,
                    // beside an offer, the value takes the room the offer leaves, and goes over it where none is left
                    ...(dpqlOfferPrompt ? OFFER_BESIDE_VALUE_BOX : { width: '100%' }),
                  },
                }}
                aria-label={fieldAriaLabel}
              />
          );
          const activeConditionText =
            conditionField && !valueIsExpression
              ? typeof templateValue === 'string'
                ? templateValue
                : typeof value === 'string'
                  ? value
                  : undefined
              : undefined;
          const conditionRead =
            activeConditionText && activeConditionText.trim() !== ''
              ? readConditionValueText(activeConditionText, type as string)
              : undefined;
          const conditionValueError =
            conditionRead && !conditionRead.ok
              ? (words.conditionValueMustBeSimple ??
                  DEFAULT_REQRAFT_LABELS.valueTabs.conditionValueMustBeSimple)
              : undefined;
          return (
            <ReqoreControlGroup vertical fluid gapSize='small'>
              {withOfferBeside(valueText)}
              {conditionValueError ?
                <ReqoreMessage
                  size='small'
                  flat
                  opaque={false}
                  intent='danger'
                  className='value-tab-condition-error'
                >
                  <ReqoreControlGroup vertical fluid gapSize='small'>
                    <span>{conditionValueError}</span>
                    {tabsKind === 'full' && !dpqlOfferPrompt ?
                      <ReqoreControlGroup fluid wrap style={{ maxWidth: '100%' }}>
                        <ReqoreButton
                          fixed
                          compact
                          size='small'
                          icon='Functions'
                          className='value-tab-switch-expression'
                          onClick={() => selectTab('expression', { commitSeed: true })}
                          disabled={rest.readOnly || rest.readonly}
                        >
                          {words.switchToExpression ??
                            DEFAULT_REQRAFT_LABELS.valueTabs.switchToExpression}
                        </ReqoreButton>
                      </ReqoreControlGroup>
                    : null}
                  </ReqoreControlGroup>
                </ReqoreMessage>
              : null}
              {conversionNote ?
                <ReqoreMessage
                  size='small'
                  flat
                  opaque={false}
                  intent='warning'
                  className='value-tab-conversion'
                >
                  {conversionNote}
                </ReqoreMessage>
              : null}
            </ReqoreControlGroup>
          );
        }
        if (loneTemplate !== undefined || (typeof value === 'string' && isValueTemplate(value))) {
          return cannotShow(words.templateShownOn(words.template));
        }
        const ownControl = (
          <Component
            value={value}
            allowTemplates={false}
            onChange={onChange}
            name={name}
            level={level}
            {...rest}
            {...callerComponentProps}
            componentOverrides={componentOverrides}
            {...componentTypeProp}
            aria-label={fieldAriaLabel}
            className={`${className} template-selector`}
          />
        );
        // an expression detected in what the type's own control holds is offered beside it, as on the text
        return withOfferBeside(ownControl);
      };
      const expressionBody = () => (
        <ReqoreControlGroup vertical fluid gapSize='small'>
          <ReqoreErrorBoundary>
            <ExpressionField
              /* A value that is not an expression yet is shown as the server reads it written alone:
                 value(12) - so the Visual tab starts from the value, not from an operand with no operation. */
              value={{
                is_expression: true,
                value:
                  value !== null && typeof value === 'object' ? value
                  : !isEmptyValue && value !== null ?
                    { exp: 'value', args: [{ type: type as TQorusType, value }] }
                  : undefined,
              }}
              initialText={expressionSeed ?? undefined}
              autoParseInitialText={commitExpressionSeed}
              draftText={expressionDraftText ?? undefined}
              onDraftChange={handleExpressionDraft}
              heldAsValue={!isEmptyValue && value !== null && typeof value !== 'object'}
              componentOverrides={componentOverrides}
              localTemplates={listedCatalogue}
              type={type as string}
              returnType={(returnType || expressionDataType) as any}
              // a field of a type the catalogue does not list takes what its base type takes
              returnBaseType={returnType ? undefined : rest.base_type}
              onChange={handleExpressionChange}
              readOnly={rest.readOnly || rest.disabled}
              expressions={rest.expressions}
              expressionsUrl={rest.expressions_url}
              fields={rest.dpql_fields}
              /* The record the server names for the option (`dpql_provider`: its connection and path), with the
                 server's own default record type. It was never read: the server sends it, and the Text view
                 offered no field of the record. */
              provider={rest.dpql_provider}
              recordType={rest.dpql_provider ? 'record' : undefined}
              serverHandled={rest.server_expression_handling}
              // a condition (a Qog if state's value, a while or for block's condition), marked by the host
              condition={isConditionOption(rest)}
              extraActions={extraActions}
              size={rest.size}
              defaultMode={tab === 'visual' ? 'visual' : 'text'}
              requestedMode={tab === 'visual' ? 'visual' : 'text'}
              hideModeToggle
              flushRef={expressionFlush}
              // no language server: the Visual tab is where the expression is built
              onTextUnavailable={() => setTab('visual')}
              reorder={reorder}
            />
          </ReqoreErrorBoundary>
          {expressionFromText !== null ?
            <ReqoreButton
              fixed
              compact
              minimal
              icon='ArrowGoBackLine'
              size={rest.size}
              className='dpql-detected-undo'
              tooltip={words.undoTooltip(expressionFromText)}
              onClick={undoExpressionFromText}
            >
              {words.undo}
            </ReqoreButton>
          : null}
        </ReqoreControlGroup>
      );
      const templateBody = () => (
        <TemplateDropdownSelector
          wholeRecords={takesRecords}
          allowCustomValues={false}
          templates={templates}
          value={typeof value === 'string' && isValueTemplate(value) ? value : null}
          items={filteredTemplates?.items}
          onItemSelect={handleSelectTemplateFromList}
          onRemoveClick={usePlainValue}
          templateBadge={templateBadge}
          size={rest.size}
          // its own words for what it picks, where it has them
          label={label ?? templateLabel}
          hasOnlyAllowedValues={hasOnlyAllowedValues}
        />
      );
      const controls = renderControls();
      return (
        <ReqoreControlGroup
          vertical
          fluid
          gapSize='small'
          className='value-tabs-field value-field'
          // which of its views the field is on: its own control, its template, the expression as text or built
          data-view={tab}
        >
          {/* the author's expression is not lost and not used: said where the value it did not replace is shown */}
          {tab === 'value' && hasExpressionDraft ?
            <ReqoreMessage
              size='small'
              flat
              opaque={false}
              intent='warning'
              className='value-tab-expression-draft'
            >
              {words.expressionDraftNotUsed}
            </ReqoreMessage>
          : null}
          <ReqoreControlGroup fluid size={rest.size} verticalAlign='flex-start'>
            {/* the control and its button together, the field's own actions after them: beside a small control (a
                yes / no, choices) the button stays next to it, not at the far end of the row among the row's actions */}
            <ReqoreControlGroup
              fluid
              size={rest.size}
              verticalAlign='flex-start'
              horizontalAlign='flex-start'
              className='value-field-row'
              /* the insert button stays at the input's end, on a phone and in a narrow card too: it is an icon, and the
                 input shrinks beside it (folded into an overflow menu it would be the hidden way in it replaces) */
              responsive={false}
            >
              {/* Every control grows into the row and shrinks beside its button, never past the row's edge: every
                  field in a form is as wide as the others. A group of radios keeps its own size, held there (a fluid
                  row stretches its children), and its button comes right after it. One group either way: the
                  control in it is never drawn again because it said which it is. */}
              <ReqoreControlGroup
                fluid={!(tab === 'value' && controlKeepsItsSize)}
                fixed={tab === 'value' && controlKeepsItsSize}
                vertical
                size={rest.size}
                style={tab === 'value' && controlKeepsItsSize ? undefined : VALUE_ROW_CONTROL_STYLE}
              >
                {tab === 'value' ?
                  <ControlKeepsItsSizeContext.Provider value={setControlKeepsItsSize}>
                    {valueBody()}
                  </ControlKeepsItsSizeContext.Provider>
                : tab === 'template' ?
                  templateBody()
                : expressionBody()}
              </ReqoreControlGroup>
              {/* as tall as the line it is on - a one-line control with a chip in it is a little taller than a button
                 (two controls side by side are one size) - but never taller than a control of one line */}
              <ReqoreControlGroup fixed fill size={rest.size} style={VALUE_BUTTON_LINE_STYLE}>
                {valueButton}
              </ReqoreControlGroup>
            </ReqoreControlGroup>
            {controls}
          </ReqoreControlGroup>
        </ReqoreControlGroup>
      );
    }

    if (effectiveIsFunction && !hasOnlyAllowedValues) {
      // SEAM (reqraft): `allowTextExpressions` swaps the IDE's bare builder
      // for the ExpressionField shell (Visual = the same builder, Text = the
      // DPQL editor). `handleExpressionChange` serves both — the shell emits
      // the identical `({ is_expression, value }, remove)` contract.
      if (allowTextExpressions) {
        return (
          <ReqoreControlGroup>
            <ReqoreErrorBoundary>
              <ExpressionField
                value={{
                  is_expression: true,
                  value,
                }}
                // The host's per-ui_type editors reach this field through the
                // rest-spread; the expression shell needs them explicitly or the
                // builder's operands render "Unknown type!" for any consumer
                // ui_type (an assertion's `test-reference` Value, for one).
                componentOverrides={componentOverrides}
                localTemplates={listedCatalogue}
                type={type as string}
                returnType={(returnType || expressionDataType) as any}
                // a field of a type the catalogue does not list takes what its base type takes
                returnBaseType={returnType ? undefined : rest.base_type}
                onChange={handleExpressionChange}
                readOnly={rest.readOnly || rest.disabled}
                expressions={rest.expressions}
                expressionsUrl={rest.expressions_url}
                // the record's fields for the Text view, from the field's schema (`dpql_fields`)
                fields={rest.dpql_fields}
                // the record the server names for the option (see above)
                provider={rest.dpql_provider}
                recordType={rest.dpql_provider ? 'record' : undefined}
                serverHandled={rest.server_expression_handling}
                // a condition (a Qog if state's value, a while or for block's condition), marked by the host
                condition={isConditionOption(rest)}
                extraActions={extraActions}
                size={rest.size}
                modeLabels={expressionModeLabels}
                /* An expression opens on its Text view, the first of Text · Visual, as the value's tabs open on
                   Expression before Visual; without a language server it falls back to
                   Visual by itself. It opened on Visual, on an empty "Select operation", unless the
                   expression had just been typed as text. Mounted again, it opens on the view the author
                   was on - except for an expression just typed as text, which is shown as the text it is. */
                defaultMode={expressionFromText !== null ? 'text' : expressionMode}
                onModeChange={setExpressionMode}
                reorder={reorder}
              />
            </ReqoreErrorBoundary>
            {expressionFromText !== null ?
              <ReqoreButton
                fixed
                compact
                minimal
                icon='ArrowGoBackLine'
                // No `intent` with `minimal`: a Reqore intent is a FILL, and
                // `muted` as TEXT is 1.3:1 on the app surface.
                size={rest.size}
                className='dpql-detected-undo'
                tooltip={fieldWords.keepAsPlainTextInstead(expressionFromText)}
                onClick={undoExpressionFromText}
              >
                {fieldWords.undo}
              </ReqoreButton>
            : null}
            {renderControls()}
          </ReqoreControlGroup>
        );
      }

      return (
        <ReqoreControlGroup>
          <ReqoreErrorBoundary>
            <ExpressionBuilder
              value={{
                is_expression: true,
                value,
              }}
              componentOverrides={componentOverrides}
              localTemplates={listedCatalogue}
              level={level}
              type={type as string}
              returnType={(returnType || expressionDataType) as any}
              // a field of a type the catalogue does not list takes what its base type takes
              returnBaseType={returnType ? undefined : rest.base_type}
              onChange={handleExpressionChange}
              readOnly={rest.readOnly || rest.disabled}
              expressions={rest.expressions}
              expressionsUrl={rest.expressions_url}
              serverHandled={rest.server_expression_handling}
              // a condition (a Qog if state's value, a while or for block's condition), marked by the host
              condition={isConditionOption(rest)}
              extraActions={extraActions}
              reorder={reorder}
            />
          </ReqoreErrorBoundary>
          {renderControls()}
        </ReqoreControlGroup>
      );
    }

    if (rest.disabled) {
      if (isTemplate) {
        // SEAM (reqraft): the IDE renders a bare `<ReqoreTag label={templateValue}/>`
        // here; reqraft upgrades the read-only template to a proper picker chip —
        // the $-dollar icon + resolved display name + app image, colored by the
        // IDE's intent scheme. Shared with the compact read-first row.
        return <ReadOnlyTemplateTag value={templateValue} templates={templates} />;
      }

      return (
        <Comp
          value={value}
          onChange={onChange}
          name={name}
          {...rest}
          {...fieldComponentProps}
          componentOverrides={componentOverrides}
        />
      );
    }

    const controls = renderControls();
    const hasFixedAllowedValues =
      (size(rest.allowed_values) > 0 && !rest.allowed_values_creatable) ||
      (size(rest.element_allowed_values) > 0 && !rest.element_allowed_values_creatable);
    // When standalone AutoFormField renders its own open-type selector row, place
    // the ⋮ control on that selector row so the input below spans the full width
    // and both end at the same right edge.
    const controlsInAutoPickerRow =
      !!controls &&
      !isTemplate &&
      allowCustomValues &&
      Component === Auto &&
      !hideTypePicker &&
      !rest.arg_schema &&
      !dateTakesTemplates &&
      !((value === null || value === 'null') && rest.canBeNull) &&
      !hasFixedAllowedValues &&
      typeIsAnyLike;

    return (
      <ReqoreControlGroup
        fluid={rest.fluid}
        fixed={rest.fixed}
        size={rest.size}
        {...rest}
        stack={false}
        verticalAlign='flex-start'
      >
        {!isTemplate && allowCustomValues ?
          <Component
            value={value}
            allowTemplates={allowTemplates}
            onChange={onChange}
            name={name}
            level={level}
            {...rest}
            {...callerComponentProps}
            componentOverrides={componentOverrides}
            {...componentTypeProp}
            {...(controlsInAutoPickerRow ? { pickerTrailing: controls } : {})}
            aria-label={fieldAriaLabel}
            className={`${className} template-selector`}
            templates={componentTemplates}
          />
        : null}

        {/* A date keeps its date control - it is not written as text - and takes a template beside it:
            chosen, the template is the value (the template control, whose × returns to the date). */}
        {/* A date keeps its date control - it is not written as text - and takes a template beside it:
            chosen, the template is the value (the template control, whose × returns to the date). */}
        {!isTemplate && allowCustomValues && dateTakesTemplates ?
          <TemplateBrowser
            className='date-template-picker'
            icon='MoneyDollarCircleLine'
            fixed
            compact
            size={rest.size}
            tooltip={fieldWords.useTemplateTooltip}
            aria-label={fieldWords.useTemplateTooltip}
            templates={filteredTemplates}
            focusFilter
            onItemSelect={handleSelectDateTemplate}
          />
        : null}

        {/* Template mode's editor for a value that can also be typed: each
            reference in it is a chip named as the catalogue names it, while the
            field still stores the plain string. A textarea spelled a chosen
            template `$local:name` wherever it was edited — in the Visual
            builder's operands, in every string field that takes templates. */}
        {isTemplate && templateSupportsCustomValues ?
          <RichTextFormField
            wholeRecords={takesRecords}
            className='template-selector'
            // a secret is masked in template mode too: what is typed around a reference may be the secret itself
            sensitive={(rest as { sensitive?: boolean }).sensitive}
            valueFormat='text'
            singleLine={!isMultilineValueText}
            /* null shows as null, not as an empty field: the two are different values, and an
               untyped field holding null looked exactly like one holding nothing */
            value={
              typeof templateValue === 'string' ? templateValue : (
                (untypedTextOf(value, type as string) ?? '')
              )
            }
            templates={listedTemplates}
            // a chip of a field not of this type (text around it, say) is named as the catalogue names it
            namingTemplates={templates}
            allowTemplates
            onChange={handleTemplateTextChange}
            {...rest}
            /* The text the value is written in takes the room its row gives it and gives it back: a
               caller's \`fixed\` sized a picker chip, and on a text field it kept the field at its full
               width, pushing the ⋮ past an operand's row in a narrow column. */
            fixed={false}
            fluid
            /* As wide as `textWidth` says. A field: 150px, as a free text field is, wider for what it
               holds, and narrower only where its row has less room, as a number's input is (a fixed 150px
               minimum held it at full width in a narrow column). Its content: the box takes its width from
               what it holds, with no minimum, and the editor in it keeps 150px. */
            panelProps={{
              ...(rest as { panelProps?: object }).panelProps,
              style: {
                ...(rest as { panelProps?: { style?: object } }).panelProps?.style,
                ...(textWidth === 'content' ? CONTENT_WIDTH_BOX : FIELD_WIDTH_BOX),
              },
              ...(textWidth === 'content' ? { contentStyle: CONTENT_WIDTH_EDITOR } : {}),
            }}
            aria-label={fieldAriaLabel}
          />
        : null}

        {dpqlOfferPrompt}

        {showTemplatesDropdown ?
          <TemplateDropdownSelector
            wholeRecords={takesRecords}
            allowCustomValues={allowCustomValues}
            templates={templates}
            value={templateValue}
            items={filteredTemplates?.items}
            onItemSelect={handleSelectTemplateFromList}
            onRemoveClick={handleRemoveTemplateClick}
            templateBadge={templateBadge}
            size={rest.size}
            // its own words for what it picks, where it has them
            label={label ?? templateLabel}
            hasOnlyAllowedValues={hasOnlyAllowedValues}
          />
        : null}

        {controlsInAutoPickerRow ? null : controls}
      </ReqoreControlGroup>
    );
  }
);

/**
 * The row channel belongs to the row's OWN editor: this field. It is read here
 * and hidden from everything this field renders, so a field nested inside it —
 * an expression operand, a list item — keeps drawing its own menu instead of
 * publishing actions into a row menu that cannot say which value they act on.
 * `undefined` outside a row, where this field draws its own menu too.
 */
export const TemplateField = memo((props: ITemplateFieldProps) => {
  const rowMenu = useRowMenu();

  return (
    <RowMenuContext.Provider value={undefined}>
      <TemplateFieldImpl {...props} rowMenu={rowMenu} />
    </RowMenuContext.Provider>
  );
});
