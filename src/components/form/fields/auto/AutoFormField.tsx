import { containsSensitiveField, formatOptionValue, hostValuePreview } from '../../engine/readFirst';
import { useFormValueLabel } from '../../engine/valueLabel';
// Verbatim port of qorus-ide `src/components/Field/auto.tsx` — keep edits to
// the documented seams (leaf-API `onChange` adaptation, `query()`/`FormEngine`
// swaps) so it stays in sync with the IDE. Intentionally-unported IDE types
// and the full seam list live in `.tasks/FIELD_STACK_REPORT.md`.
import {
  ReqoreButton,
  ReqoreControlGroup,
  ReqoreErrorBoundary,
  ReqoreMessage,
  ReqoreTag,
} from '@qoretechnologies/reqore';
import { IReqoreEffect } from '@qoretechnologies/reqore/dist/components/Effect';
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { IWithReqoreSize } from '@qoretechnologies/reqore/dist/types/global';
import { IQorusFormField, TQorusFormFieldSchema, TQorusType } from '@qoretechnologies/ts-toolkit';
import { isEqual, size, uniqBy } from 'lodash';
import React, { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useUpdateEffect } from 'react-use';
import useMount from 'react-use/lib/useMount';
import { typedToYaml, yamlToTyped } from '../../../../helpers/common';
import { allowedValueName, allowedValueOf } from '../../../../helpers/allowedValues';
import { getListElementValue } from '../../../../helpers/options';
import { isSingleLineStringType } from '../../../../helpers/singleLineString';
import {
  getTypeFromValue,
  getValueOrDefaultValue,
} from '../../../../helpers/validations';
import { useWhyDidYouUpdate } from '../../../../hooks/useWhyDidYouUpdate';
import { isQueryCancelled, query } from '../../../../utils/fetch';
import { DpqlEditor } from '../../../dpqlEditor';
import { FormEngine, IFormAttention, IOptionsSchema } from '../../engine/FormEngine';
import {
  DRAWS_OWN_CHOICES_TYPES,
  FieldAllowedValues,
  FieldAllowedValuesCheckGroup,
  rendersCreatableValueSelect,
} from '../allowed-values/AllowedValues';
import { ArrayAuto } from '../array/ArrayAuto';
import BooleanFormField, { yesNoShown } from '../boolean/Boolean';
import { ByteSizeFormField } from '../byte-size/ByteSize';
import { TimeoutFormField } from '../timeout/Timeout';
import ColorFormField from '../color/Color';
import CronFormField from '../cron/Cron';
import { DateFormField } from '../date/Date';
import { IFileFormFieldValue, ReqraftFileFormField } from '../file/File';
import { withCodeFont } from '../codeFont';
import LongStringFormField from '../long-string/LongString';
import MarkdownFormField from '../markdown/Markdown';
import { MultiSelectFormField } from '../multi-select/MultiSelectFormField';
import NumberFormField, { numberKindOf } from '../number/Number';
import { objectDataOf, ReqraftObjectFormField } from '../object/Object';
import RadioGroupFormField from '../radio-group/RadioGroup';
import { RichTextFormField } from '../rich-text/RichText';
import { SchemaDefinitionEditor } from '../schema-definition';
import { useHostEditorValue } from './hostEditorValue';
import { IDataSchemaDefinition } from '../schema-definition/types';
import { ISelectFormFieldItem, SelectFormField } from '../select/Select';
import type { TSelectFieldCollectionGroups } from '../select/SelectCollection';
import { StringFormField } from '../string/String';
import { UrlFormField } from '../url/Url';
import { FormFieldsSkeleton } from '../../engine/FormFieldsSkeleton';
import { isUntypedOptionType } from '../../../../helpers/optionUiTypes';
import { getQorusTypes, qorusTypeEntry } from '../../../../helpers/qorusTypeCatalogue';
import { reqraftLabels, useReqraftLabels } from '../../../../helpers/reqraftLabels';

/** UI superset of `TQorusType` — the IDE's `Field/systemOptions` `IQorusType`. */
export type IQorusType = TQorusType | string;

export interface IAutoFieldProps
  extends
    IWithReqoreSize,
    Omit<
      TQorusFormFieldSchema,
      'get_message' | 'return_message' | 'on_change' | 'type' | 'arg_schema' | 'ui_type'
    > {
  name?: string;
  /**
   * The editor the schema asks for. Optional here although the shared
   * descriptor requires it: the field renders from `type` / `defaultType` when
   * there is none, and reads this only to pick an override or a special editor.
   */
  ui_type?: IQorusType;
  value?: any;
  default_value?: any;
  type?: IQorusType;
  /**
   * The base data type of the field's values, which Qorus gives with every field (`string` for an email address,
   * `int` for a timeout): a field of a type this field has no editor of is edited as its base type.
   */
  base_type?: string;
  /**
   * The base data type of a list's elements, which Qorus gives with every list field (`string` for a list of email
   * addresses): an element of a type this field has no editor of is edited as its base type.
   */
  element_base_type?: string;
  /**
   * The value changed. The fourth argument says whether it is an expression, as every field's `onChange` does
   * (TemplateField, the form engine and the expression builder read it so): a value this field edits itself is not
   * one; a host editor (`componentOverrides`) says for its own.
   */
  onChange?: (name: string, value: any, type?: IQorusType, isFunction?: boolean) => void;
  /** From IDE FieldWrapper `IField` — lets `type-depends-on` query sibling fields. */
  requestFieldData?: (name: string, key: string) => any;
  canBeNull?: boolean;
  disabled?: boolean;
  readonly?: boolean;
  uniqueName?: string;

  arg_schema?: string | IOptionsSchema;
  /** Render the arg_schema sub-form in compact (read-first) mode, matching the
   *  parent engine. */
  compact?: boolean;
  /** Open the arg_schema sub-form's first attention row on mount, without taking
   *  focus — see FormEngine's `expandFirstRequired`. Set by ArrayAuto on a
   *  just-added row so its required choice is visible without a second click. */
  expandFirstRequired?: boolean;
  /** What the arg_schema sub-form still needs, as its form reports it (see
   *  FormEngine's `onAttentionChange`). Set by ArrayAuto, whose item header says
   *  it in the calm look, where the sub-form draws no readiness line of its own. */
  onSubFormAttentionChange?: (attention: IFormAttention) => void;
  path?: string;
  column?: boolean;
  level?: number;
  defaultType?: IQorusType;
  defaultInternalType?: IQorusType;
  /**
   * @deprecated Inert: the type picker never offers a soft type (see
   * `getImmediateValueTypes`). Kept so existing callers still compile.
   */
  noSoft?: boolean;

  /** SEAM: inert in reqraft — saved-values storage is IDE-only. */
  allowSaving?: boolean;
  /** SEAM: inert in reqraft — saved-values storage is IDE-only. */
  showSavedValues?: boolean;
  /**
   * How the groups this field's values are listed in (`groups` on each allowed value) are drawn in its picker: a
   * heading's label and icon, the groups' order (`sort`), and which start folded (`collapsed`; a folded group opens
   * while a search runs). See `ISelectFieldCollectionGroup`.
   */
  allowed_values_groups?: TSelectFieldCollectionGroups;
  /** The field's own words for the row its picker offers the typed text by (`typed_value_label` in a form's schema). */
  typed_value_label?: string;

  app?: string;
  action?: string;

  isConfigItem?: boolean;
  isVariable?: boolean;
  disableSearchOptions?: boolean;
  disableManagement?: boolean;

  allowedTypes?: { name: IQorusType; display_name?: string }[];
  allowTemplates?: boolean;

  fluid?: boolean;

  showDescription?: boolean;

  templates?: IReqoreFormTemplates;
  metadata?: ISelectFormFieldItem['metadata'];

  /**
   * SEAM (reqraft): per-type editor injection — checked by `type` /
   * `ui_type` before the built-in switch. The IDE re-injects its own
   * editors (InterfaceSelector, ConnectorField, CodeEditor, …) here at the
   * dedupe phase; without an override those types render the verbatim
   * "Unknown type!" tag.
   */
  componentOverrides?: Record<string, React.FC<any>>;
  /** Original schema supplied to the host value formatter. */
  valueLabelSchema?: TQorusFormFieldSchema;
  /** Suppresses AutoFormField's own type picker when a parent (such as FormEngine) renders it. */
  hideTypePicker?: boolean;
  /** Trailing controls rendered on the same top row as the open-type selector so the field below keeps full width. */
  pickerTrailing?: React.ReactNode;
  /** Keeps text editing multiline even when the stored value's concrete type is `string` (open-type options). */
  multilineText?: boolean;

  [key: string]: any;
}

