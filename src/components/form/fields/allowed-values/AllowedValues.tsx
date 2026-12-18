// Ported verbatim from qorus-ide `src/components/AllowedValues/index.tsx`
// (FIELD_STACK_REPORT batch). Markup, props and the debounced local-value
// flow are preserved. Seams (IDE-only infrastructure, same classes as the
// ExpressionBuilder port):
// - `useSavedValues` — saved-values storage is the host's; a field that shows
//   saved values reads them from `SavedValuesContext` (see `savedValues.ts`).
// - `useSubscriptionEvents` (CONNECTION_DELETED pruning) — dropped.
// - `ConnectionManagement` per-item actions — dropped (actions omitted).
// - `Select` → reqraft `SelectFormField` (`items` instead of `defaultItems`,
//   single-arg `onChange`; `type`/`closeCollectionOnUnMount` not forwarded).
import {
  allowedValueName,
  allowedValueOf,
  heldAllowedValue,
} from '../../../../helpers/allowedValues';
import { ReqoreCheckbox, ReqoreControlGroup } from '@qoretechnologies/reqore';
import { IReqoreButtonProps } from '@qoretechnologies/reqore/dist/components/Button';
import { IQorusAllowedValue, TQorusType } from '@qoretechnologies/ts-toolkit';
import { size as count, isEqual } from 'lodash';
import { memo, useId, useMemo } from 'react';
import { useReadableOpacity } from '../../../../hooks/useReadableOpacity';
import { useDescriptionTooltips } from '../../../../helpers/descriptionTooltip';
import { besideItsInfo, describedControl } from '../../../Description/describedControl';
import { choicePictureState, pictureBesideTheName } from './choicePicture';
import {
  getSelectItemShortDescription,
  getSelectItemUnavailability,
  UNAVAILABLE_ITEM_CLASS,
} from '../select/SelectCollection';
import { ISelectFormFieldItem, SelectFormField as Select } from '../select/Select';
import type { TSelectFieldCollectionGroups } from '../select/SelectCollection';
import { useAllowedValueAvailability } from '../../engine/OptionFieldMessages';
import { ChoiceGroupHeading, useSelectedChoiceIntent } from '../ChoiceGroupHeading';
import type { IReqraftAllowedValue } from '../Field';
import { useSavedValueChoices } from './savedValues';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { useKeepsItsSize } from '../controlKeepsItsSize';

export interface IFieldAllowedValuesProps extends Pick<
  IReqoreButtonProps,
  'size' | 'disabled' | 'readOnly'
> {
  items: IQorusAllowedValue[];
  type: TQorusType;
  value: unknown;
  name?: string;
  onChange: (name: string, value: unknown) => void;
  allowCreation?: boolean;
  showDescription?: boolean;
  app?: string;
  action?: string;
  showSavedValues?: boolean;
  forceDropdown?: boolean;
  /** How the groups the values are listed in are drawn (the field's `allowed_values_groups`). */
  groups?: TSelectFieldCollectionGroups;
  /** The field's own placeholder: what the select holding its value says while it holds none. */
  placeholder?: string;
  /** The field's own words for the row offering the typed text (`allowCreation`); see `SelectFormField`. */
  typedValueLabel?: string;
  [key: string]: any;
}

const DISALLOW_COMPACT_AO_TYPES = ['connection'];

/**
 * Whether a creatable field's value is carried by the chip picker rather than
 * by a raw editor with a suggestion list beside it.
 *
 * String-valued only, and only with something to suggest. Every other shape a
 * creatable field can declare either does not fit a one-line chip (a document
 * — `long-string`, `binary`, `data`; a hash; a list) or would come back out of
 * one as a string (a number, a date), and a field with nothing to offer is
 * better served by the editor it has always had. Those keep today's rendering:
 * the raw editor, with the saved-and-suggested picker under it.
 *
 * `select-string` counts, and leaving it out was the bug. A picker field
 * declares its storage type (`*string`) and its `ui_type` (`select-string`),
 * and by the time a schema reaches here the two have been flattened to one:
 * `type` arrives as `select-string`. So this returned false for every such
 * field and NEITHER renderer stood down — the picker drew the value, and the
 * saved-and-suggested list drew the same candidates again underneath it. A
 * test's Service and Method fields showed 183 and 7 items twice over, in two
 * controls that set one value. A select-string's value IS a string and fits the
 * chip, which is the only thing this predicate is really asking.
 *
 * Both the renderer of the picker (`FieldAllowedValues`) and the renderer of
 * the raw editor (`AutoFormField`, `FormField`) ask this, so that exactly one
 * of them draws the value.
 */
export const rendersCreatableValueSelect = (
  type?: string,
  allowCreation?: boolean,
  items?: unknown[]
): boolean =>
  !!allowCreation && (type === 'string' || type === 'select-string') && count(items) > 0;

/**
 * Field types whose own editor draws their choices: an enum's radio group, and the
 * multi-select a list of choices is picked with. For these the single-choice picker
 * below is not the editor — drawn in its place, a field holding SEVERAL choices
 * (a key's permissions) could be given only one.
 */
