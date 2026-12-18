import { createContext, CSSProperties, useContext } from 'react';

/**
 * A short value (a number, a date) asks a calm form for a short control, as wide as the value needs, where text takes
 * the whole value column: two widths, so a column of fields reads as one rhythm and a number is not a long empty box.
 * The row says which (`ShortControlContext`); the number and the date field draw their own control at it, and nothing
 * else of the field (an expression offered beside the control, the expression editor) is held to it.
 */
/** A short number's input: an input is not as wide as its words, so it takes this. A date is (`DateFormField`). */
export const SHORT_CONTROL_MAX_WIDTH = 200;

/** True where the row draws its field's control short. */
export const ShortControlContext = createContext(false);

/** Whether the row draws this field's control short. */
export const useShortControl = (): boolean => useContext(ShortControlContext);

const SHORT_CONTROL_STYLE: CSSProperties = { maxWidth: SHORT_CONTROL_MAX_WIDTH };

/** The style a number's input takes when its row draws it short; `undefined` elsewhere. */
export const useShortControlStyle = (): CSSProperties | undefined =>
  useShortControl() ? SHORT_CONTROL_STYLE : undefined;