/**
 * The types the picker offers for a value typed into this field.
 *
 * No Qore soft type (`softint`, `softstring`, `softlist`, …) is among them. A
 * soft type is a DECLARATION: it says that whatever a variable or parameter is
 * given is converted to the base type. A value typed in here is already a
 * literal of the type its editor makes, so there is nothing to convert and no
 * editor of its own to draw — the picker used to offer them anyway, and each
 * one drew "Unknown type!".
 */
export const getImmediateValueTypes = (): { name: IQorusType; display_name: string }[] => {
  // what each is called, in the host's words (`setReqraftLabels`, `fields.valueTypes`), read when it is asked for
  const names = reqraftLabels().fields.valueTypes;
  return IMMEDIATE_VALUE_TYPES.map((name) => ({ name, display_name: names[name] ?? name }));
};

/**
 * Readable label for a type shown on the open-type selector button, including
 * concrete stored types outside the 9 immediate choices (such as `number` →
 * "Number" and `richtext` → "Rich text") so the trigger never displays a raw code.
 */
export const getImmediateValueTypeLabel = (typeName: string | undefined): string | undefined => {
  if (!typeName) {
    return undefined;
  }
  const normalized = editorTypeOf(typeName);
  const names = reqraftLabels().fields.valueTypes;
  return names[normalized] ?? qorusTypeEntry(getQorusTypes(), normalized)?.display_name ?? undefined;
};

/** The types a value typed into the field can be, common ones first, in the order the picker lists them. */
const IMMEDIATE_VALUE_TYPES: IQorusType[] = [
  'string',
  'int',
  'float',
  'bool',
  'date',
  'list',
  'hash',
  'rgbcolor',
  'binary',
];

/** @deprecated Use `getImmediateValueTypes()`; every picker now offers this list. */
export const DefaultNoSoftTypes = getImmediateValueTypes();

/**
 * The type a value is EDITED as: a soft type is edited as its base type.
 *
 * A soft type still reaches this field from data saved before the picker
 * stopped offering them, and from a declared type the server sends (an option
 * or a config item declared `softint`). It is shown and edited as the base
 * type it converts to, so that value keeps its editor; the declared type
 * itself is left as it is and is what the field reports back.
 */
export const editorTypeOf = <T extends string | undefined | null>(type: T): T =>
  (typeof type === 'string' && /^soft[a-z]/.test(type) ? type.slice(4) : type) as T;

/** Whole number as typed: optional sign and digits. */
const LOSSLESS_WHOLE_NUMBER = /^[-+]?\d+$/;
/** Decimal number as typed: optional sign, digits with optional point, optional exponent. */
const LOSSLESS_DECIMAL_NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
/** Strict ISO 8601 date (`YYYY-MM-DD`) or datetime (`YYYY-MM-DDTHH:mm[:ss[.sss]][Z|±HH:MM]`). */
const LOSSLESS_ISO_DATE =
  /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

const isValidIsoDateString = (text: string): boolean => {
  const match = LOSSLESS_ISO_DATE.exec(text);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return false;
  }
  if (match[4] !== undefined) {
    const hour = Number(match[4]);
    const minute = Number(match[5]);
    const second = match[6] !== undefined ? Number(match[6]) : 0;
    if (hour > 23 || minute > 59 || second > 59) {
      return false;
    }
  }
  return !Number.isNaN(Date.parse(text.replace(' ', 'T')));
};

/**
 * Converts a held value to `nextType` when it fits without loss; otherwise
 * returns `undefined` so the new editor starts empty instead of silently
 * truncating or coercing incompatible data.
 *
 * Examples:
 * - `"42"` -> `int`: `42`; `"4.2"` -> `int`: `undefined`
 * - `"4.2"` / `42` -> `float`: `4.2` / `42`
 * - `"true"` / `"false"` -> `bool`: `true` / `false`
 * - ISO date string -> `date`: kept; `"42"` / `"hello"` -> `date`: `undefined`
 * - Any single scalar (`string`, `number`, `boolean`, `Date`) -> `string`: text
 * - Composite values (`hash`, `list`, `rgbcolor`) -> `string`: `undefined`
 */
export const convertValueForTypeChange = (
  value: unknown,
  nextType: string | undefined,
  currentType?: string
): unknown => {
  if (value === undefined || value === null || !nextType) {
    return undefined;
  }
  const target = editorTypeOf(nextType);
  const current = editorTypeOf(currentType);

  switch (target) {
    case 'int': {
      if (typeof value === 'number') {
        return Number.isSafeInteger(value) ? (Object.is(value, -0) ? 0 : value) : undefined;
      }
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!LOSSLESS_WHOLE_NUMBER.test(trimmed)) {
          return undefined;
        }
        const parsed = Number(trimmed);
        return Number.isSafeInteger(parsed) ? (Object.is(parsed, -0) ? 0 : parsed) : undefined;
      }
      return undefined;
    }
    case 'float':
    case 'number': {
      if (typeof value === 'number') {
        return Number.isFinite(value) ? (Object.is(value, -0) ? 0 : value) : undefined;
      }
      if (typeof value === 'string') {
        const trimmed = value.trim();
        if (!LOSSLESS_DECIMAL_NUMBER.test(trimmed)) {
          return undefined;
        }
        const parsed = Number(trimmed);
        return Number.isFinite(parsed) ? (Object.is(parsed, -0) ? 0 : parsed) : undefined;
      }
      return undefined;
    }
    case 'bool': {
      if (typeof value === 'boolean') {
        return value;
      }
      if (typeof value === 'string') {
        const lower = value.trim().toLowerCase();
        if (lower === 'true') return true;
        if (lower === 'false') return false;
      }
      return undefined;
    }
    case 'date': {
      if (value instanceof Date) {
        return !Number.isNaN(value.getTime()) ? value.toISOString() : undefined;
      }
      if (typeof value === 'string') {
        const trimmed = value.trim();
        return isValidIsoDateString(trimmed) ? trimmed : undefined;
      }
      return undefined;
    }
    case 'string':
    case 'long-string': {
      if (typeof value === 'string') {
        return value === '' ? undefined : value;
      }
      if (typeof value === 'number') {
        return Number.isFinite(value) ? String(Object.is(value, -0) ? 0 : value) : undefined;
      }
      if (typeof value === 'boolean') {
        return value ? 'true' : 'false';
      }
      if (value instanceof Date) {
        return !Number.isNaN(value.getTime()) ? value.toISOString() : undefined;
      }
      return undefined;
    }
    case 'list':
      return Array.isArray(value) ? value : undefined;
    case 'hash':
      return typeof value === 'object' &&
        !Array.isArray(value) &&
        !(value instanceof Date) &&
        current !== 'rgbcolor' ?
          value
        : undefined;
    case 'rgbcolor':
      return typeof value === 'object' &&
        !Array.isArray(value) &&
        'r' in value &&
        'g' in value &&
        'b' in value ?
          value
        : undefined;
    case 'binary':
      return current === 'binary' && typeof value === 'string' && value !== '' ? value : undefined;
    default:
      return current && current === target ? value : undefined;
  }
};

