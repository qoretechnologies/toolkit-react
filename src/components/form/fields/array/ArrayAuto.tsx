import { useFormValueLabel } from '../../engine/valueLabel';
// Ported verbatim from qorus-ide `src/components/Field/arrayAuto.tsx`
// (FIELD_STACK_REPORT batch) — the panel-per-item list editor the IDE's auto
// field renders for typed lists (each item is a full
// `TemplateField component={auto}` with templates and expressions).
//
// This intentionally coexists with reqraft's own compact `ArrayAutoField`
// (tags + renderItem seam), which `Field.tsx` — reqraft's dispatcher — keeps
// using. The ported auto field uses THIS one, matching the IDE 1:1.
//
// Seams: `IField`/`IFieldChange` types folded in locally; the IDE's debug
// `console.log`s removed; `StyledPairField` return-type annotation dropped.
import {
  ReqoreButton,
  ReqoreControlGroup,
  ReqorePanel,
  ReqoreTag,
  ReqoreVerticalSpacer,
  useReqoreProperty,
} from '@qoretechnologies/reqore';
import { isEqual, map, size } from 'lodash';
import { FocusEvent, ReactNode, useEffect, useState } from 'react';
import { useDebounce } from 'react-use';
import { useEmittedValues } from '../emittedValues';
import { usePendingEdit } from '../pendingEdit';
import { isOptionValueEmpty, validateFieldWithResult } from '../../../../helpers/validations';
import { isUntypedOptionType } from '../../../../helpers/optionUiTypes';
import { useWhyDidYouUpdate } from '../../../../hooks/useWhyDidYouUpdate';
// Direct imports — the cycle (ArrayAuto → TemplateField/auto → ArrayAuto) is
// safe the same way Field → AutoFormField → Field is.
import type { IFormAttention } from '../../engine/FormEngine';
import { useIsCalmForm } from '../../engine/formAppearance';
import { ItemAttention } from '../../engine/ItemAttention';
import { recordIdentity } from '../../engine/readFirst';
import { AutoFormField } from '../auto/AutoFormField';
import { TemplateField } from '../template/TemplateField';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { useDestructiveButtonProps } from '../../../../hooks/useDestructiveButtonProps';

export const allowedTypes: string[] = ['string', 'int', 'float', 'date', 'file'];
const defaultValueByType = {
  string: undefined,
  int: undefined,
  float: undefined,
  date: undefined,
  file: undefined,
  hash: {},
  list: [],
};

/** An item with nothing in it yet: an empty value as the form counts one, or an empty record. */
const isEmptyItem = (value: unknown): boolean =>
  isOptionValueEmpty(value) || (typeof value === 'object' && !Array.isArray(value) && size(value) === 0);

export interface IArrayAutoProps {
  name?: string;
  onChange?: (name: string, value: any[], itemTypes?: (string | undefined)[]) => void;
  value?: any[];
  /** Per-element stored types for open-element lists (`element_type: 'any' | 'auto' | 'all'`). */
  itemTypes?: (string | undefined)[];
  default_value?: any;
  display_name?: string;
  type?: string;
  /** Render each row's `arg_schema` sub-form in compact (read-first) mode,
   *  matching the parent engine. Deliberately NOT destructured below: it rides
   *  `...rest` into each row's `TemplateField` -> `AutoFormField`, whose `hash`
   *  case hands it to the nested `FormEngine`. Destructuring it here would break
   *  that chain and silently return every row to the classic layout. */
  compact?: boolean;
  /**
   * How long the list waits after its last edit before it is passed on (ms; 300 when not given). `0` passes every
   * edit on at once: a form submitted the moment an item is added (a chat question's Answer) must see it. Not
   * destructured: it rides `...rest` into each item, which reports the same way.
   */
  debounceMs?: number;
  /**
   * Controls drawn on the add button's row, after it: one row for the list's own actions (an object field's Remove),
   * not a row each. Taken out of `rest`, so it never reaches the items.
   */
  besideAdd?: ReactNode;
  [key: string]: any;
}

