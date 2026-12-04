import type { TQorusFormFieldSchema } from '@qoretechnologies/ts-toolkit';
import { createContext, useContext } from 'react';

/** A display label for a field's value (one item at a time for lists).
 * Return undefined to keep the built-in label, or an empty string to omit the label. */
export type TFormValueLabel = (
  name: string,
  value: unknown,
  field: TQorusFormFieldSchema | undefined
) => string | undefined;

export const FormValueLabelContext = createContext<TFormValueLabel | undefined>(undefined);
export const useFormValueLabel = () => useContext(FormValueLabelContext);
