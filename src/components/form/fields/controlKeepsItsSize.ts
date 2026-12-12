import { createContext, useContext, useLayoutEffect } from 'react';

/**
 * A field's control that keeps its own size in its value row: a group of radios is as wide as its choices, and the
 * row's insert button comes right after it, not at the row's far end. Every other control (an input, a select box, a
 * date) takes the row's width, as every field in a form does.
 *
 * Only the control drawn knows which it is (the same choices are radios in one host and a select box in another), so
 * it says so: the row gives this setter, and a control that keeps its size calls `useKeepsItsSize`.
 */
export const ControlKeepsItsSizeContext = createContext<((keeps: boolean) => void) | null>(null);

/** Says to the value row around it that this control keeps its own size, for as long as it is drawn. */
export const useKeepsItsSize = () => {
  const report = useContext(ControlKeepsItsSizeContext);
  useLayoutEffect(() => {
    report?.(true);
    return () => report?.(false);
  }, [report]);
};