export const ArrayAuto = ({
  name,
  onChange,
  value = [],
  itemTypes,
  default_value,
  display_name,
  besideAdd,
  ...rest
}: IArrayAutoProps): any => {
  const formatValue = useFormValueLabel();
  const fieldWords = useReqraftLabels().fields;
  // a destructive control's look, the same wherever reqraft draws one (`useDestructiveButtonProps`)
  const destructive = useDestructiveButtonProps();
  const confirmAction = useReqoreProperty('confirmAction');
  const [localValue, setLocalValue] = useState(value);
  const [localItemTypes, setLocalItemTypes] = useState<(string | undefined)[]>(
    () => itemTypes ?? []
  );
  const openElements = isUntypedOptionType(rest.type);
  // The row this component just created, so its sub-form can open the field it
  // cannot be saved without. Only a row added HERE gets it: the rows already in
  // the value were added by an earlier session (or arrived from the server), and
  // opening one of those on mount would be this component reopening a decision
  // the author already made.
  const [justAddedIndex, setJustAddedIndex] = useState<number | undefined>(undefined);
  // The items added here that nobody has left yet. An empty one is not wrong while it is being filled in, as an
  // empty field of a new form is not (a new item said "Value must be an exact number" before anyone had typed in
  // it); leaving it, or what is typed in it, is judged as before.
  const [freshItems, setFreshItems] = useState<number[]>([]);
  // What each item's sub-form still needs, as the sub-form reports it. A calm
  // compact sub-form draws no readiness line of its own, so the item's header
  // says it; a classic or non-compact one still says it itself, and saying it
  // twice would be noise.
  const saysItemAttention = useIsCalmForm() && !!rest.compact;
  const [itemAttention, setItemAttention] = useState<Record<number, IFormAttention>>({});
  const reportItemAttention = (idx: number) => (attention: IFormAttention) =>
    setItemAttention((prev) =>
      isEqual(prev[idx], attention) ? prev : { ...prev, [idx]: attention }
    );

  useWhyDidYouUpdate(`Array Auto ${name}`, {
    name,
    onChange,
    value,
    default_value,
    display_name,
    ...rest,
  });

  // The parent's echo of an emit still in flight is not a change: copying it
  // over the local list lost what was edited since. See `EmittedValues`.
  const emitted = useEmittedValues<unknown>(isEqual);

  /* What is edited and not yet reported: the pause below dies with the field, and Done closes the field
     inside it. See `usePendingEdit`. */
  const pending = usePendingEdit<{ values: typeof localValue; types: (string | undefined)[] }>(
    ({ values, types }) => {
      if (!isEqual(values, emitted.settled(value)) || (openElements && !isEqual(types, itemTypes ?? []))) {
        emitted.record(values);
        onChange?.(name, values, openElements ? types : undefined);
      }
    }
  );

  useEffect(() => {
    if (emitted.isEcho(value)) {
      return;
    }
    // the parent has a value of its own: what was edited before it is no edit to send any more
    pending.release();
    setLocalValue(value);
    if (openElements) {
      setLocalItemTypes(itemTypes ?? []);
    }
  }, [JSON.stringify(value), JSON.stringify(itemTypes)]);

  useEffect(() => {
    if (
      !isEqual(localValue, emitted.settled(value)) ||
      (openElements && !isEqual(localItemTypes, itemTypes ?? []))
    ) {
      pending.hold({ values: localValue, types: localItemTypes });
    } else {
      pending.release();
    }
  }, [JSON.stringify(localValue), JSON.stringify(localItemTypes)]);

  useDebounce(
    () => {
      pending.release();
      // only a change is reported: an untouched list, the one it was opened with, says nothing
      if (
        isEqual(localValue, emitted.settled(value)) &&
        (!openElements || isEqual(localItemTypes, itemTypes ?? []))
      ) {
        return;
      }
      emitted.record(localValue);
      onChange?.(name, localValue, openElements ? localItemTypes : undefined);
    },
    rest.debounceMs ?? 300,
    [JSON.stringify(localValue), JSON.stringify(localItemTypes)]
  );

  /* Every edit of the list. With no pause asked for (`debounceMs` 0) it is reported at once, in the handler that
     made it, so a form submitted by the next click sees it and nothing is held back. */
  const editList = (next: any[], nextTypes: (string | undefined)[] = localItemTypes) => {
    setLocalValue(next);
    if (openElements) {
      setLocalItemTypes(nextTypes);
    }
    if (rest.debounceMs === 0) {
      pending.release();
      if (
        !isEqual(next, emitted.settled(value)) ||
        (openElements && !isEqual(nextTypes, itemTypes ?? []))
      ) {
        emitted.record(next);
        onChange?.(name, next, openElements ? nextTypes : undefined);
      }
    }
  };

  const addValue: () => void = () => {
    setJustAddedIndex(localValue.length);
    setFreshItems((prev) => [...prev, localValue.length]);
    editList([...localValue, defaultValueByType[rest.type]], [...localItemTypes, undefined]);
  };

  const handleRemoveClick: (id: number) => void = (id) => {
    editList(
      localValue.filter((_, idx) => idx !== id),
      localItemTypes.filter((_, idx) => idx !== id)
    );
    // the items after it move up one place
    setFreshItems((prev) => prev.filter((idx) => idx !== id).map((idx) => (idx > id ? idx - 1 : idx)));
  };

  // focus leaving the item, not moving within it
  const leaveItem = (idx: number) => (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setFreshItems((prev) => (prev.includes(idx) ? prev.filter((item) => item !== idx) : prev));
    }
  };

  const handleChange: (idx: string, itemValue: any, itemType?: string) => void = (
    idx,
    itemValue,
    itemType
  ) => {
    const newValues = [...localValue];
    const index = Number(idx);
    newValues[index] = itemValue;

    if (openElements) {
      const nextTypes = [...localItemTypes];
      if (itemType !== undefined) {
        nextTypes[index] = itemType;
      }
      editList(newValues, nextTypes);
      return;
    }

    editList(newValues);
  };

  const showValidationMessage = (value, idx: number) => {
    if (freshItems.includes(idx) && isEmptyItem(value)) {
      return null;
    }

    const validationResult = validateFieldWithResult(
      (openElements && localItemTypes[idx]) || rest.type,
      value
    );

    if (!validationResult.isValid) {
      return (
        <ReqoreControlGroup vertical>
          <ReqoreVerticalSpacer height={5} />
          <ReqoreTag
            intent='danger'
            size='tiny'
            minimal
            icon='ErrorWarningLine'
            label={validationResult.reason}
          />
        </ReqoreControlGroup>
      );
    }

    return null;
  };

  const addButton = (
    <ReqoreButton
      className='array-auto-add'
      onClick={addValue}
      icon='AddLine'
      fixed
      size={rest.size}
      disabled={rest.disabled || rest.readOnly}
    >
      {fieldWords.addNewItem(display_name || name)}
    </ReqoreButton>
  );

  // Render list of auto fields
  return (
    <ReqoreControlGroup vertical fluid>
      {map(localValue, (val: string | number, idx: string) => {
        // The same field the collapsed preview promotes, resolved by the same
        // definition — see `recordIdentity`. A list of seven methods headed
        // `#1 … #7` makes the reader open each one to find out which is which,
        // and heading them differently in the preview and the editor would make
        // one item answer to two names.
        const identity =
          val && typeof val === 'object' && !Array.isArray(val)
            ? recordIdentity(val as Record<string, unknown>, rest.arg_schema, formatValue)
            : undefined;

        return (
        <ReqorePanel
          key={idx}
          // `#N` stays as the fallback: a row whose identifying field is still
          // empty (one just added) has nothing to be called yet, and a blank
          // heading would be worse than a number.
          label={identity?.text || `#${idx + 1}`}
          tooltip={identity?.label}
          unMountContentOnCollapse={false}
          // The position moves to the badge once the name owns the heading, so
          // "which of these is third" stays answerable.
          badge={identity ? `#${idx + 1}` : display_name || name}
          collapsible
          responsiveActions={false}
          responsiveTitle={false}
          className='array-auto-item'
          onBlur={leaveItem(Number(idx))}
          collapseButtonProps={{
            transparent: true,
            style: {
              paddingLeft: 0,
              paddingRight: 0,
              minWidth: '10px',
            },
          }}
          size='small'
          minimal
          actions={[
            {
              as: ItemAttention,
              props: itemAttention[Number(idx)],
              show: saysItemAttention && !!itemAttention[Number(idx)]?.count,
            },
            {
              show: size(localValue) !== 1 && !rest.disabled && !rest.readOnly,
              icon: 'DeleteBinLine',
              ...destructive,
              className: 'array-auto-item-remove',
              tooltip: fieldWords.removeItem,
              onClick: () =>
                confirmAction({
                  onConfirm: () => handleRemoveClick(Number(idx)),
                }),
              minimal: true,
            },
          ]}
        >
          <TemplateField
            key={idx}
            component={AutoFormField}
            {...rest}
            fluid
            allowCustomValues
            allowFunctions
            allowTemplates
            defaultType={rest.type}
            defaultInternalType={openElements ? localItemTypes[Number(idx)] : undefined}
            name={`${name}-${idx}`}
            // AFTER `{...rest}` on purpose: this is the one prop that differs
            // per row, and spreading rest over it would give every row the same
            // answer. Rides TemplateField's `rest` into the row's AutoFormField,
            // which hands it to the row's nested FormEngine (case 'hash').
            expandFirstRequired={Number(idx) === justAddedIndex}
            // Per row for the same reason: each item reports its own sub-form.
            onSubFormAttentionChange={reportItemAttention(Number(idx))}
            value={val}
            onChange={(_name, value, itemType) => handleChange(idx, value, itemType)}
          />
          {showValidationMessage(val, Number(idx))}
        </ReqorePanel>
        );
      })}
      {/* The add control is an ordinary button as wide as its words, with one leading +: an
          action, not a colored bar across the field (a filled indigo bar read as a status). What the
          field puts beside it (`besideAdd`) shares its row. */}
      {besideAdd ?
        <ReqoreControlGroup className='array-auto-add-row' gapSize='small' fluid={false} wrap>
          {addButton}
          {besideAdd}
        </ReqoreControlGroup>
      : addButton}
    </ReqoreControlGroup>
  );
};
