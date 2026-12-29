import { ReqoreControlGroup, useReqoreProperty } from '@qoretechnologies/reqore';
import { TSizes } from '@qoretechnologies/reqore/dist/constants/sizes';
import { memo, useMemo, useState } from 'react';
import {
  getLargestExactTimeoutUnit,
  offeredTimeoutUnits,
  timeoutUnitSymbol,
  timeoutUnitToMs,
  TTimeoutUnit,
} from '../../../../helpers/common';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import NumberFormField from '../number/Number';
import { SelectFormField } from '../select/Select';


export interface ITimeoutFormFieldProps {
  /** Integer count of milliseconds — the shape the server stores. */
  value?: number;
  onChange?: (value?: number) => void;
  disabled?: boolean;
  readOnly?: boolean;
  size?: TSizes;
  /** Show unit symbols (ms/s/min/h) instead of full names. Defaults to the
   * viewport's phone-width flag. */
  abbreviateUnits?: boolean;
  /** The units the picker offers; every unit when not given. A host that
   * stores the number in a larger unit than milliseconds offers that unit and
   * the larger ones (`['seconds', 'minutes', 'hours']`), so no choice can make
   * the value a fraction of what it stores: switching a unit re-interprets the
   * shown amount, and 30 seconds switched to ms would be 30 ms. A value no
   * offered unit divides evenly is still shown in its own unit. */
  units?: TTimeoutUnit[];
  /** Unknown props (`aria-label`, …) forward to the primary (amount) input. */
  [key: string]: unknown;
}

/**
 * A timeout input — a numeric amount stacked with a unit selector
 * (ms/seconds/minutes/hours). The field value stays the integer millisecond
 * count the server stores; the unit only scales the display, and changing it
 * re-interprets the shown amount (45 seconds → 45 minutes).
 */
export const TimeoutFormField = memo(
  ({ value, onChange, disabled, readOnly, size, abbreviateUnits, units, ...rest }: ITimeoutFormFieldProps) => {
    const isMobile = useReqoreProperty('isMobile');
    const shortUnits = abbreviateUnits ?? isMobile;
    // the units in the host's words (`fields.timeoutUnits`); the value each stands for is its key
    const words = useReqraftLabels().fields;
    const offeredKey = offeredTimeoutUnits(units)
      .map(({ value }) => value)
      .join();
    const offered = useMemo(
      () => offeredKey.split(',') as TTimeoutUnit[],
      [offeredKey]
    );
    // The ms value alone can't say whether 45000 should read "45 seconds" or
    // "45000 ms", so the unit is pinned once the user touches the field.
    // Until then — and whenever the controlled value stops dividing evenly by
    // the pin (a parent-side reset) — the largest exact unit wins, so the
    // display never rounds.
    const [pinnedUnit, setPinnedUnit] = useState<TTimeoutUnit>();
    const unit =
      pinnedUnit && (value == null || value % timeoutUnitToMs(pinnedUnit) === 0)
        ? pinnedUnit
        : getLargestExactTimeoutUnit(value, offered);
    const amount = value != null ? value / timeoutUnitToMs(unit) : undefined;
    // the unit the value is shown in is listed too when it is not offered (500 ms where seconds and up are), so
    // the open picker marks it as the one in use
    const unitItems = useMemo(
      () =>
        offeredTimeoutUnits(offered.includes(unit) ? offered : [...offered, unit]).map(({ value }) => ({
          value,
          // the name the picker lists it by; as `label`, which the picker does not read, it listed the bare key ("ms")
          display_name: words.timeoutUnits[value] ?? value,
        })),
      [offered, unit, words]
    );

    return (
      <ReqoreControlGroup stack fluid size={size}>
        <NumberFormField
          icon='TimeLine'
          {...(rest as any)}
          fluid
          type='int'
          value={amount}
          onChange={(next) => {
            setPinnedUnit(unit);
            onChange?.(typeof next === 'number' ? next * timeoutUnitToMs(unit) : undefined);
          }}
          disabled={disabled}
          readOnly={readOnly}
        />
        <SelectFormField
          fixed
          hideItemCount
          // at most four units: a search box would only take room
          filterable={false}
          items={unitItems}
          // Where space is tight only the trigger abbreviates — the open
          // picker keeps the full unit names.
          valueLabel={shortUnits ? timeoutUnitSymbol(unit) : words.timeoutUnits[unit]}
          value={unit}
          onChange={(next) => {
            setPinnedUnit(next as TTimeoutUnit);
            if (amount != null) {
              onChange?.(amount * timeoutUnitToMs(next as TTimeoutUnit));
            }
          }}
          disabled={disabled || readOnly}
        />
      </ReqoreControlGroup>
    );
  }
);

export default TimeoutFormField;