/**
 * The type a field is declared as (`type`) and the type its value is edited as (`internalType`), as it
 * mounts: the declared `defaultType`, or the value's own type where none is declared; an untyped field
 * holding a value is edited as that value's type, unless `defaultInternalType` says otherwise.
 *
 * Both are known from the field's props, so the field is drawn with them from its first render. It was
 * drawn first as the untyped `any` and given them only after it had mounted: for that first render a
 * rich-text value - a document, not text - was put through the untyped field's text editor, which
 * wrote it as `[object Object]` (reqraft's expression builder, an `in(...)` operand holding rich text).
 */
export const resolveAutoFieldTypes = (
  defaultType: IQorusType | undefined,
  defaultInternalType: IQorusType | undefined,
  value: unknown
): { type: IQorusType; internalType: IQorusType } => {
  const hasRuntimeValue = value !== undefined && value !== null && value !== '';
  const type: IQorusType =
    (defaultType && (defaultType.replace(/"/g, '').trim() as IQorusType)) ||
    (getTypeFromValue(value) as IQorusType);
  const internalType: IQorusType =
    hasRuntimeValue && isUntypedOptionType(type) && !defaultInternalType ?
      (getTypeFromValue(value) as IQorusType)
    : defaultInternalType || type;

  return { type, internalType };
};

/** The stored type on a `{ type, value }` list-element envelope, if present. */
const getListElementType = (element: unknown): string | undefined =>
  element &&
  typeof element === 'object' &&
  !Array.isArray(element) &&
  'type' in element &&
  typeof (element as { type?: unknown }).type === 'string' ?
    (element as { type: string }).type
  : undefined;

function AutoField<T = any>({
  name,
  onChange,
  value,
  default_value,
  defaultType,
  defaultInternalType,
  requestFieldData,
  type,
  // read by the editor choice alone; destructured so it does not land on the editors' DOM through `...rest`
  base_type,
  // a list's elements' base type, handed to each element's field as its `base_type`
  element_base_type,
  // Inert (deprecated); destructured so it does not land in `...rest`.
  noSoft, // eslint-disable-line @typescript-eslint/no-unused-vars
  path,
  arg_schema,
  compact,
  column,
  level = 0,
  canBeNull,
  isConfigItem,
  isVariable,
  allowedTypes,
  element_type,
  ui_element_type,
  disableManagement,
  allowSaving,
  showSavedValues,
  uniqueName,
  componentOverrides,
  // Scope forwarding: destructure so it does NOT
  // land in `...rest` — otherwise the primitive field renderers spread
  // rest onto DOM nodes and React warns about the unknown attribute.
  // Only the nested arg_schema mount sites re-forward this into their
  // sub-forms explicitly.
  inheritedFromParent,
  // Destructured for the same reason as `inheritedFromParent`: only the nested
  // sub-form mount site consumes it, and leaving it in `...rest` would spread an
  // unknown attribute onto the primitive field renderers' DOM nodes.
  expandFirstRequired,
  // Same reason again: only the nested sub-form consumes it.
  onSubFormAttentionChange,
  valueLabelSchema,
  hideTypePicker,
  pickerTrailing,
  multilineText,
  ...rest
}: IAutoFieldProps & T) {
  const formatValue = useFormValueLabel();
  const fieldWords = useReqraftLabels().fields;
  // drawn as declared from the first render; see `resolveAutoFieldTypes`
  const [mountTypes] = useState(() =>
    resolveAutoFieldTypes(defaultType ?? type, defaultInternalType, value)
  );
  const [currentType, setType] = useState<IQorusType>(mountTypes.type);
  const [storedInternalType, setInternalType] = useState<IQorusType>(mountTypes.internalType);
  // What the value is edited as; see `editorTypeOf`.
  const currentInternalType = editorTypeOf(storedInternalType);
  const [isSetToNull, setIsSetToNull] = useState<boolean>(false);
  const [finalArgSchema, setFinalArgSchema] = useState<IOptionsSchema>(
    typeof arg_schema === 'string' ? undefined : arg_schema
  );
  const [error, setError] = useState<string>();
  /* What a host editor (`componentOverrides`) is handed and how its reports go on: see `useHostEditorValue`.
     Its `onChange` is one function for the life of the field - a new one with each render of the form
     restarted the pause a host editor waits for before it reports, so under load it never reported. */
  const hostEditor = useHostEditorValue(value);
  const hostEditorReport =
    useRef<(val: any, emittedType?: IQorusType, emittedIsFunction?: boolean) => void>();
  const handleHostEditorChange = useCallback(
    (val: any, emittedType?: IQorusType, emittedIsFunction?: boolean) =>
      hostEditorReport.current?.(val, emittedType, emittedIsFunction),
    []
  );

  useWhyDidYouUpdate(`Auto field ${name} ${currentType}`, {
    name,
    onChange,
    value,
    default_value,
    defaultType,
    defaultInternalType,
    requestFieldData,
    type,
    path,
    arg_schema,
    column,
    level,
    canBeNull,
    isConfigItem,
    isVariable,
    allowedTypes,
    element_type,
    disableManagement,
    allowSaving,
    showSavedValues,
    uniqueName,
    ...rest,
  });

  // Some arg schemas are not provided as objects, but as strings
  // so we need to fetch them
  useEffect(() => {
    if (typeof arg_schema === 'string') {
      (async () => {
        /* The await is guarded because `query` can REJECT rather than answer
           `{ ok: false }` — a malformed instance URL, an aborted request, a
           transport error. Unguarded, that rejection escaped the async IIFE as
           an unhandled promise rejection, `setError` never ran, `finalArgSchema`
           stayed undefined, and the field showed "Loading field data..." for the
           life of the form: a request that failed instantly and a request that
           is merely slow looked exactly the same, forever. */
        try {
          const schema = await query<IOptionsSchema>({
            url: `dataprovider/arg_schemas/${arg_schema}`,
            method: 'GET',
          });

          if (schema.ok) {
            setError(undefined);
            setFinalArgSchema(schema.data);
          } else {
            setError(schema.error ?? reqraftLabels().fields.schemaNotLoaded(String(arg_schema)));
          }
        } catch (fetchError) {
          // abandoned (the query cache was cleared mid-flight), not refused:
          // there is no schema that "could not be loaded" to report
          if (isQueryCancelled(fetchError)) {
            return;
          }
          setError(
            fetchError instanceof Error ?
              fetchError.message
            : reqraftLabels().fields.schemaNotLoaded(String(arg_schema))
          );
        }
      })();
    } else {
      setError(undefined);
      setFinalArgSchema(arg_schema);
    }
  }, [JSON.stringify(arg_schema)]);

  useMount(() => {
    const defType = mountTypes.type;
    // If the value is null and can be null, set the null flag
    if (
      (getValueOrDefaultValue(value, default_value, _canBeNull(defType)) === 'null' ||
        getValueOrDefaultValue(value, default_value, _canBeNull(defType)) === null) &&
      _canBeNull(defType)
    ) {
      setIsSetToNull(true);
    }
  });

  useUpdateEffect(() => {
    if (defaultType && storedInternalType !== defaultType) {
      setType(defaultType);
      setInternalType(defaultType);
    }
  }, [defaultType]);

  useEffect(() => {
    // Auto field type depends on other fields' value
    // which will be used as a type
    if (rest['type-depends-on']) {
      // Get the requested type
      const typeValue: IQorusType = requestFieldData(rest['type-depends-on'], 'value');
      // Check if the field has the value set yet
      if (typeValue && typeValue !== currentType) {
        // If this is an open-type field, derive from the runtime value without guessing YAML
        if (isUntypedOptionType(typeValue)) {
          const hasRuntimeValue = value !== undefined && value !== null && value !== '';
          setInternalType(hasRuntimeValue ? (getTypeFromValue(value) as IQorusType) : typeValue);
        } else {
          setInternalType(typeValue);
        }
        // Set the new type
        setType(typeValue);
        if (!currentType) {
          handleChange(name, value === undefined ? undefined : value, typeValue);
        } else if (!isUntypedOptionType(typeValue)) {
          const targetBase = editorTypeOf(typeValue);
          const valueMatchesDeclared = (() => {
            if (value === null) {
              return true;
            }
            if (value === undefined || value === '') {
              return false;
            }
            const runtimeType = getTypeFromValue(value);
            if (runtimeType === typeValue || runtimeType === targetBase) {
              return true;
            }
            // When the sibling field explicitly declares `hash` or `list`, a value stored as
            // YAML text is kept as long as it parses into the declared structure.
            if (
              typeof value === 'string' &&
              (targetBase === 'hash' || targetBase === 'free-hash')
            ) {
              const parsed = objectDataOf(value, 'object');
              return !!parsed && typeof parsed === 'object' && !Array.isArray(parsed);
            }
            if (
              typeof value === 'string' &&
              (targetBase === 'list' || targetBase === 'free-list')
            ) {
              return Array.isArray(objectDataOf(value, 'array'));
            }
            return false;
          })();

          handleChange(name, valueMatchesDeclared ? value : undefined, typeValue);
        }
      }
    }
    // If can be undefined was toggled off, but the value right now is null
    // we need to set the ability to be null to false and remove
    if (!_canBeNull() && isSetToNull) {
      setIsSetToNull(false);
      handleChange(name, null);
    }
  });

  const _canBeNull = (type = currentType) => {
    if (type === 'any' || canBeNull) {
      return true;
    }

    if (requestFieldData) {
      return requestFieldData('can_be_undefined', 'value');
    }

    return false;
  };

  const isOpenField =
    isUntypedOptionType(defaultType) ||
    isUntypedOptionType(currentType) ||
    isUntypedOptionType(type);

  const handleChange: (name: string, val: any, type?: IQorusType) => void = useCallback(
    (name, val, type) => {
      const returnType: IQorusType =
        type ||
        (isUntypedOptionType(currentType) ?
          val === null ? currentType
          : !isUntypedOptionType(storedInternalType) ? storedInternalType
          : 'string'
        : currentType);
      /* A value edited here - typed, picked from the allowed values, set to null - is a value, not an
         expression. This argument used to carry whether the type can be null, which every reader takes for
         the expression flag: a value picked from a '*string' field's list reached the form as an expression,
         which a host reads as no value at all. */
      if (onChange && returnType) {
        onChange(name, val, returnType, false);
      }
    },
    [storedInternalType, currentType, onChange]
  );

  const handleListObjectChange = useCallback(
    (name, val, type) => {
      const typedValue = yamlToTyped(val);
      handleChange(name, typedValue?.value, type);
    },
    [handleChange]
  );

  const handleTypeChange: (name: string, type?: IQorusType) => void = (name, type) => {
    const converted = convertValueForTypeChange(value, type, currentInternalType);
    setInternalType(type);
    onChange?.(name, converted, type, false);
  };

  const handleNullToggle = () => {
    setType(defaultType || 'any');
    setInternalType(defaultType || 'any');
    setIsSetToNull((current) => {
      return !current;
    });

    // Handle change
    handleChange(name, isSetToNull ? undefined : null);
  };

  // SEAM (reqraft): consumer-injected editors for types reqraft doesn't
  // ship (the IDE's processor-mappings, tool-catalog, test-cases,
  // active-windows, collection-documents, data-provider, interface
  // selectors, code-editor, …).
  const Override =
    componentOverrides?.[type as string] || componentOverrides?.[(rest as any).ui_type];
  hostEditorReport.current = (val, emittedType, emittedIsFunction) => {
    hostEditor.record(val);
    const returnType = emittedType || currentType;
    if (onChange && returnType) {
      onChange(name, val, returnType, emittedIsFunction);
    }
  };
  if (Override) {
    return (
      <Override
        {...rest}
        // The field's SHAPE, which `rest` does not carry: these three are
        // destructured into named props above, so a host editor received a
        // field it could not describe. `arg_schema` is the sub-schema a host
        // sub-form renders FROM — without it the IDE's test-cases drawer fell
        // back to humanising each key, so `Path`, `Actual` and `Expected` were
        // asked for with no label of their own and no description, while the
        // text sat one fetch away. `element_type`/`ui_element_type` travel with
        // it: a sub-schema alone cannot say whether the value is one hash or a
        // list of them.
        arg_schema={arg_schema}
        element_type={element_type}
        ui_element_type={ui_element_type}
        // Same reason as the three above: it is destructured out of `rest` so the
        // primitive renderers do not spread it onto a DOM node, which also took
        // it away from host editors — and a host editor is exactly what
        // `inherit_props` exists to feed. A field declaring it got the values
        // resolved and then had nowhere to send them, so every consumer
        // downstream saw `undefined` and silently did nothing.
        inheritedFromParent={inheritedFromParent}
        // Destructured too, and so lost the same way: a host editor of a field whose management is locked (a
        // connection picker locked to one connection) went on offering to edit the value and to create a new one.
        disableManagement={disableManagement}
        name={name}
        value={hostEditor.value}
        onChange={handleHostEditorChange}
      />
    );
  }

  // Render the structured DataSchema editor for the schema object's
  // `definition` hash — server-driven via `?action=options`.
  if (
    (type as string) === 'schema-definition' ||
    (rest as any).ui_type === 'schema-definition'
  ) {
    return (
      <SchemaDefinitionEditor
        {...((rest as any).fieldProps || {})}
        value={
          value === null || value === undefined
            ? undefined
            : (value as IDataSchemaDefinition)
        }
        onChange={(definition) => handleChange(name, definition, 'hash')}
        readOnly={rest.readonly || rest.disabled}
      />
    );
  }

  // Render the Monaco DPQL editor for a DPQL match-expression field
  // (alert rules / silences opt their `match` field in via `ui_type`).
  if ((type as string) === 'dpql' || (rest as any).ui_type === 'dpql') {
    return (
      <DpqlEditor
        value={typeof value === 'string' ? value : value == null ? '' : String(value)}
        onChange={(next) => handleChange(name, next, 'string')}
        readOnly={rest.readonly || rest.disabled}
        /* the field's templates, as every other field of the form has them (its context data, a Qog state's
           data): a click in the field lists them as their catalogue nests them, and names their chips. They
           were left out, so a DPQL field offered no template until a `$` was typed */
        templates={rest.allowTemplates !== false && size(rest.templates?.items) ? rest.templates : undefined}
      />
    );
  }

  /* The error is checked BEFORE the spinner, and the spinner waits on the error
     being absent.

     A named `arg_schema` is fetched (`dataprovider/arg_schemas/<name>`), and when
     that fetch failed `finalArgSchema` stayed undefined forever — so this spinner
     returned on every subsequent render and the `if (error)` branch further down
     was unreachable. The field sat on "Loading field data..." for the life of the
     form with no way to find out why, which is indistinguishable from a request
     that is merely slow. */
  if (arg_schema && !finalArgSchema && error) {
    return (
      <ReqoreMessage intent='danger' size='small'>
        {error}
      </ReqoreMessage>
    );
  }

  if (arg_schema && !finalArgSchema) {
    /* One ROW, because this stands in for one field. It was a spinner reading
       "Loading field data…", which is a different picture from every other
       wait on the page and announces a delay the reader cannot act on. */
    return <FormFieldsSkeleton rows={1} reason='arg-schema' />;
  }

  const renderAllowedValues = (currentType: IQorusType) => {
    if (rest.allowed_values_creatable && (!currentInternalType || currentInternalType === 'auto')) {
      return null;
    }

    return (
      <FieldAllowedValues
        items={rest.allowed_values}
        type={currentType as TQorusType}
        elementType={ui_element_type || element_type}
        value={value}
        name={name}
        onChange={handleChange}
        // The picker heads itself with the field's own name rather than a
        // generic "Select one:".
        label={rest.display_name}
        size={rest.size}
        disabled={rest.disabled}
        app={rest.app}
        action={rest.action}
        showDescription={rest.showDescription}
        forceDropdown={rest.forceDropdown}
        allowCreation={rest.allowed_values_creatable}
        typedValueLabel={rest.typed_value_label}
        showSavedValues={showSavedValues}
        groups={rest.allowed_values_groups}
        readOnly={rest.readonly}
        canAutoSelect={!size(rest.required_groups)}
        // the field's own placeholder, for the select that holds its value
        placeholder={(rest as { placeholder?: string }).placeholder}
      />
    );
  };

  /* Text that may hold template references is edited in the chip editor
     whenever the field offers templates (`RichTextFormField`, `text` format):
     each reference is drawn as the name it was chosen by and the value stays the
     plain string. Text holding a reference anywhere but its start
     (`Interface $local:id failed`) never enters template mode, so in a textarea
     its references read as their spelling. */
  const offersTemplates = rest.allowTemplates !== false && size(rest.templates?.items) > 0;
  const renderTextEditor = (editorType: string) =>
    offersTemplates ?
      <RichTextFormField
        {...rest}
        valueFormat='text'
        singleLine={isSingleLineStringType(editorType)}
        allowTemplates
        /* Stringified rather than blanked: an `auto` field resolved to a text
           type can be holding a number, and showing an empty box for it reads
           as the value having been lost. A non-string coming back out is not a
           value this editor produced, so it is ignored rather than written as
           '' over what is there. */
        value={String(value ?? '')}
        onChange={(next) => {
          if (typeof next !== 'string') {
            return;
          }
          handleChange(name, next);
        }}
      />
    : <LongStringFormField
        {...rest}
        type={editorType}
        onChange={(next) => handleChange(name, next)}
        value={value}
      />;

  const renderField = (currentType: IQorusType) => {
    // If this field is set to null
    if (isSetToNull) {
      // Render a readonly field with null
      return <StringFormField value='null' readOnly />;
    }

    if (!currentType) {
      return null;
    }
    // Check if there is a `<` in the type
    const pos: number = (currentType as string).indexOf('<');

    if (pos > 0) {
      // Get the type from start to the position of the `<`
      currentType = (currentType as string).slice(0, pos) as IQorusType;
    }

    // Readonly fields whose value is a primitive (string / number / boolean)
    // get the compact button shortcut below. Complex values — Slate
    // documents for richtext, lists, hashes — MUST fall through to the
    // switch-case so their kind-specific renderer (RichTextField,
    // LongStringField, …) handles the read-only display. Rendering a Slate
    // doc as a ReqoreButton label otherwise lands an object in JSX
    // children and React crashes with "Objects are not valid as a React
    // child (found: object with keys {type, children})".
    const isPrimitiveValue =
      value === null ||
      value === undefined ||
      typeof value === 'string' ||
      typeof value === 'number' ||
      typeof value === 'boolean';

    const fieldSchema = valueLabelSchema ?? { ...rest, type, default_value, base_type, arg_schema } as TQorusFormFieldSchema;
    const field = { type, value } as IQorusFormField;
    const reading = rest.readonly || rest.readOnly;
    const readLabel = reading && fieldSchema.sensitive ? formatOptionValue(field, fieldSchema)
      : reading && name ? hostValuePreview(name, field, fieldSchema, formatValue) : undefined;
    const itemLabel = formatValue && name && !containsSensitiveField(fieldSchema)
      ? (item: unknown) => formatValue(name, item, fieldSchema)
      : undefined;
    if ((rest.readonly && isPrimitiveValue) || readLabel !== undefined) {
      return (
        <ReqoreButton
          readOnly
          fluid
          label={readLabel !== undefined ? readLabel || '—' : value === default_value ? rest.default_value_display_name || value : value}
          customTheme={{
            main: 'main:darken:2',
          }}
          description={value === default_value ? rest.default_value_desc : undefined}
        />
      );
    }

    // A creatable string field's value is held by the chip picker that
    // `renderAllowedValues` draws below, so a raw editor here would be a
    // second control for the same value.
    if (
      rendersCreatableValueSelect(
        currentType,
        rest.allowed_values_creatable,
        rest.allowed_values
      )
    ) {
      return null;
    }

    // Non-creatable allowed_values render through FieldAllowedValues
    // (`renderAllowedValues` below) — a radio CheckGroup for ≤3 simple values, a
    // Select otherwise — matching the IDE (which returns null here). The exceptions
    // are the editors that draw their own choices (`DRAWS_OWN_CHOICES_TYPES`: the
    // enum radio group and the multi-select), which FieldAllowedValues skips, so they
    // fall through. f5f2e11 had returned a second RadioGroup here, which duplicated
    // FieldAllowedValues for string allowed-value fields.
    if (
      rest.allowed_values &&
      !rest.allowed_values_creatable &&
      !DRAWS_OWN_CHOICES_TYPES.includes(currentType as string)
    ) {
      return null;
    }

    const renderFieldComponent = () => {
      // Render the field based on the type. SEAM (reqraft): `long-string` is
      // reqraft FormField vocabulary — the IDE calls it `string` (both render
      // the textarea field).
      switch (currentType) {
        /* These four share an editor but not a shape: a `string` holds exactly
           one line, while `data`, `binary` and `long-string` hold a document.
           Without the type the field cannot tell them apart and treats them all
           as documents, so an interface's Internal Name — which becomes a YAML
           key — accepted Enter. Only text takes references; `data` and
           `binary` are encoded content, where a chip would stand for nothing.

           The semantic string formats (`email` … `phone`) are one line of text
           whose identity the validator checks. They are in the option vocabulary
           (`optionUiTypes`) and the single-line list, but had no case here, so a
           field of one drew "Unknown type!" in every form. */
        case 'string':
          return renderTextEditor(isOpenField || multilineText ? 'long-string' : 'string');
        case 'long-string':
        case 'email':
        case 'uri':
        case 'uuid':
        case 'hostname':
        case 'ipv4':
        case 'ipv6':
        case 'phone':
          return renderTextEditor(currentType);
        case 'data':
        case 'binary':
          return (
            <LongStringFormField
              {...rest}
              /* Say what the field takes before it is typed into. The server
                 decodes a binary value as base64 unless it is told otherwise
                 (`lib/misc.ql` `_priv_parse_ui_hash_value_intern`, symmetric
                 with the `toBase64()` it encodes with), and bare hex is the
                 trap: it is not rejected, it is read as base64 and corrupts.
                 `validateField` already accepts exactly these three spellings
                 — this is that rule said up front instead of after the fact.
                 Kept short enough to read in one line at phone width, where a
                 longer hint wrapped out of the field's single visible row. */
              placeholder={
                currentType === 'binary' ?
                  ((rest as { placeholder?: string }).placeholder ??
                  fieldWords.binaryPlaceholder)
                : (rest as { placeholder?: string }).placeholder
              }
              // Encoded content, not prose: monospace (Reqore draws a textarea as prose).
              effect={withCodeFont((rest as { effect?: IReqoreEffect }).effect)}
              type={currentType}
              onChange={(value) => handleChange(name, value)}
              value={value}
            />
          );
        // reqraft ships these editors (see Field.tsx), but the compact /
        // TemplateField path dispatches through AutoFormField — bridge them so
        // they render here instead of falling through to "Unknown type!".
        case 'markdown':
          return (
            <MarkdownFormField
              {...rest}
              onChange={(value) => handleChange(name, value)}
              value={value}
            />
          );
        case 'cron':
          return (
            <CronFormField
              {...rest}
              onChange={(value) => handleChange(name, value)}
              value={value}
            />
          );
        case 'processor':
        case 'richtext': {
          return (
            <RichTextFormField
              {...rest}
              onChange={(value) => {
                handleChange(name, value);
              }}
              value={value}
            />
          );
        }
        case 'bool':
        case 'boolean':
          return (
            /* An empty yes / no with a default opens on that default: the folded row reads "Yes"
               for it, and the switch opened on No (later on no answer at all), as if looking at the
               field had changed it. Without a default it stays unanswered. */
            <BooleanFormField
              {...rest}
              checked={yesNoShown(getValueOrDefaultValue(value, default_value))}
              isDefault={yesNoShown(value) === undefined && yesNoShown(default_value) !== undefined}
              onChange={(checked) => handleChange(name, checked)}
            />
          );
        case 'date':
          return (
            <DateFormField
              {...rest}
              onChange={(val) => handleChange(name, val)}
              value={value}
            />
          );
        case 'hash':
        case 'free-hash': {
          if (finalArgSchema) {
            return (
              <FormEngine
                wrapperPadding='top'
                flat
                compact={compact}
                // A row added just now: open the field it cannot be saved
                // without, instead of making the author find it and click it.
                expandFirstRequired={expandFirstRequired}
                // Embedded sub-form: no scroll context of its own, so its toolbar
                // isn't sticky and its header stays transparent (no dark backdrop).
                compactNested
                onAttentionChange={onSubFormAttentionChange}
                name={name}
                uniqueName={uniqueName}
                options={finalArgSchema}
                value={value === null ? undefined : value}
                templateFieldProps={{
                  level: level + 1,
                }}
                allowTemplates
                onChange={(name, value) => {
                  handleChange(name, value, 'hash');
                }}
                columns={1}
                minColumnWidth='150px'
                stringTemplates={rest.templates}
                size={rest.size}
                disabled={rest.disabled}
                // Forward consumer-injected editors into the nested sub-form
                // so its own fields can render host-injected types (e.g. a
                // `code-editor` override for a `body` sub-field inside a
                // list-of-hash row). Was missing before scope forwarding —
                // catches an existing gap surfaced by the nested inherit_props
                // story.
                componentOverrides={componentOverrides}
                // Scope forwarding: thread the accumulated
                // inheritance bag into the nested sub-form so its own fields'
                // `inherit_props` can reach ancestor-scope values (e.g. a
                // service-method row's `body` picking up `language` from the
                // parent service form). The parent FormEngine populates this
                // via TemplateField -> AutoFormField's `rest`.
                inheritedFromParent={inheritedFromParent}
              />
            );
          }

          const yamlValue = value ? typedToYaml({ type: 'hash', value }) : value;

          return (
            <ReqraftObjectFormField
              value={yamlValue}
              onChange={(value) => handleListObjectChange(name, value, 'hash')}
              type='object'
              dataType='yaml'
              resultDataType='yaml'
              name={name}
              // its rows read as the form around it does
              compact={compact}
              {...rest}
            />
          );
        }
        case 'list':
        case 'free-list': {
          if (
            ui_element_type ||
            element_type ||
            (rest.element_allowed_values && !rest.element_allowed_values_creatable)
          ) {
            const effectiveElementType = ui_element_type || element_type;
            const isOpenElementList = isUntypedOptionType(effectiveElementType);
            const incomingItems = Array.isArray(value) ? value : [];
            const incomingElementTypes = isOpenElementList ?
              incomingItems.map((item: unknown) => {
                const explicit = getListElementType(item);
                if (explicit) {
                  return explicit;
                }
                const unwrapped = getListElementValue(item);
                return unwrapped !== undefined && unwrapped !== null && unwrapped !== '' ?
                  getTypeFromValue(unwrapped)
                : undefined;
              })
            : undefined;

            const formatToServerValue = (items: any[], itemTypes?: (string | undefined)[]) => {
              return (items || []).map((item, idx) => {
                // If this value is actually in allowed values, just return it
                if (rest.element_allowed_values?.find((ev) => isEqual(ev.value, item))) {
                  return item;
                }

                if (isOpenElementList) {
                  const explicitType = itemTypes?.[idx];
                  const incomingUnwrapped = getListElementValue(incomingItems[idx]);
                  const incomingExplicit = getListElementType(incomingItems[idx]);
                  // Preserve an untouched item's stored type (including legacy `any`/`all`).
                  if (
                    incomingExplicit &&
                    isEqual(item, incomingUnwrapped) &&
                    (!explicitType || explicitType === incomingExplicit)
                  ) {
                    return { value: item, type: incomingExplicit };
                  }
                  const concreteType =
                    explicitType && !isUntypedOptionType(explicitType) ?
                      explicitType
                    : item !== undefined && item !== null && item !== '' ?
                      getTypeFromValue(item)
                    : explicitType || effectiveElementType;

                  return {
                    value: item,
                    type: concreteType,
                  };
                }

                return {
                  value: item,
                  type:
                    ui_element_type ||
                    element_type ||
                    rest.element_allowed_values?.find((ev) => isEqual(ev.value, item))?.ui_type,
                };
              });
            };

            // An element may arrive bare or in a `{value, type}` envelope. The
            // envelope is what `formatToServerValue` writes, so a list the user
            // has edited in this session is always wrapped — but a list read
            // back from storage holds exactly what the server contract asks
            // for, which for a list of strings is the strings themselves.
            // Reaching for `.value` on those answered `undefined` for every
            // element: the row rendered as an empty, invalid item, and the
            // emptiness was then written back over the stored value.
            const formatFromServerValue = (value) => {
              return (value || []).map(getListElementValue);
            };

            // its value and its name however the entry is written: an envelope, a bare value or a name
            const mappedAllowedValues = rest.element_allowed_values?.map((ev) => ({
              ...ev,
              display_name: itemLabel?.(allowedValueOf(ev)) ?? allowedValueName(ev),
              value: allowedValueOf(ev),
            }));

            if (
              rest.element_allowed_values &&
              !rest.element_allowed_values_creatable &&
              !rest.allowed_values_creatable
            ) {
              if (size(rest.element_allowed_values) <= 3) {
                return (
                  <FieldAllowedValuesCheckGroup
                    items={mappedAllowedValues}
                    value={formatFromServerValue(value)}
                    multiSelect
                    onChange={(_name, value) => {
                      handleChange(name, formatToServerValue(value));
                    }}
                  />
                );
              }

              // the multi-select reads each item's `{type, value}` envelope itself, as Field.tsx gives it;
              // handing it the unwrapped values left every choice `undefined`, so a pick stored an empty
              // element and drew an "undefined" chip
              return (
                <MultiSelectFormField
                  formatItemLabel={itemLabel}
                  items={rest.element_allowed_values}
                  value={formatFromServerValue(value)}
                  onChange={(selected) => {
                    handleChange(name, formatToServerValue(selected));
                  }}
                  disabled={rest.disabled}
                  size={rest.size}
                />
              );
            }

            return (
              <ArrayAuto
                {...rest}
                level={level + 1}
                arg_schema={finalArgSchema}
                name={name}
                value={formatFromServerValue(value)}
                itemTypes={incomingElementTypes}
                allowed_values={rest.element_allowed_values}
                allowed_values_creatable={rest.element_allowed_values_creatable}
                type={effectiveElementType}
                // each element of a type with no editor is edited as its base type
                base_type={element_base_type}
                // Propagate compact into every row, exactly as the `hash` case
                // above does for a single sub-form. `compact` is destructured
                // out of `rest`, so without this each row's AutoFormField saw
                // `compact: undefined` and its arg_schema sub-form fell back to
                // the classic FormEngine — a list-of-hash field inside a compact
                // form rendered stacked labels + an option filter, while every
                // sibling field rendered as a compact read-first row.
                compact={compact}
                componentOverrides={componentOverrides}
                // Scope forwarding: thread the accumulated
                // inheritance bag through the list wrapper so each row's
                // arg_schema sub-form sees it. ArrayAuto forwards this via
                // TemplateField's `rest` into each row's AutoFormField, which
                // hands it to the row's nested FormEngine (case 'hash' above).
                inheritedFromParent={inheritedFromParent}
                onChange={(name, value, nextItemTypes) => {
                  if (!size(value)) {
                    return handleChange(name, undefined);
                  }

                  handleChange(name, formatToServerValue(value, nextItemTypes));
                }}
              />
            );
          }

          const yamlValue = value ? typedToYaml({ type: 'list', value }) : value;

          return (
            <ReqraftObjectFormField
              value={yamlValue}
              onChange={(value) => handleListObjectChange(name, value, 'list')}
              type='array'
              dataType='yaml'
              resultDataType='yaml'
              name={name}
              // its rows read as the form around it does
              compact={compact}
              {...rest}
            />
          );
        }
        case 'int':
        case 'integer':
        case 'float':
        case 'number':
          return (
            <NumberFormField
              {...rest}
              // the kind of number it holds: without it a float field took every number for a whole one
              type={numberKindOf(currentType)}
              onChange={(value) => handleChange(name, value)}
              value={value}
            />
          );
        // A connection's `connect_timeout` / `timeout` arrive from
        // `getCreateConnectionOptions` as `type: 'timeout'` with a bare-integer
        // default (45000) and an "in milliseconds" description. The value stays
        // that integer millisecond count — TimeoutFormField only adds the
        // unit-aware display. Extras are trimmed the same way as `byte-size`
        // below: `rest` carries `templates`, which would flip the inner
        // NumberFormField into its templates-dropdown variant.
        case 'timeout':
          return (
            <TimeoutFormField
              value={value}
              onChange={(val) => handleChange(name, val)}
              disabled={rest.disabled}
              readOnly={rest.readonly}
              size={rest.size}
              aria-label={rest['aria-label']}
            />
          );
        case 'byte-size':
          // The IDE spreads `{...rest}` here but its ByteSizeField ignores
          // extras — reqraft's forwards them into the amount input, and `rest`
          // carries `templates` (which would flip NumberFormField into its
          // templates-dropdown variant), so only `aria-label` is forwarded.
          return (
            <ByteSizeFormField
              value={value}
              onChange={(val) => handleChange(name, val)}
              disabled={rest.disabled}
              readOnly={rest.readonly}
              size={rest.size}
              aria-label={rest['aria-label']}
            />
          );
        case 'enum': {
          // Two option shapes describe the same enum: reqraft `allowed_values`
          // ({ value: { type, value }, display_name, image }) and the IDE
          // `items` ({ value, title, display_name?, image? }). Accept both so a
          // server-driven enum field (e.g. language) renders its choices —
          // previously only `allowed_values` was read, leaving `items` empty.
          const enumItems = (rest.allowed_values as any[] | undefined)?.length
            ? (rest.allowed_values as any[]).map((av) => ({
                label: allowedValueName(av),
                value: allowedValueOf(av),
                image: av.image,
                icon: av.icon,
              }))
            : ((rest as any).items as any[] | undefined ?? []).map((it) => ({
                label: it.display_name ?? it.title ?? String(it.value),
                value: it.value,
                image: it.image,
                icon: it.icon,
              }));
          return (
            <RadioGroupFormField
              items={enumItems}
              value={value}
              onChange={(val) => handleChange(name, val)}
              disabled={rest.disabled}
            />
          );
        }
        case 'url': {
          return (
            <UrlFormField
              {...rest}
              value={value}
              onChange={(val) => handleChange(name, val)}
            />
          );
        }
        case 'select-string': {
          return (
            <SelectFormField
              items={(rest.allowed_values || []).map((av) => ({
                ...av,
                value: allowedValueOf(av),
              }))}
              groups={rest.allowed_values_groups}
              value={value}
              onChange={(val) => handleChange(name, val)}
            />
          );
        }
        case 'select-array':
        case 'multi-select': {
          return (
            <MultiSelectFormField
              formatItemLabel={itemLabel}
              items={rest.allowed_values ?? []}
              value={(value as unknown[]) ?? []}
              onChange={(selected) => handleChange(name, selected)}
              canCreateItems={rest.allowed_values_creatable || !size(rest.allowed_values)}
              typedValueLabel={rest.typed_value_label}
              disabled={rest.disabled}
              size={rest.size}
            />
          );
        }
        case 'file':
        case 'file-as-string': {
          return (
            <ReqraftFileFormField
              onChange={(val) => handleChange(name, val)}
              options={rest.type_options}
              value={value as IFileFormFieldValue}
              argSchema={finalArgSchema as any}
              {...rest}
            />
          );
        }
        case 'rgbcolor': {
          return (
            <ColorFormField
              value={!value ? undefined : value}
              onChange={(color) => handleChange(name, color)}
              disabled={rest.disabled}
              readOnly={rest.readonly}
            />
          );
        }
        /* An open-type field (`any`, `auto`, `all`) opens directly on a multiline
           text editor, never on a blocking "Please select data type" prompt. What is
           typed is stored as plain text (`string`) unless the author explicitly
           switches the type picker to another type (such as Whole number, List, or
           Key-value pairs (hash)). */
        case 'any':
        case 'auto':
        case 'all':
          return renderTextEditor('long-string');
        default: {
          /* A type with no editor here - a string format type such as an email address, a user type, a
             type a newer server adds - is edited as its base type (`base_type`), as the type catalogue
             names it by its base type (`qorusTypeEntry`); it showed "Unknown type!", and a form could not
             set it. Only a type with no base type that has an editor is unknown. */
          const baseType = editorTypeOf(base_type) as IQorusType | undefined;
          if (baseType && baseType !== currentType) {
            return renderField(baseType);
          }
          return <ReqoreTag intent='danger' icon='SpamLine' label={fieldWords.unknownType} />;
        }
      }
    };

    return (
      <ReqoreControlGroup vertical={false} fluid={true} verticalAlign='flex-start'>
        {renderFieldComponent()}
      </ReqoreControlGroup>
    );
  };

  /* Show the type selector for open fields (and multi-type `allowedTypes`),
     unless a parent form already renders it (`hideTypePicker`) or the field has
     fixed allowed values. An open field defaults to reading as Text (`string`)
     so the author can see how typed input is interpreted and switch on purpose
     to Whole number, Number, List, Key-value pairs (hash), etc. */
  const hasFixedAllowedValues =
    (size(rest.allowed_values) > 0 && !rest.allowed_values_creatable) ||
    (size(rest.element_allowed_values) > 0 && !rest.element_allowed_values_creatable);
  const showPicker =
    !hideTypePicker &&
    !isSetToNull &&
    (size(allowedTypes) > 1 ||
      (!hasFixedAllowedValues &&
        (isUntypedOptionType(defaultType) || isUntypedOptionType(currentType))));

  // A caller's own list is offered as the editors it names, so a soft type in
  // it is offered once, as its base type.
  const types = allowedTypes
    ? uniqBy(
        allowedTypes.map((allowed) => {
          const name = editorTypeOf(allowed.name);
          return {
            ...allowed,
            name,
            display_name:
              allowed.display_name ||
              getImmediateValueTypes().find((type) => type.name === name)?.display_name,
          };
        }),
        'name'
      )
    : getImmediateValueTypes();

  const pickerValue =
    isUntypedOptionType(currentInternalType) && types.some((t) => t.name === 'string') ?
      'string'
    : currentInternalType;

  if (error) {
    return <ReqoreMessage intent='danger'>{error}</ReqoreMessage>;
  }

  if (arg_schema) {
    return (
      <ReqoreControlGroup vertical className='auto-field-schema-wrapper' fluid>
        {renderField(currentInternalType)}
        {currentInternalType && currentInternalType !== 'auto'
          ? renderAllowedValues(currentInternalType)
          : null}
      </ReqoreControlGroup>
    );
  }

  // Render type picker if the type is auto or any
  return (
    <ReqoreErrorBoundary>
      <ReqoreControlGroup
        {...rest}
        className={`auto-field-group`}
        vertical
        fluid
        style={showPicker ? { ...(rest.style as React.CSSProperties), gap: 5 } : rest.style}
      >
        {showPicker && (
          pickerTrailing ?
            <div
              className='open-field-picker-row'
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 5,
                width: '100%',
                minWidth: 0,
              }}
            >
              <SelectFormField
                className='open-field-type-picker'
                fixed
                minimal={rest.minimal}
                size={rest.size}
                items={types as ISelectFormFieldItem[]}
                /* A count on a fixed list of types says nothing the open list
                   does not; the IDE's picker shows none either. */
                hideItemCount
                value={pickerValue}
                valueLabel={getImmediateValueTypeLabel(pickerValue)}
                onChange={(value) => {
                  handleTypeChange(name, value as IQorusType);
                }}
              />
              {pickerTrailing}
            </div>
          : <SelectFormField
              className='open-field-type-picker'
              fixed
              minimal={rest.minimal}
              size={rest.size}
              items={types as ISelectFormFieldItem[]}
              /* A count on a fixed list of types says nothing the open list
                 does not; the IDE's picker shows none either. */
              hideItemCount
              value={pickerValue}
              valueLabel={getImmediateValueTypeLabel(pickerValue)}
              onChange={(value) => {
                handleTypeChange(name, value as IQorusType);
              }}
            />
        )}
        {renderField(currentInternalType)}
        {renderAllowedValues(currentInternalType)}
        {canBeNull && (
          <ReqoreButton
            intent={isSetToNull ? 'warning' : undefined}
            icon={isSetToNull ? 'CloseLine' : undefined}
            onClick={handleNullToggle}
            fixed
          >
            {isSetToNull ? fieldWords.unsetNull : fieldWords.setAsNull}
          </ReqoreButton>
        )}
      </ReqoreControlGroup>
    </ReqoreErrorBoundary>
  );
}

export const AutoFormField = memo(AutoField) as React.FC<IAutoFieldProps>;
