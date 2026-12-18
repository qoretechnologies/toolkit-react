import { allowedValueName, allowedValueOf, heldAllowedValue } from '../../../helpers/allowedValues';
import { choicePictureState, pictureBesideTheName } from './allowed-values/choicePicture';
import {
  IReqoreLabelProps,
  ReqoreCheckbox,
  ReqoreControlGroup,
} from '@qoretechnologies/reqore';
import { TSizes } from '@qoretechnologies/reqore/dist/constants/sizes';
import { IWithReqoreSize } from '@qoretechnologies/reqore/dist/types/global';
import { TReqoreBadge } from '@qoretechnologies/reqore/dist/components/Button';
import { IQorusAllowedValue, IQorusFormFieldSchemaBase, IQorusFormSchema } from '@qoretechnologies/ts-toolkit';
import { isEqual, size } from 'lodash';
import { useId } from 'react';
import { useReadableOpacity } from '../../../hooks/useReadableOpacity';
import { typedToYaml } from '../../../helpers/common';
import { useDescriptionTooltips } from '../../../helpers/descriptionTooltip';
import { besideItsInfo, describedControl } from '../../Description/describedControl';
import { useArgSchema } from '../../../hooks/useArgSchema';
import { TFormFieldType, TFormFieldValueType } from '../../../types/Form';
import BooleanFormField from './boolean/Boolean';
import ColorFormField, { IColorFormFieldProps } from './color/Color';
import CronFormField from './cron/Cron';
import { DateFormField } from './date/Date';
import { IFileFormFieldValue, ReqraftFileFormField } from './file/File';
import LongStringFormField from './long-string/LongString';
import MarkdownFormField from './markdown/Markdown';
import { MultiSelectFormField } from './multi-select/MultiSelectFormField';
import NumberFormField from './number/Number';
import { ReqraftObjectFormField } from './object/Object';
import { RichTextFormField } from './rich-text/RichText';
import { rendersCreatableValueSelect } from './allowed-values/AllowedValues';
import { SelectFormField } from './select/Select';
import {
  getSelectItemShortDescription,
  getSelectItemUnavailability,
  ISelectFieldCollectionItem,
  ISelectFieldCollectionItemAction,
  TSelectFieldCollectionGroups,
  TSelectFieldCollectionItemTooltip,
  UNAVAILABLE_ITEM_CLASS,
} from './select/SelectCollection';
import { useAllowedValueAvailability } from '../engine/OptionFieldMessages';
import { ChoiceGroupHeading, useSelectedChoiceIntent } from './ChoiceGroupHeading';
import { StringFormField } from './string/String';
import { ArrayAutoField } from './array/ArrayAutoField';
import { AutoFormField } from './auto/AutoFormField';
import { ByteSizeFormField } from './byte-size/ByteSize';
import { TimeoutFormField } from './timeout/Timeout';
import { UrlFormField } from './url/Url';
import { SchemaDefinitionEditor } from './schema-definition';
import { IDataSchemaDefinition } from './schema-definition/types';
// Direct import — circular dep (FormEngine → TemplateField → FormField → FormEngine) is safe
// because modules are all loaded before any component renders
import { FormEngine } from '../engine/FormEngine';
import { FormFieldsSkeleton } from '../engine/FormFieldsSkeleton';
import { useReqraftLabels } from '../../../helpers/reqraftLabels';

/** Soft Qore types (softint, softstring, …) render as their concrete base —
 * the soft/hard distinction is value-level, not UI. */
const stripSoftType = (type?: string): string | undefined =>
  type?.startsWith('soft') ? type.slice(4) : type;

const mapQorusTypeToFormFieldType = (type: string): TFormFieldType => {
  const base = stripSoftType(type);
  switch (base) {
    case 'richtext': return 'richtext';
    case 'bool': case 'boolean': return 'bool';
    case 'int': case 'integer': case 'float': case 'number': return 'int';
    // `timeout` is an integer count of milliseconds (a connection's
    // connect_timeout / timeout); without it the default below renders it
    // as a long-string text box.
    case 'timeout': return 'timeout';
    case 'date': return 'date';
    case 'file': return 'file';
    case 'rgbcolor': return 'rgbcolor';
    case 'hash': case 'free-hash': return 'hash';
    case 'list': case 'free-list': return 'list';
    case 'auto': case 'any': return 'auto';
    case 'schema-definition': return 'schema-definition';
    default: return 'long-string';
  }
};

