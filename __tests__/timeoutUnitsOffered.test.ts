/**
 * The units a timeout field offers (`TimeoutFormField`'s `units`): the value is always shown in an offered unit when
 * one divides it evenly, and no choice among the offered units can turn a value into zero or into a fraction of the
 * smallest offered unit, which a host that stores the number in that unit would have to round.
 */
import {
  getLargestExactTimeoutUnit,
  offeredTimeoutUnits,
  TIMEOUT_UNITS,
  timeoutUnitToMs,
  TTimeoutUnit,
} from '../src/helpers/common';

const ALL: TTimeoutUnit[] = TIMEOUT_UNITS.map(({ value }) => value);

describe('the units a timeout field offers', () => {
  it('offers every unit by default, and the named ones smallest first', () => {
    expect(offeredTimeoutUnits().map(({ value }) => value)).toEqual(ALL);
    expect(offeredTimeoutUnits(['hours', 'seconds']).map(({ value }) => value)).toEqual([
      'seconds',
      'hours',
    ]);
  });

  it('shows a value in the largest offered unit that holds it exactly', () => {
    const fromSeconds: TTimeoutUnit[] = ['seconds', 'minutes', 'hours'];
    expect(getLargestExactTimeoutUnit(30000, fromSeconds)).toBe('seconds');
    expect(getLargestExactTimeoutUnit(600000, fromSeconds)).toBe('minutes');
    expect(getLargestExactTimeoutUnit(undefined, fromSeconds)).toBe('seconds');
    expect(getLargestExactTimeoutUnit(0, fromSeconds)).toBe('seconds');
    // no offered unit holds it: shown as it is, never rounded
    expect(getLargestExactTimeoutUnit(500, fromSeconds)).toBe('ms');
    expect(getLargestExactTimeoutUnit(90000, ['minutes', 'hours'])).toBe('seconds');
    // nothing entered: seconds, or the smallest unit on offer where seconds are not
    expect(getLargestExactTimeoutUnit(undefined)).toBe('seconds');
    expect(getLargestExactTimeoutUnit(0)).toBe('seconds');
    expect(getLargestExactTimeoutUnit(undefined, ['minutes', 'hours'])).toBe('minutes');
    expect(getLargestExactTimeoutUnit(90500)).toBe('ms');
  });

  it('cannot turn a value into zero or a fraction of the smallest offered unit by any choice of unit', () => {
    const problems: string[] = [];
    ALL.forEach((smallest, index) => {
      const units = ALL.slice(index);
      const step = timeoutUnitToMs(smallest);
      for (const multiple of [1, 2, 30, 45, 59, 60, 90, 120, 3600, 7200]) {
        const value = multiple * step;
        const shown = getLargestExactTimeoutUnit(value, units);
        const amount = value / timeoutUnitToMs(shown);
        for (const choice of units) {
          // switching the unit re-interprets the shown amount
          const next = amount * timeoutUnitToMs(choice);
          if (!Number.isInteger(amount) || next === 0 || next % step !== 0) {
            problems.push(`${value} ms offered from ${smallest}: ${amount} ${shown} → ${choice} = ${next}`);
          }
        }
      }
    });
    expect(problems).toEqual([]);
  });
});
