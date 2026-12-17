import { ReqoreMultiSelect } from '@qoretechnologies/reqore';
import type { TReqoreSelectValue } from '@qoretechnologies/reqore/dist/components/Select';
import { TReqoreMultiSelectItem } from '@qoretechnologies/reqore/dist/components/MultiSelect';
import { IQorusAllowedValue } from '@qoretechnologies/ts-toolkit';
import { memo, useMemo } from 'react';
import { allowedValueName, allowedValueOf } from '../../../../helpers/allowedValues';
import { useReadableOpacity } from '../../../../hooks/useReadableOpacity';
import {
  getSelectItemShortDescription,
  getSelectItemUnavailability,
  UNAVAILABLE_ITEM_CLASS,
} from '../select/SelectCollection';
import { typedValueOfferProps } from '../select/typedValueOffer';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';

// The picker identifies an item by its scalar value. A saved item can also be a named or typed record.
const selectionKey = (item: unknown): TReqoreSelectValue => {
  if (typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean') return item;
  const key = allowedValueOf(item as IQorusAllowedValue);
  if (typeof key === 'string' || typeof key === 'number' || typeof key === 'boolean') return key;
  return JSON.stringify(item) ?? String(item);
};

export interface IMultiSelectFormFieldProps {
  formatItemLabel?: (item: unknown) => string | undefined;
  /** Currently selected values in the form’s stored representation. */
  value?: unknown[];
  /** The fixed list of allowed items */
  items: IQorusAllowedValue[];
  canCreateItems?: boolean;
  /** The field's own words for the row offering the typed text (`canCreateItems`); see `SelectFormField`. */
  typedValueLabel?: string;
  onChange: (value: unknown[]) => void;
  disabled?: boolean;
  size?: string;
}

/**
 * Multi-select built on top of ReqoreMultiSelect. Used by FormField for
 * `multi-select` fields and `list` fields with `element_allowed_values`.
 * Aligned to qorus-ide's `MultiSelectField` portable behaviour
 * (FIELD_STACK_REPORT batch): selected values missing from the allowed list
 * still render as chips, a `*` wildcard collapses the selection and disables
 * the other items, and item chips wrap with the description as tooltip. The
 * host's editor dialog / FieldEnhancer `reference` machinery is app-coupled
 * and not ported.
 */
export const MultiSelectFormField = memo(
  ({
    value = [],
    items,
    onChange,
    disabled,
    size,
    canCreateItems,
    typedValueLabel,
    formatItemLabel,
  }: IMultiSelectFormFieldProps) => {
    const fieldWords = useReqraftLabels().fields;
    // an item that cannot be picked is dimmed, as far as its name still reads
    const unavailableOpacity = useReadableOpacity(0.55);
    const storedItems = useMemo(
      () => new Map(value.map((item) => [selectionKey(item), item])),
      [value]
    );
    const selectedValues = Array.from(storedItems.keys());
    const originals = useMemo(() => {
      const byKey = new Map<TReqoreSelectValue, unknown>();
      for (const item of items) {
        const original = allowedValueOf(item);
        byKey.set(selectionKey(original), original);
      }
      // Keep the stored representation when a catalogue entry names the same selection.
      storedItems.forEach((original, key) => byKey.set(key, original));
      return byKey;
    }, [items, storedItems]);

    /**
     * The values this picker will not take, by their selection keys.
     *
     * Only a refusal the SERVER resolved reaches here: this component is handed
     * the raw `allowed_values`, not the mapped items the single-value pickers
     * build, so a value's own `depends_on` is not judged against the form —
     * see `design/UNAVAILABLE_ALLOWED_VALUES.md`.
     */
    const refusedValues = useMemo<Set<TReqoreSelectValue>>(
      () =>
        new Set(
          items
            .filter(
              (item) =>
                !!getSelectItemUnavailability({
                  disabled: item.disabled,
                  messages: item.messages,
                })
            )
            .map((item) => selectionKey(allowedValueOf(item)))
        ),
      [JSON.stringify(items)]
    );

    const reqoreItems = useMemo<TReqoreMultiSelectItem<TReqoreSelectValue>[]>(() => {
      const base = items.map((item): TReqoreMultiSelectItem<TReqoreSelectValue> => {
        const itemValue = allowedValueOf(item);
        const key = selectionKey(itemValue);
        const label = formatItemLabel?.(storedItems.get(key) ?? itemValue);
        const description = getSelectItemShortDescription(item);
        /* Never reqore's `disabled` for a refused VALUE: it applies
           `DisabledElement` (`pointer-events: none`), which takes the row's
           tooltip with it — the one place the whole reason fits. The
           refusal itself is in `onValueChange` below, because reqore owns
           this list's selection and there is no per-row handler to drop. */
        const unavailable = getSelectItemUnavailability({
          disabled: item.disabled,
          messages: item.messages,
        });

        return {
          // its value and its name however the entry is written: an envelope, a bare value or a name
          value: key,
          label: label === undefined ? allowedValueName(item) : label || '—',
          description:
            unavailable ?
              [unavailable.title, unavailable.content, description].filter(Boolean).join(' — ')
            : description,
          tooltip: unavailable ? unavailable.content : undefined,
          icon: unavailable ? ('LockLine' as const) : undefined,
          className: unavailable ? UNAVAILABLE_ITEM_CLASS : undefined,
          effect: unavailable ? { opacity: unavailableOpacity } : undefined,
          readOnly: !!unavailable,
          wrap: true,
          /* IDE parity: when `*` is selected, every other item is disabled.
               That one stays reqore's `disabled` — the wildcard is a state of
               the SELECTION rather than a refusal of the value, and it has no
               reason of its own to protect. */
          disabled: selectedValues.includes('*') && allowedValueOf(item) !== '*',
        };
      });

      // IDE parity: selected values that aren't in the allowed list still
      // render as (removable) items.
      const extras = selectedValues
        .filter((val) => !base.some((item) => item.value === val))
        .map((key): TReqoreMultiSelectItem<TReqoreSelectValue> => ({
          value: key,
          label: (formatItemLabel?.(storedItems.get(key)) ?? String(key)) || '—',
          wrap: true,
        }));

      return [...base, ...extras];
    }, [items, storedItems, formatItemLabel, unavailableOpacity]);

    return (
      <ReqoreMultiSelect
        items={reqoreItems}
        value={selectedValues}
        onValueChange={(selected) => {
          /* The refusal, for the same reason the rows carry no `disabled`: the
             row itself has no handler to withhold, so this is where a refused
             value is dropped. A value already HELD is kept even once it is
             refused — the picker will not take it again, but clearing an
             answer the author gave because a sibling edit closed the value is
             worse than holding one the form can no longer offer.

             Before the wildcard, so that a refused `*` is refused too. */
          const accepted = selected.filter(
            (val) => selectedValues.includes(val) || !refusedValues.has(val)
          );

          // IDE parity: picking the `*` wildcard collapses the selection.
          onChange?.(
            accepted.includes('*') ? ['*'] :
              accepted.map((key) => originals.has(key) ? originals.get(key) : key)
          );
        }}
        disabled={disabled}
        size={size as any}
        selectedItemSize={size as any}
        canCreateItems={canCreateItems}
        {...(canCreateItems ? typedValueOfferProps(fieldWords, typedValueLabel) : {})}
        enterKeySelects
        canRemoveItems
        showNoItemsMessage={false}
        selectorProps={{ useTargetWidth: false }}
      />
    );
  }
);