// Re-export for consumers who need to construct allowed values
export type { IQorusAllowedValue };

/**
 * An allowed value, with the keys reqraft's pickers read.
 *
 * ts-toolkit 0.5.82 now declares all three on `IQorusAllowedValue`, so this is no
 * longer a placeholder waiting on a publish. It stays because two of the three are
 * WIDER here on purpose: the shared types are JSON-pure, since a form schema has to
 * survive the wire, while reqraft renders in React and lets a consumer hand it a
 * live `React.ElementType` for a tooltip's content or an action. Collapsing onto the
 * shared type would quietly take that away from every consumer. `depends_on` is the
 * same shape either way. Every key is optional, so a plain `IQorusAllowedValue` still
 * is one.
 */
export interface IReqraftAllowedValue extends IQorusAllowedValue {
  /** Offered only while every entry holds — a FIELD's `depends_on`, one level down. */
  depends_on?: (string | string[])[];
  /** A tooltip on the value's whole row in the picker. */
  tooltip?: TSelectFieldCollectionItemTooltip;
  /** Affordances inline with the value's name, where the row already has the height. */
  title_actions?: ISelectFieldCollectionItemAction[];
  /**
   * The groups the value is listed in, by name, in the full list of choices; how each is drawn is the field's
   * `allowed_values_groups`.
   */
  groups?: string[];
}

export interface IFormFieldProps<T extends TFormFieldType = TFormFieldType> extends Omit<
  IQorusFormFieldSchemaBase,
  'value' | 'default_value' | 'arg_schema' | 'element_type' | 'ui_element_type'
>, IWithReqoreSize {
  type?: T;
  value: TFormFieldValueType<T>;
  onChange: (value: TFormFieldValueType<T>, event?: unknown) => void;

  /** Field name — used by hash/list sub-renderers */
  name?: string;

  validateSelf?: boolean;
  onValidateChange?: (isValid: boolean) => void;

  /** Nested schema for hash/file Build tab — either an inline schema or a URL to fetch */
  arg_schema?: string | IQorusFormSchema;
  /** For list fields: the type of each element */
  element_type?: string;
  ui_element_type?: string;
  /** How the groups the allowed values are listed in are drawn — see `ISelectFieldCollectionGroup`. */
  allowed_values_groups?: TSelectFieldCollectionGroups;
  /** The field's own words for the row its picker offers the typed text by (`typed_value_label` in a form's schema). */
  typed_value_label?: string;
  /** Fixed allowed values for list items */
  element_allowed_values?: IQorusAllowedValue[];
  element_allowed_values_creatable?: boolean;

  fieldProps?: Record<string, any>;

  /**
   * How long a field that reports after a pause (a text, a number, a list) waits after the last edit (ms). `0`
   * reports every edit at once, for a form submitted the moment it is filled in. Each field has its own default.
   */
  debounceMs?: number;

  label?: IReqoreLabelProps['label'];
  labelPosition?: 'top' | 'left' | 'right' | 'bottom';
}