export const DRAWS_OWN_CHOICES_TYPES: readonly string[] = ['enum', 'select-array', 'multi-select'];

export const FieldAllowedValuesCheckGroup = memo(
  ({
    items,
    multiSelect,
    onChange,
    name,
    value,
    label,
    ...rest
  }: Partial<Omit<IFieldAllowedValuesProps, 'items'>> & {
    multiSelect?: boolean;
    items: ISelectFormFieldItem[];
    /**
     * The field's own name, used as the group's heading.
     *
     * A picker headed by what it IS beats one headed by a generic instruction:
     * "Select one:" says nothing the shape of a radio group has not already
     * said, and in a container that absorbs a sibling it forced the field's name
     * to be printed a second time beside the group. Falls back to the
     * instruction when a field declares no display name.
     */
    label?: string;
  }) => {
    const selectedChoiceIntent = useSelectedChoiceIntent();
    const fieldWords = useReqraftLabels().fields;
    // a group of radios is as wide as its choices: the row's insert button comes right after it
    useKeepsItsSize();

    // an item that cannot be picked is dimmed, as far as its name still reads
    const unavailableOpacity = useReadableOpacity(0.55);
    // a choice's description card: markdown drawn, opened by a tap on touch (`descriptionTooltip`)
    const descriptions = useDescriptionTooltips();
    // one choice of several is a radio, in a group of its own
    const choiceGroup = useId();
    /** Whether a choice is held: one of several, or the one. */
    const isChosen = (itemValue: unknown) =>
      multiSelect ?
        Array.isArray(value) && value.some((v) => isEqual(v, itemValue))
      : value !== undefined && value !== null && isEqual(value, itemValue);
    // once one is chosen, the others' pictures are gray (`pictureBesideTheName`)
    const anyChosen = (items ?? []).some((item) => isChosen(item.value));
    return (
      <ReqoreControlGroup vertical size={rest.size || 'small'} gapSize='tiny'>
        <ChoiceGroupHeading>
          {label ? `${label}:`
          : multiSelect ? fieldWords.selectOneOrMore
          : fieldWords.selectOne}
        </ChoiceGroupHeading>
        {items?.map((item, index) => {
          const unavailable = getSelectItemUnavailability(item);
          const choiceName = item.display_name || JSON.stringify(item.value);
          // with a mouse, the hover; on a touch screen, an ⓘ beside the box, whose tap only ticks it
          const described = describedControl(getSelectItemShortDescription(item), descriptions, choiceName);

          return besideItsInfo(
            <ReqoreCheckbox
              margin='right'
              label={choiceName}
              /* One choice is a radio, several are checkboxes; a choice with a picture (a language's logo) has it
                 beside its name, and keeps its radio or box, which says it is chosen without color.
                 A refused one keeps its lock. */
              type={multiSelect ? 'checkbox' : 'radio'}
              name={multiSelect ? undefined : choiceGroup}
              {...pictureBesideTheName(
                item.image,
                rest.size || 'small',
                choicePictureState(isChosen(item.value), anyChosen)
              )}
              tooltip={described.tooltip}
              /* The reason is IN the row: a checkbox has no body to put it in,
                 and a hover is the one affordance a touch screen and a keyboard
                 never reach. */
              description={unavailable?.content}
              className={unavailable ? UNAVAILABLE_ITEM_CLASS : undefined}
              /* `labelEffect`, not `effect`: a non-switch `ReqoreCheckbox`
                 destructures `effect` out and never applies it, so the dimming
                 this asked for never appeared. The NAME is also the right
                 thing to dim — `description` above carries the reason, and a
                 reason has to stay readable. */
              labelEffect={unavailable ? { opacity: unavailableOpacity } : undefined}
              uncheckedIcon={unavailable ? 'LockLine' : undefined}
              /* The FIELD's `disabled` still goes through reqore — a field nobody
                 may edit has no explanation to protect. A refused VALUE never
                 does: `DisabledElement` is `pointer-events: none` and would take
                 its tooltip with it. */
              disabled={rest.disabled}
              /* `cursor: not-allowed` from reqore's own `ReadOnlyElement`,
                 which keeps the pointer events the tooltip is read through.
                 It does not withhold `onClick` — the handler below does. */
              readOnly={rest.readOnly || !!unavailable}
              intent={selectedChoiceIntent(item.value === value)}
              // `isEqual`, and only once there is a value to match. The single
              // -select branch compared JSON.stringify(value) with
              // JSON.stringify(item.value), and JSON.stringify(undefined) is
              // undefined — so an unset field whose items carry no resolved value
              // compared undefined with undefined and reported EVERY option as
              // checked, on a field that was simultaneously "This field is
              // required". Nothing selected must read as nothing selected.
              checked={
                multiSelect
                  ? Array.isArray(value) && value.some((v) => isEqual(v, item.value))
                  : value !== undefined && value !== null && isEqual(value, item.value)
              }
              onClick={
                unavailable ? undefined : (
                  () => {
                    if (multiSelect) {
                      let newValue: unknown[] = Array.isArray(value) ? [...value] : [];

                      if (newValue.some((v) => isEqual(v, item.value))) {
                        newValue = newValue.filter((v) => !isEqual(v, item.value));
                      } else {
                        newValue.push(item.value);
                      }

                      onChange(name, newValue);
                    } else {
                      onChange(name, isEqual(value, item.value) ? undefined : item.value);
                    }
                  }
                )
              }
            />,
            described.info,
            /* The value, as JSON: `toString()` gave a choice not resolved yet no key, and every object
               value the same "[object Object]". Its position stands in for a choice that has none. */
            JSON.stringify(item.value) ?? `#${index}`
          );
        })}
      </ReqoreControlGroup>
    );
  }
);

