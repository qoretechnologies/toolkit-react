import {
  ReqoreButton,
  ReqoreDropdown,
  ReqoreMenu,
  ReqoreMenuItem,
  ReqoreSelect,
  ReqoreTag,
} from '@qoretechnologies/reqore';
import { IReqoreButtonProps } from '@qoretechnologies/reqore/dist/components/Button';
import { IReqoreDropdownItem } from '@qoretechnologies/reqore/dist/components/Dropdown/list';
import { TReqoreSelectItem } from '@qoretechnologies/reqore/dist/components/Select';
import { TReqoreIntent } from '@qoretechnologies/reqore/dist/constants/theme';
import { IReqoreIconName } from '@qoretechnologies/reqore/dist/types/icons';
import { isEqual, omit } from 'lodash';
import { memo, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { RowOpenPickerContext } from '../../engine/rowOpenPicker';
import {
  getSelectItemShortDescription,
  getSelectItemUnavailability,
  ISelectFieldCollectionItem,
  SelectFieldCollection,
  TSelectFieldCollectionGroups,
  UNAVAILABLE_ITEM_CLASS,
} from './SelectCollection';
import { useUnavailableLabelOpacity } from './unavailableRow';
import { typedValueOfferProps } from './typedValueOffer';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { useIsCalmForm } from '../../engine/formAppearance';

/** The color the anchored list of choices is drawn in. */
export const ANCHORED_LIST_MAIN = '#010811';
const CLASSIC_LIST_THEME = { main: ANCHORED_LIST_MAIN } as const;

export type ISelectFormFieldItem = ISelectFieldCollectionItem;

export interface ISelectFormFieldProps {
  items?: ISelectFormFieldItem[];
  value?: unknown;
  onChange?: (value: unknown) => void;
  placeholder?: string;
  disabled?: boolean;
  predicate?: (value: unknown) => boolean;
  filters?: string[];
  autoSelect?: boolean;
  asMenu?: boolean;
  icon?: IReqoreIconName;
  showDescription?: 'tooltip' | boolean;
  /**
   * Renders the picker as a chip plus a searchable list, and lets a value that
   * no item offers be entered. The value the caller gets back is one of the
   * offered values, unchanged, whenever it matches one; a value created by the
   * author comes back as the string they typed, so only call this for a field
   * whose value is a string.
   */
  canCreateItems?: boolean;
  /**
   * The field's own words for the row offering the typed text as the value (`canCreateItems`), with `{value}` where
   * the text goes: an answer field's "Answer “{value}”". The page's ("Use “…”") where not given.
   */
  typedValueLabel?: string;
  /** Label for the CLOSED trigger in place of the selected item's
   * `display_name` — the open list keeps the item labels (e.g. a unit symbol
   * on the trigger, full names in the picker). Ignored while nothing is
   * selected. */
  valueLabel?: string;
  /**
   * The value the list marks as held, for a list whose trigger does not draw it: the suggestions beside an editor
   * that holds the field's value ("Saved & suggested values"). The trigger keeps its own name, and the list ticks
   * the suggestion the field holds, so a pick reads as replacing it: where the option takes a
   * single value, selecting another replaces the one that is there.
   */
  markedValue?: unknown;
  /**
   * How the groups the items are listed in (`groups` on each item) are drawn: a heading's label and icon, the
   * groups' order, and which start folded (a folded group opens while a search runs). The full list of choices
   * (`forceDropdown={false}`) draws them; the anchored list lists the items flat.
   */
  groups?: TSelectFieldCollectionGroups;
  showPlaceholder?: boolean;
  showRightIcon?: boolean;
  /** @deprecated The control never says how many choices it has, so this changes nothing. */
  hideItemCount?: boolean;
  /**
   * Offer a search box at the top of the anchored list (default `true`). Turn it
   * off for a short, fixed list, where a search box only takes room.
   */
  filterable?: boolean;
  forceDropdown?: boolean;
  fluid?: boolean;
  flat?: boolean;
  intent?: TReqoreIntent;
  tooltip?: IReqoreButtonProps['tooltip'];
  size?: IReqoreButtonProps['size'];
  minimal?: boolean;
  [key: string]: unknown;
}

const valueToShow = (value: unknown) =>
  typeof value === 'object' ? JSON.stringify(value) : value?.toString();

const fixItems = (
  items: (ISelectFormFieldItem & { name?: unknown })[] = []
): ISelectFormFieldItem[] =>
  items.map((item) => ({
    ...item,
    display_name: item.display_name || item.name?.toString() || valueToShow(item.value),
    value: item.value ?? item.name,
  }));

/** The icon of a value, or of a choice, with an error. */
const VALUE_ERROR_ICON: IReqoreIconName = 'ErrorWarningLine';
/** The arrow of a closed list, the one Reqore draws where the list has no icon of its own. */
const LIST_ARROW_ICON: IReqoreIconName = 'ArrowDownSFill';
/** How many choices with a problem the closed control names. */
const NAMED_PROBLEMS = 3;

const isFaultyItem = (item: ISelectFormFieldItem, intent: 'danger' | 'warning'): boolean =>
  item.intent === intent ||
  !!item.messages?.some((message) => message.intent === intent) ||
  (intent === 'warning' && !!(item.metadata as Record<string, unknown>)?.needs_auth);

/** Whether the value has a problem of this kind or, with no value, any of the choices. */
const hasFault = (items: ISelectFormFieldItem[], intent: 'danger' | 'warning', value?: unknown) =>
  items.some((item) => (!value || isEqual(item.value, value)) && isFaultyItem(item, intent));
const hasError = (items: ISelectFormFieldItem[], value?: unknown) =>
  hasFault(items, 'danger', value);
const hasWarning = (items: ISelectFormFieldItem[], value?: unknown) =>
  hasFault(items, 'warning', value);

/** The choices with a problem: those with an error, or else those with a warning. */
const getFaultyChoices = (items: ISelectFormFieldItem[]) =>
  (['danger', 'warning'] as const)
    .map((intent) => ({ intent, faulty: items.filter((item) => isFaultyItem(item, intent)) }))
    .find(({ faulty }) => faulty.length > 0);

export const SelectFormField = memo(
  ({
    items: rawItems = [],
    value,
    onChange,
    predicate,
    placeholder,
    disabled,
    autoSelect,
    asMenu,
    icon,
    filters,
    showDescription = true,
    canCreateItems,
    typedValueLabel,
    valueLabel,
    markedValue,
    groups,
    showPlaceholder = true,
    showRightIcon = true,
    filterable = true,
    forceDropdown = true,
    fluid,
    flat,
    intent,
    size: componentSize,
    ...callerProps
  }: ISelectFormFieldProps) => {
    // Callers may still pass the retired `hideItemCount`; it must not reach the button as an attribute.
    const rest = omit(callerProps, 'hideItemCount');
    const { fields: fieldWords } = useReqraftLabels();
    /* A chosen value's color where the caller gives none: blue in the classic look; none in the calm one, where blue
       says only "a filter is on" and the value itself says what is chosen (as `useSelectedChoiceIntent` does for a
       field's radios). The expression builder's operation is the case that was reported. */
    const calm = useIsCalmForm();
    const chosenIntent: TReqoreIntent | undefined = calm ? undefined : 'info';
    // the name of an item that cannot be picked is dimmed, as far as it still reads
    const unavailableOpacity = useUnavailableLabelOpacity();
    const [items, setItems] = useState<ISelectFormFieldItem[]>(fixItems(rawItems));
    const [collectionOpen, setCollectionOpen] = useState(false);
    // Reqore owns the anchored list's open state; this mirrors it so the
    // trigger can say `aria-expanded` truthfully.
    const [dropdownOpen, setDropdownOpen] = useState(false);

    /* A compact row the author opened into THIS control asks it to show the
       choices, instead of drawing a closed trigger that reprints the value the
       collapsed row had just printed (see `RowOpenPickerContext`). A rising
       edge, so closing the list again does not fight the instruction. */
    // Composed rather than replaced: `rest` is spread onto the dropdown and a
    // caller may already be watching it.
    const callerToggle = (rest as { onToggleChange?: (open: boolean) => void }).onToggleChange;
    const handleDropdownToggle = useCallback(
      (open: boolean) => {
        setDropdownOpen(open);
        callerToggle?.(open);
      },
      [callerToggle]
    );

    const rowAsksForTheChoices = useContext(RowOpenPickerContext);


    useEffect(() => {
      setItems(fixItems(rawItems));
    }, [JSON.stringify(rawItems)]);

    const handleSelectClick = useCallback(
      (item: Partial<ISelectFormFieldItem>) => {
        if (isEqual(item.value, value)) {
          return;
        }
        onChange?.(item.value);
        setCollectionOpen(false);
      },
      [onChange, value]
    );

    const getItemDescription = useCallback(
      (itemValue: unknown) => {
        const item = items.find((item) => isEqual(item.value, itemValue));
        return getSelectItemShortDescription(item);
      },
      [items]
    );

    const filteredItems: ISelectFormFieldItem[] = useMemo((): ISelectFormFieldItem[] => {
      return items.filter((item) => {
        if (predicate) {
          return predicate(item.value);
        }
        return true;
      });
    }, [predicate, items]);

    const reqoreItems: IReqoreDropdownItem[] = useMemo(() => {
      return filteredItems.map((item) => {
        /* The dropdown used to drop `messages` on the floor, so a value refused
           with a reason arrived here as a row that simply would not respond.
           The reason leads the description — a reader who has just been refused
           a choice is looking for why, not for what the value would have
           done. */
        const unavailable = getSelectItemUnavailability(item);
        const description = getItemDescription(item.value) as string;

        return {
          label: item.display_name || valueToShow(item.value),
          description:
            unavailable ?
              [unavailable.title, unavailable.content, description].filter(Boolean).join(' — ')
            : description,
          /* Read in full on hover, however narrow the list is. */
          tooltip: unavailable ? unavailable.content : undefined,
          icon: unavailable ? ('LockLine' as const) : undefined,
          value: item.value,
          selected: isEqual(item.value, value ?? markedValue),
          intent: item.intent,
          className: unavailable ? UNAVAILABLE_ITEM_CLASS : undefined,
          /* Its name dimmed through reqore's own `labelEffect`, and never
             through `disabled`: that applies `DisabledElement` (`pointer-events:
             none`), which takes the tooltip with it — the only place the whole
             reason fits. Only the name: the reason under it has to read, and a
             row with an `effect` is filled by reqore (`getUnavailableLabelOpacity`).
             The row is made inert by having no handler, as in the collection. */
          labelEffect:
            unavailable ?
              { opacity: unavailableOpacity(item.intent, calm ? undefined : ANCHORED_LIST_MAIN) }
            : undefined,
          style: unavailable ? { cursor: 'not-allowed' } : undefined,
          onClick: unavailable ? undefined : () => handleSelectClick(item),
        };
      });
    }, [
      JSON.stringify(filteredItems),
      value,
      JSON.stringify(markedValue),
      unavailableOpacity,
      calm,
    ]) as IReqoreDropdownItem[];

    const getItemShortDescription = useCallback(
      (itemName: unknown, defaultDesc = '') => {
        if (showDescription !== true) {
          return null;
        }
        if (!itemName) {
          return defaultDesc;
        }
        const item = items.find(
          (item) => isEqual(item.display_name, itemName) || isEqual(item.value, itemName)
        );
        return getSelectItemShortDescription(item, defaultDesc);
      },
      [items, showDescription]
    );

    const hasItemsWithDesc = useCallback((data: ISelectFormFieldItem[]) => {
      return data.some((item) => item.desc || item.short_desc);
    }, []);
    /* Which picker this control actually draws, on the SAME condition the
       trigger below is chosen by. The collection modal is rendered beside that
       trigger rather than as one of its branches, so it is not mutually
       exclusive with the anchored list — and `forceDropdown` DEFAULTS TO TRUE,
       which makes the list the usual trigger. Opening the collection for every
       row that asked for its choices therefore put a dialog on top of a
       dropdown, both listing the same items, for a single click. Reported on
       a Qlip review: "Should this really open both the dropdown and the
       modal dialog?" */
    const picksFromTheCollection = !asMenu && hasItemsWithDesc(items) && !forceDropdown;

    useEffect(() => {
      if (rowAsksForTheChoices && picksFromTheCollection) {
        setCollectionOpen(true);
      }
    }, [rowAsksForTheChoices, picksFromTheCollection]);

    const getLabel = useCallback((data: ISelectFormFieldItem[], val: unknown) => {
      return data?.find((item) => isEqual(item.value, val))?.display_name || valueToShow(val);
    }, []);

    const getIcon = useCallback(
      (
        data: ISelectFormFieldItem[],
        val: unknown
      ): Pick<IReqoreButtonProps, 'icon' | 'leftIconProps'> => {
        const item = data?.find((item) => isEqual(item.value, val));
        if (item?.image) {
          return {
            icon: 'CheckboxBlankLine',
            leftIconProps: {
              image: item.image as string,
              size: '30px',
              rounded: true,
            },
          };
        }
        return {
          icon: item?.icon || (hasError(data, val) ? VALUE_ERROR_ICON : icon),
        };
      },
      [icon]
    );

    /* A choice with a problem is told of on the closed control, before the list is opened: a sign in the problem's
       color, and the names of the choices in words. The icon that already marks a faulty value says it where there
       is one, so the control never draws two signs. */
    const triggerSigns = useMemo((): Pick<IReqoreButtonProps, 'icon' | 'leftIconProps' | 'badge'> => {
      const valueIcon = getIcon(items, value);
      const problem = getFaultyChoices(items);

      if (!problem) {
        return { ...valueIcon, badge: undefined };
      }

      const names = problem.faulty.map((item) => item.display_name || valueToShow(item.value));
      const words = fieldWords.choicesNeedAttention(
        names.slice(0, NAMED_PROBLEMS),
        Math.max(names.length - NAMED_PROBLEMS, 0)
      );
      const said = { tooltip: words, role: 'img', 'aria-label': words };

      if (valueIcon.icon === VALUE_ERROR_ICON) {
        return { ...valueIcon, leftIconProps: said, badge: undefined };
      }

      return {
        ...valueIcon,
        badge: {
          ...said,
          icon: problem.intent === 'danger' ? VALUE_ERROR_ICON : 'AlertLine',
          intent: problem.intent,
          // a tag dims its icon, which stands beside a label; here the icon is all there is
          leftIconProps: { effect: { opacity: 1 } },
          align: 'right',
          flat: flat ?? false,
        },
      };
    }, [items, value, getIcon, fieldWords, flat]);

    const autoSelectedItem = useMemo(
      () =>
        // Not when a value can be created: committing the sole offered item
        // takes the field straight past the one thing the author came to do.
        autoSelect && !canCreateItems && filteredItems.length === 1 && !filteredItems[0].disabled
          ? filteredItems[0]
          : undefined,
      [autoSelect, canCreateItems, filteredItems]
    );

    const creatableItems = useMemo<TReqoreSelectItem[]>(
      () =>
        filteredItems.map((item) => {
          /* The same shape as `reqoreItems` above, for the same reason: this
             branch passed the item's `disabled` straight to reqore, which
             applies `DisabledElement` (`pointer-events: none`) and takes the
             row's tooltip with it — so a value refused WITH a reason arrived
             as a row that would not respond and would not explain.

             What refuses it here is `handleCreatableChange`, because reqore
             owns this list's selection and there is no per-row handler to
             withhold. Against the 0.74.x we pin, `readOnly` marks the row and
             does not yet refuse it; once the pin moves to a reqore whose list
             declines a read-only row, the row refuses itself and the guard
             below becomes a second lock on the same door. */
          const unavailable = getSelectItemUnavailability(item);
          const description = getItemDescription(item.value) as string;

          return {
            value: valueToShow(item.value) as string,
            label: item.display_name || (valueToShow(item.value) as string),
            description:
              unavailable ?
                [unavailable.title, unavailable.content, description].filter(Boolean).join(' — ')
              : description,
            /* Read in full on hover, which `disabled` would have made
               unreachable. */
            tooltip: unavailable ? unavailable.content : undefined,
            icon: unavailable ? ('LockLine' as const) : undefined,
            className: unavailable ? UNAVAILABLE_ITEM_CLASS : undefined,
            labelEffect: unavailable ? { opacity: unavailableOpacity(item.intent) } : undefined,
            readOnly: !!unavailable,
            intent: item.intent,
            wrap: true,
          };
        }),
      [filteredItems, getItemDescription, unavailableOpacity]
    );

    const handleCreatableChange = useCallback(
      (next?: string) => {
        if (next === undefined) {
          onChange?.(undefined);
          return;
        }
        // The control deals in strings, so an OFFERED value goes back out as
        // the value the caller gave us — its own shape intact. Only a value
        // the author created is a string of their own making.
        const offered = filteredItems.find((item) => valueToShow(item.value) === next);

        /* Where the refusal actually lands for this branch — see
           `creatableItems`. A value the form will not accept is not accepted
           however it was reached: by clicking its row, by pressing Enter on
           it, or by typing its text into a creatable field, which is the same
           value by another route. Clearing is never the answer: `next ===
           undefined` above is the author clearing it themselves. */
        if (offered && getSelectItemUnavailability(offered)) {
          return;
        }

        onChange?.(offered ? offered.value : next);
      },
      [filteredItems, onChange]
    );

    // Selecting during render causes a parent-controlled field to synchronously
    // update while this component is still rendering. React rejects that update
    // and can enter an infinite render loop. Commit the derived default after
    // rendering instead; the button below already renders the sole item's label
    // while the controlled value catches up.
    useEffect(() => {
      const valueIsUnset = value === undefined || value === null || value === '';

      if (
        autoSelectedItem &&
        !disabled &&
        valueIsUnset &&
        !isEqual(autoSelectedItem.value, value)
      ) {
        handleSelectClick(autoSelectedItem);
      }
    }, [autoSelectedItem, disabled, handleSelectClick, value]);

    if (canCreateItems) {
      return (
        <ReqoreSelect
          items={creatableItems}
          value={
            value === undefined || value === null ? undefined : (valueToShow(value) as string)
          }
          onValueChange={handleCreatableChange}
          canCreateItems
          {...typedValueOfferProps(fieldWords, typedValueLabel)}
          enterKeySelects
          disabled={disabled}
          size={componentSize}
          selectedItemSize={componentSize}
          // a value typed here is the person's own, often longer than the field: its chip wraps, never "…"
          selectedItemWrap
          flat={flat}
          minimal={(rest as { minimal?: boolean }).minimal}
          // Only override reqore's own placeholder when the caller gave one:
          // `selectorProps` is spread over the default, so passing `undefined`
          // here would erase it and leave the search box unlabelled.
          selectorProps={{
            useTargetWidth: false,
            ...(placeholder ? { placeholder } : {}),
          }}
        />
      );
    }

    if (autoSelectedItem) {
      const itemHasError = hasError(items, autoSelectedItem.value);
      const itemHasWarning = hasWarning(items, autoSelectedItem.value);

      return (
        <ReqoreButton
          // Pass-through parity with the IDE's Select: unknown caller props
          // (className, id, tooltip, …) reach ReQore; the computed props
          // below stay authoritative.
          {...(rest as any)}
          fluid={fluid}
          flat={flat ?? false}
          size={componentSize}
          label={valueLabel ?? getLabel(items, value ?? autoSelectedItem.value)}
          description={getItemShortDescription(value as string) as string}
          readOnly
          fixed
          minimal
          {...getIcon(filteredItems, autoSelectedItem.value)}
          intent={
            itemHasError ? 'danger'
            : itemHasWarning ?
              'warning'
            : (intent ?? chosenIntent)
          }
          disabled={false}
        />
      );
    }

    if (!filteredItems || filteredItems.length === 0) {
      return (
        <ReqoreTag
          {...(rest as any)}
          intent='muted'
          label={fieldWords.noDataAvailable}
          icon='ForbidLine'
          fixed
          size={componentSize}
        />
      );
    }

    return (
      <>
        {collectionOpen && (
          // SEAM (reqraft): the IDE mounts this collection modal at the app
          // root via its global `modalStore`, so clicks inside it never reach
          // the opener's React tree. Here the modal is rendered inline, and
          // React portal events bubble through it — a collapsible ancestor
          // (e.g. the ExpressionBuilder card whose title hosts this Select)
          // would treat an item click as a title-bar click and collapse.
          // `display: contents` keeps the barrier box-less.
          <div style={{ display: 'contents' }} onClick={(e) => e.stopPropagation()}>
            <SelectFieldCollection
              items={filteredItems}
              filters={filters}
              groups={groups}
              value={value ?? markedValue}
              onItemSelect={handleSelectClick}
              onClose={() => setCollectionOpen(false)}
            />
          </div>
        )}
        {asMenu ?
          <ReqoreMenu>
            {filteredItems.map((item) => {
              /* This branch owns its handler, so it gets the full shape: no
                 `disabled` (that is `DisabledElement`, which would take the
                 row's tooltip with it), no handler, the reason printed under
                 the name and readable on hover, and `readOnly` for the cursor.
                 Dropping the handler is what makes the row inert. */
              const unavailable = getSelectItemUnavailability(item);
              const description = getSelectItemShortDescription(item);

              return (
                <ReqoreMenuItem
                  key={valueToShow(item.value)}
                  label={item.display_name || valueToShow(item.value)}
                  description={
                    unavailable ?
                      [unavailable.title, unavailable.content, description]
                        .filter(Boolean)
                        .join(' — ')
                    : description
                  }
                  tooltip={unavailable ? unavailable.content : undefined}
                  icon={unavailable ? 'LockLine' : undefined}
                  className={unavailable ? UNAVAILABLE_ITEM_CLASS : undefined}
                  labelEffect={
                    unavailable ? { opacity: unavailableOpacity(item.intent) } : undefined
                  }
                  readOnly={!!unavailable}
                  intent={item.intent}
                  onClick={unavailable ? undefined : () => handleSelectClick(item)}
                />
              );
            })}
          </ReqoreMenu>
        : hasItemsWithDesc(items) && !forceDropdown ?
          <ReqoreButton
            {...(rest as any)}
            minimal
            flat={flat}
            size={componentSize}
            intent={
              hasError(items, value) ? 'danger'
              : hasWarning(items, value) ?
                'warning'
              : value ?
                (intent ?? chosenIntent)
              : intent
            }
            fluid={fluid}
            compact
            key={valueToShow(value) as string}
            {...triggerSigns}
            rightIcon={showRightIcon ? 'ExpandUpDownLine' : undefined}
            /* What this control IS: a trigger that opens the picker dialog, not
               a place the value can be typed. Assistive technology has always
               needed this, and a compact row's opening reads it too — a row the
               author opened lands them in the list rather than on a closed
               trigger reprinting the value the read row already showed
               (`isClosedPickerTrigger`). */
            aria-haspopup='dialog'
            aria-expanded={collectionOpen}
            onClick={(e) => {
              e.stopPropagation();
              setCollectionOpen(true);
            }}
            description={getItemShortDescription(value as string) as string}
            tooltip={rest.tooltip as IReqoreButtonProps['tooltip']}
            disabled={disabled}
          >
            {value ?
              (valueLabel ?? getLabel(items, value as string))
            : showPlaceholder ?
              placeholder || fieldWords.pleaseSelect
            : undefined}
          </ReqoreButton>
        : <ReqoreDropdown
            {...(rest as any)}
            /* Same declaration as the dialog trigger above, for the anchored
               list this branch draws instead. `onToggleChange` keeps
               `aria-expanded` honest — reqore owns the popover's open state. */
            aria-haspopup='listbox'
            aria-expanded={dropdownOpen}
            onToggleChange={handleDropdownToggle}
            // Reqore opens the anchored list when this turns true, on mount or
            // later — so the same instruction serves both pickers.
            isDefaultOpen={rowAsksForTheChoices}
            items={reqoreItems}
            // Calm: the list takes the app's theme. The classic look keeps its navy one.
            listCustomTheme={calm ? undefined : CLASSIC_LIST_THEME}
            filterable={filterable}
            fluid={fluid}
            compact
            {...triggerSigns}
            /* Reqore draws the arrow in the place of the icon, so a list with an icon of its own had none, and
               looked like a message or a text field. There the arrow stands at the end. */
            rightIcon={
              (rest.rightIcon as IReqoreIconName | undefined) ??
              (triggerSigns.icon || triggerSigns.leftIconProps?.image ? LIST_ARROW_ICON : undefined)
            }
            key={valueToShow(value) as string}
            disabled={disabled}
            readOnly={reqoreItems.length === 0}
            paging={{
              itemsPerPage: 20,
              infinite: true,
              includeBottomControls: false,
            }}
            description={getItemShortDescription(value as string) as string}
            minimal
            flat={flat}
            size={componentSize}
            intent={
              hasError(items, value) ? 'danger'
              : value ?
                (intent ?? chosenIntent)
              : intent
            }
          >
            {value ?
              (valueLabel ?? getLabel(items, value as string))
            : showPlaceholder ?
              placeholder || fieldWords.pleaseSelect
            : undefined}
          </ReqoreDropdown>
        }
      </>
    );
  }
);