export const FormField = <T extends TFormFieldType>({
  type,
  onChange,
  value,
  fieldProps,
  label, // eslint-disable-line @typescript-eslint/no-unused-vars
  labelPosition = 'top', // eslint-disable-line @typescript-eslint/no-unused-vars
  allowed_values,
  allowed_values_creatable,
  allowed_values_groups,
  typed_value_label,
  arg_schema,
  element_type,
  ui_element_type,
  element_allowed_values,
  element_allowed_values_creatable,
  // Pulled out explicitly so they're properly typed for hash/list rendering
  name,
  display_name,
  readonly,
  size: fieldSize,
  // Destructured to prevent type conflicts when spreading into specific field components;
  // pass these through fieldProps if a specific field needs them.
  tags, // eslint-disable-line @typescript-eslint/no-unused-vars
  options, // eslint-disable-line @typescript-eslint/no-unused-vars
  ...rest
}: IFormFieldProps<T>) => {
  const fieldWords = useReqraftLabels().fields;
  // an item that cannot be picked is dimmed, as far as its name still reads
  const unavailableOpacity = useReadableOpacity(0.55);
  const id = useId();
  const selectedChoiceIntent = useSelectedChoiceIntent();
  const { schema: finalArgSchema, loading: argSchemaLoading } = useArgSchema(arg_schema);
  // a choice's description card: drawn as markdown, opened by a tap on touch (`descriptionTooltip`)
  const descriptions = useDescriptionTooltips();
  /* The size of a field's few choices, each a checkbox with its ⓘ beside it on a touch screen: `tiny` for a mouse,
     and at least Reqore's `small` for a finger, which `tiny` is too small to hit (BRAND_DESIGN §5). The ⓘ takes the
     group's size, so a choice and its ⓘ are always one size. */
  const choiceSize: TSizes = descriptions.tapToOpen ? 'small' : 'tiny';

  const handleChange = (value: TFormFieldValueType<T>, event?: unknown) => {
    onChange(value, event);
  };

  const renderField = (type: T) => {
    const renderType = stripSoftType(type as string) as string;

    // Multi-select consumes `allowed_values` directly as its option list and
    // is always an array value, so it must render even when the values are
    // fixed — unlike the single-value short-circuit below.
    if (renderType === 'multi-select' || renderType === 'select-array') {
      return (
        <MultiSelectFormField
          items={allowed_values ?? []}
          value={(value as unknown[]) ?? []}
          onChange={(selected) => handleChange(selected as TFormFieldValueType<T>)}
          canCreateItems={allowed_values_creatable || !size(allowed_values)}
          typedValueLabel={typed_value_label}
          disabled={(rest as { disabled?: boolean }).disabled}
          size={fieldSize}
        />
      );
    }

    // When allowed_values are set without creatable, hide the raw field
    if (allowed_values?.length && !allowed_values_creatable) {
      return null;
    }

    // A creatable string field's value is held by the chip picker that
    // `renderAllowedValues` draws below, so a raw field here would be a second
    // control for the same value.
    if (rendersCreatableValueSelect(renderType, allowed_values_creatable, allowed_values)) {
      return null;
    }

    switch (renderType) {
      case 'string':
        return (
          <StringFormField
            {...rest}
            {...(fieldProps as IFormFieldProps<'string'>['fieldProps'])}
            onChange={(value: string) => handleChange(value as TFormFieldValueType<T>)}
            value={value as TFormFieldValueType<T>}
            id={id}
          />
        );

      case 'bool':
      case 'boolean':
        return (
          <BooleanFormField
            {...rest}
            {...(fieldProps as IFormFieldProps<'bool'>['fieldProps'])}
            checked={value as boolean}
            onChange={(checked) => {
              handleChange(checked as TFormFieldValueType<T>);
            }}
            id={id}
          />
        );

      case 'timeout':
        return (
          <TimeoutFormField
            {...(fieldProps as any)}
            value={value as number}
            onChange={(val) => handleChange(val as TFormFieldValueType<T>)}
            disabled={(rest as { disabled?: boolean }).disabled}
            readOnly={readonly}
            size={fieldSize}
          />
        );

      case 'int':
      case 'integer':
      case 'float':
      case 'number':
        return (
          <NumberFormField
            {...rest}
            {...(fieldProps as IFormFieldProps<'int'>['fieldProps'])}
            value={value as number}
            onChange={(value) => {
              handleChange(value as TFormFieldValueType<T>);
            }}
            id={id}
          />
        );

      case 'rgbcolor':
        return (
          <ColorFormField
            {...(fieldProps as IFormFieldProps<'rgbcolor'>['fieldProps'])}
            value={value as IColorFormFieldProps['value']}
            onChange={(color) => {
              handleChange(color as TFormFieldValueType<T>);
            }}
            disabled={(rest as { disabled?: boolean }).disabled}
            readOnly={readonly}
            size={fieldSize}
          />
        );

      case 'long-string':
      case 'binary':
        return (
          <LongStringFormField
            {...rest}
            {...(fieldProps as IFormFieldProps<'long-string'>['fieldProps'])}
            value={value as TFormFieldValueType<T>}
            onChange={(selected) => {
              handleChange(selected as TFormFieldValueType<T>);
            }}
            id={id}
          />
        );

      case 'markdown':
        return (
          <MarkdownFormField
            {...rest}
            {...(fieldProps as any)}
            value={value as TFormFieldValueType<T>}
            onChange={(selected) => {
              handleChange(selected as TFormFieldValueType<T>);
            }}
            id={id}
          />
        );

      case 'cron':
        return (
          <CronFormField
            {...rest}
            {...(fieldProps as any)}
            value={value as TFormFieldValueType<T>}
            onChange={(selected) => {
              handleChange(selected as TFormFieldValueType<T>);
            }}
            // give id to first element to make htmlFor works.
            inputProps={[{ id }]}
          />
        );

      case 'richtext':
        return (
          <RichTextFormField
            {...rest}
            {...(fieldProps as IFormFieldProps<'richtext'>['fieldProps'])}
            value={value as TFormFieldValueType<T>}
            onChange={(val) => {
              handleChange(val as TFormFieldValueType<T>);
            }}
          />
        );

      case 'date':
        return (
          <DateFormField
            {...rest}
            {...(fieldProps as IFormFieldProps<'date'>['fieldProps'])}
            value={value as TFormFieldValueType<T>}
            onChange={(val) => {
              handleChange(val as TFormFieldValueType<T>);
            }}
          />
        );

      case 'file':
        return (
          <ReqraftFileFormField
            {...rest}
            {...(fieldProps as IFormFieldProps<'file'>['fieldProps'])}
            value={value as IFileFormFieldValue}
            argSchema={finalArgSchema}
            argSchemaLoading={argSchemaLoading}
            onChange={(val) => {
              handleChange(val as TFormFieldValueType<T>);
            }}
          />
        );

      case 'select':
      case 'select-string':
      case 'enum':
        return (
          <SelectFormField
            {...rest}
            {...(fieldProps as any)}
            value={value}
            onChange={(val) => {
              handleChange(val as TFormFieldValueType<T>);
            }}
            fluid
          />
        );

      case 'byte-size':
        return (
          <ByteSizeFormField
            {...(fieldProps as any)}
            value={value as string}
            onChange={(val) => handleChange(val as TFormFieldValueType<T>)}
            disabled={(rest as { disabled?: boolean }).disabled}
            readOnly={readonly}
            size={fieldSize}
          />
        );

      case 'url':
        return (
          <UrlFormField
            {...rest}
            {...(fieldProps as any)}
            value={value as string}
            onChange={(val) => handleChange(val as TFormFieldValueType<T>)}
            size={fieldSize as any}
          />
        );

      case 'hash': {
        if (argSchemaLoading) {
          // A hash renders a nested FORM, so it waits in the shape of one.
          return <FormFieldsSkeleton rows={2} reason='arg-schema' />;
        }
        if (finalArgSchema) {
          return (
            <FormEngine
              name={name || id}
              options={finalArgSchema}
              value={value as any}
              onChange={(_name, val) => handleChange(val as TFormFieldValueType<T>)}
              flat={false}
              wrapperPadding='bottom'
              columns={1}
              minColumnWidth='150px'
              size={fieldSize}
              disabled={rest.disabled}
            />
          );
        }
        // No schema — YAML object editor
        const hashYaml = value ? typedToYaml({ type: 'hash', value }) : undefined;
        return (
          <ReqraftObjectFormField
            value={hashYaml}
            onChange={(val) => handleChange(val as TFormFieldValueType<T>)}
            type='object'
            dataType='yaml'
            resultDataType='yaml'
            name={name}
            disabled={rest.disabled}
            size={fieldSize}
          />
        );
      }

      case 'list': {
        const effectiveElementType = ui_element_type || element_type;

        // Fixed allowed values with no creatability → checkbox/multiselect
        if (size(element_allowed_values) && !element_allowed_values_creatable) {
          const formatToServer = (vals: unknown[]) =>
            (vals || []).map((v) => {
              const match = element_allowed_values.find((ev) => isEqual(allowedValueOf(ev), v));
              return { value: v, type: match?.value?.type ?? effectiveElementType };
            });
          const formatFromServer = (vals: unknown[]) =>
            (vals as Array<{ value?: unknown }>).map((item) => item?.value);
          const serverValue = formatFromServer((value as unknown[]) || []);

          if (element_allowed_values.length <= 3) {
            return (
              <ReqoreControlGroup vertical size={choiceSize}>
                {element_allowed_values.map((item, index) => {
                  // its value and its name however the entry is written: an envelope, a bare value or a name
                  const itemValue = allowedValueOf(item);
                  const checked = serverValue.some((v) => isEqual(v, itemValue));
                  const label = allowedValueName(item);
                  // with a mouse, the hover; on a touch screen, an ⓘ beside the box, whose tap only ticks it
                  const described = describedControl(item.short_desc || item.desc, descriptions, label);
                  return besideItsInfo(
                    <ReqoreCheckbox
                      margin='right'
                      label={label}
                      tooltip={described.tooltip}
                      checked={checked}
                      intent={selectedChoiceIntent(checked)}
                      onClick={() => {
                        const next =
                          checked ?
                            serverValue.filter((v) => !isEqual(v, itemValue))
                          : [...serverValue, itemValue];
                        handleChange(formatToServer(next) as TFormFieldValueType<T>);
                      }}
                    />,
                    described.info,
                    index
                  );
                })}
              </ReqoreControlGroup>
            );
          }

          return (
            <MultiSelectFormField
              items={element_allowed_values}
              value={serverValue}
              onChange={(selected) =>
                handleChange(formatToServer(selected) as TFormFieldValueType<T>)
              }
              disabled={rest.disabled}
              size={fieldSize}
            />
          );
        }

        // Has element_type → ArrayAutoField for typed items
        if (effectiveElementType) {
          const rawValues = ((value as unknown[]) || []).map((item: any) => item?.value ?? item);
          return (
            <ArrayAutoField
              name={name || id}
              display_name={display_name}
              value={rawValues}
              type={effectiveElementType}
              arg_schema={finalArgSchema}
              allowed_values={element_allowed_values}
              allowed_values_creatable={element_allowed_values_creatable}
              disabled={rest.disabled}
              readOnly={readonly}
              size={fieldSize}
              debounceMs={rest.debounceMs}
              onChange={(_name, vals) => {
                if (!size(vals)) {
                  handleChange(undefined as TFormFieldValueType<T>);
                  return;
                }
                handleChange(
                  (vals || []).map((v) => ({
                    value: v,
                    type: effectiveElementType,
                  })) as TFormFieldValueType<T>
                );
              }}
              renderItem={({ value: itemVal, onChange: onItemChange, type: itemType, ...itemRest }) => (
                <FormField
                  {...(itemRest as any)}
                  // an item reports as the list does: at once when the form asks for no pause
                  debounceMs={rest.debounceMs}
                  type={mapQorusTypeToFormFieldType(itemType || 'string') as T}
                  value={itemVal as TFormFieldValueType<T>}
                  onChange={(v) => onItemChange(v)}
                />
              )}
            />
          );
        }

        // No element constraints — YAML array editor
        const listYaml = value ? typedToYaml({ type: 'list', value }) : undefined;
        return (
          <ReqraftObjectFormField
            value={listYaml}
            onChange={(val) => handleChange(val as TFormFieldValueType<T>)}
            type='array'
            dataType='yaml'
            resultDataType='yaml'
            name={name}
            disabled={rest.disabled}
            size={fieldSize}
          />
        );
      }

      case 'auto':
      case 'any':
        return (
          <AutoFormField
            {...rest}
            {...(fieldProps as any)}
            type={type as string}
            defaultType={type as string}
            value={value}
            onChange={(_name, val) => handleChange(val as TFormFieldValueType<T>)}
            arg_schema={finalArgSchema}
            element_type={element_type}
            ui_element_type={ui_element_type}
            display_name={display_name}
            name={name}
            readonly={readonly}
            size={fieldSize}
          />
        );

      case 'schema-definition':
        return (
          <SchemaDefinitionEditor
            {...(fieldProps as any)}
            value={value as IDataSchemaDefinition | undefined}
            onChange={(definition) => handleChange(definition as TFormFieldValueType<T>)}
            readOnly={readonly || (rest as { disabled?: boolean }).disabled}
          />
        );

      default:
        return null;
    }
  };

  /* Resolved once for the whole list, against the form this field stands in:
     the value's own `depends_on`, and a refusal the server had already decided.
     Values that gate on nothing cost nothing — see the hook. */
  const availability = useAllowedValueAvailability(allowed_values as IReqraftAllowedValue[]);

  /**
   * Maps an IQorusAllowedValue to the shape SelectFormField / checkboxes expect.
   * The actual selectable value lives at item.value.value (the wrapper has type metadata).
   *
   * The list used to be a whitelist of eleven keys, which silently dropped the
   * row affordances (`tooltip`, `title_actions`) and `metadata` — so a host that
   * built them, as the host's kind picker does, had to hand its items straight to
   * `SelectFormField` and bypass this renderer altogether to keep them.
   */
  const mapAllowedValue = (item: IQorusAllowedValue, index = -1): ISelectFieldCollectionItem => {
    const extended = item as IReqraftAllowedValue;
    const resolved = availability[index];

    return {
      // its name and its value however the entry is written: an envelope, a bare value or a name
      display_name: allowedValueName(item),
      short_desc: item.short_desc,
      desc: item.desc,
      icon: item.icon,
      image: item.image,
      badge: item.badge as TReqoreBadge,
      intent: item.intent,
      messages: item.messages,
      actions: item.actions,
      title_actions: extended.title_actions,
      tooltip: extended.tooltip,
      groups: extended.groups,
      metadata: item.metadata,
      // Both sources of a refusal end up here, as one state: the click handler
      // is dropped and the reason is printed, whichever of them decided.
      disabled: item.disabled || resolved?.available === false,
      unavailable:
        resolved && !resolved.available ?
          { title: resolved.title, content: resolved.reason as string, intent: resolved.intent }
        : undefined,
      value: allowedValueOf(item),
    };
  };

  /**
   * Renders the allowed-values picker.
   *
   * - Not creatable: ≤3 → checkboxes with selection, >3 → dropdown with selection
   * - Creatable: minimal suggestion picker with no value (resets after selection)
   */
  const renderAllowedValues = () => {
    if (!allowed_values?.length) return null;

    // Multi-select renders its own picker from allowed_values in renderField;
    // don't also render the single-value allowed-values control.
    if ((type as string) === 'multi-select' || (type as string) === 'select-array') return null;

    // the field's own placeholder: what a select holding its value says while it holds none
    const ownPlaceholder =
      (fieldProps as { placeholder?: string } | undefined)?.placeholder ??
      (rest as { placeholder?: string }).placeholder;

    // Creatable, and the value fits a chip: ONE control that both holds the
    // value and offers the candidates. The raw field above stood down for it.
    if (
      rendersCreatableValueSelect(
        stripSoftType(type as string),
        allowed_values_creatable,
        allowed_values
      )
    ) {
      return (
        <SelectFormField
          items={allowed_values.map(mapAllowedValue)}
          groups={allowed_values_groups}
          value={value}
          onChange={(val) => handleChange(val as TFormFieldValueType<T>)}
          canCreateItems
          typedValueLabel={typed_value_label}
          fluid
          size={fieldSize}
          disabled={(rest as { disabled?: boolean }).disabled}
          placeholder={ownPlaceholder}
        />
      );
    }

    // Creatable but not chip-shaped: "Saved & suggested values" style — the
    // raw field holds the value, and a pick replaces it
    if (allowed_values_creatable) {
      return (
        <SelectFormField
          items={allowed_values.map(mapAllowedValue)}
          groups={allowed_values_groups}
          // a pick replaces what the field holds, and the list ticks the suggestion it holds
          markedValue={heldAllowedValue(value, allowed_values)}
          onChange={(val) => handleChange(val as TFormFieldValueType<T>)}
          placeholder={fieldWords.savedAndSuggestedValues}
          minimal
          icon='SaveFill'
          fluid
          hideItemCount
          forceDropdown={
            (fieldProps as { forceDropdown?: boolean } | undefined)?.forceDropdown ??
            (rest as { forceDropdown?: boolean }).forceDropdown
          }
        />
      );
    }

    // Non-creatable ≤3: checkboxes that track the current value
    if (allowed_values.length <= 3) {
      return (
        <ReqoreControlGroup vertical size={choiceSize}>
          <ChoiceGroupHeading>
            {/* Headed by the field's own name; "Select one:" only when it has
                none. Same rule as FieldAllowedValuesCheckGroup. */}
            {display_name ? `${display_name}:` : fieldWords.selectOne}
          </ChoiceGroupHeading>
          {allowed_values.map((item, index) => {
            // its value and its name however the entry is written: an envelope, a bare value or a name
            const itemValue = allowedValueOf(item);
            const checked = isEqual(value, itemValue);
            const mapped = mapAllowedValue(item, index);
            const unavailable = getSelectItemUnavailability(mapped);
            const label = allowedValueName(item);
            // with a mouse, the hover; on a touch screen, an ⓘ beside the box, whose tap only ticks it
            const described = describedControl(getSelectItemShortDescription(mapped), descriptions, label);
            return besideItsInfo(
              <ReqoreCheckbox
                margin='right'
                label={label}
                // one choice, a radio in its own group; a picture beside the name, the radio kept
                type='radio'
                name={`${id}-choice`}
                {...pictureBesideTheName(
                  item.image,
                  choiceSize,
                  choicePictureState(
                    checked,
                    allowed_values.some((choice) => isEqual(value, allowedValueOf(choice)))
                  )
                )}
                tooltip={described.tooltip}
                /* The reason is IN the row, not only on its hover: a checkbox
                   has no body to bury it in, and a hover is the one affordance
                   a touch screen and a keyboard never reach. */
                description={unavailable?.content}
                className={unavailable ? UNAVAILABLE_ITEM_CLASS : undefined}
                /* Never reqore's `disabled` — it applies `DisabledElement`
                   (`pointer-events: none`), which would take the tooltip with
                   it. Dropping the handler is what makes the box inert; the
                   `disabled` this used to pass was the ITEM's, and it was the
                   one path in the picker family that destroyed its own
                   explanation. */
                /* `labelEffect`, not `effect`: a non-switch `ReqoreCheckbox`
                   destructures `effect` out and never applies it — it reaches
                   only the switch rendering — so the dimming this asked for
                   never appeared at all. And the NAME is the right thing to
                   dim: `description` carries the reason, and a reason has to
                   stay readable. Same rule the collection rows follow. */
                labelEffect={unavailable ? { opacity: unavailableOpacity } : undefined}
                /* `cursor: not-allowed` from reqore's own `ReadOnlyElement`
                   rather than a hand-rolled inline style. It leaves the
                   pointer events intact, which is what the tooltip is read
                   through; it does NOT withhold `onClick`, but this row
                   already withholds it below, so it is purely additive. */
                readOnly={!!unavailable}
                uncheckedIcon={unavailable ? 'LockLine' : undefined}
                checked={checked}
                intent={selectedChoiceIntent(checked)}
                onClick={
                  unavailable ? undefined : (
                    () => handleChange((checked ? undefined : itemValue) as TFormFieldValueType<T>)
                  )
                }
              />,
              described.info,
              index
            );
          })}
        </ReqoreControlGroup>
      );
    }

    // Non-creatable >3: dropdown that tracks the current value
    return (
      <SelectFormField
        items={allowed_values.map(mapAllowedValue)}
        groups={allowed_values_groups}
        value={value}
        onChange={(val) => handleChange(val as TFormFieldValueType<T>)}
        placeholder={ownPlaceholder}
        fluid
        forceDropdown={
          (fieldProps as { forceDropdown?: boolean } | undefined)?.forceDropdown ??
          (rest as { forceDropdown?: boolean }).forceDropdown
        }
      />
    );
  };

  return (
    <ReqoreControlGroup vertical fluid>
      {renderField(type)}
      {renderAllowedValues()}
    </ReqoreControlGroup>
  );
};