export const FieldAllowedValues = memo(
  ({
    items = [],
    type,
    onChange,
    value,
    allowCreation,
    showSavedValues,
    showDescription,
    forceDropdown,
    size,
    disabled,
    name,
    readOnly,
    label,
    groups,
    placeholder,
    typedValueLabel,
  }: IFieldAllowedValuesProps) => {
    const fieldWords = useReqraftLabels().fields;
    /* Resolved against the form this field stands in — the value's own
       `depends_on`, and a refusal the server had already decided. Both end up
       as one state on the item: no click handler, and a reason to read. */
    const availability = useAllowedValueAvailability(items as IReqraftAllowedValue[]);
    const savedValues = useSavedValueChoices(type);
    const offersSavedValues = !!showSavedValues && !readOnly && !disabled && count(savedValues) > 0;

    const fullItems = useMemo(() => {
      const result = [
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        ...items.map(({ metadata, value, ...rest }, index) => {
          const resolved = availability[index];

          return {
            // its value and its name however the entry is written: an envelope, a bare value or a name
            value: allowedValueOf({ value, name: rest.name }),
            ...rest,
            display_name: allowedValueName({ ...rest, value }),
            disabled: rest.disabled || resolved?.available === false,
            unavailable:
              resolved && !resolved.available ?
                {
                  title: resolved.title,
                  content: resolved.reason as string,
                  intent: resolved.intent,
                }
              : undefined,
          };
        }),
      ] as ISelectFormFieldItem[];

      if (offersSavedValues) {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        result.push(...savedValues.map(({ valueType, ...saved }) => saved));
      }

      return result;
    }, [JSON.stringify(items), availability, type, value, offersSavedValues, savedValues]);

    const style = useMemo(() => ({ width: '100%' }), []);

    if (
      !count(fullItems) ||
      DRAWS_OWN_CHOICES_TYPES.includes(type as string) ||
      (!count(items) && !offersSavedValues)
    ) {
      return null;
    }

    // Creatable, and the value fits a chip: ONE control that both holds the
    // value and offers the candidates, instead of a raw editor with a
    // value-less suggestion picker beside it. The author sees what is set
    // without having to read a path out of a text box.
    if (rendersCreatableValueSelect(type, allowCreation, items)) {
      return (
        <Select
          items={fullItems}
          groups={groups}
          value={value}
          onChange={(value) => onChange(name, value)}
          canCreateItems
          typedValueLabel={typedValueLabel}
          fluid
          fixed={false}
          showDescription={Boolean(showDescription || showDescription === undefined)}
          style={style}
          size={size}
          disabled={disabled || readOnly}
          placeholder={placeholder}
        />
      );
    }

    // These are simple allowed values
    if (count(items) && !allowCreation) {
      if (count(fullItems) <= 3 && !DISALLOW_COMPACT_AO_TYPES.includes(type)) {
        return (
          <FieldAllowedValuesCheckGroup
            items={fullItems}
            onChange={onChange}
            value={value}
            name={name}
            label={label}
            // the form's control size, as the select box below takes it: a calm form's one height
            size={size}
          />
        );
      }

      return (
        <Select
          items={fullItems}
          groups={groups}
          value={value}
          onChange={(value) => onChange(name, value)}
          fluid
          fixed={false}
          showDescription={Boolean(showDescription || showDescription === undefined)}
          forceDropdown={forceDropdown}
          style={style}
          size={size}
          disabled={disabled}
          placeholder={placeholder}
        />
      );
    }

    // The suggestions beside the field's own editor: a pick replaces what it holds, and the list ticks the
    // suggestion it holds, if it holds one. The field's own placeholder is its editor's, not this list's.
    return (
      <Select
        items={fullItems}
        groups={groups}
        markedValue={heldAllowedValue(value, items)}
        onChange={(value) => onChange(name, value)}
        fluid
        fixed={false}
        showDescription={false}
        forceDropdown={forceDropdown}
        style={style}
        minimal
        placeholder={fieldWords.savedAndSuggestedValues}
        size={size}
        disabled={disabled}
        icon='SaveFill'
      />
    );
  }
);
