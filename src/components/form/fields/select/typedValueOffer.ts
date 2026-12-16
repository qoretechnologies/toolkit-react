// Copyright 2026 Qore Technologies, s.r.o.
import { IReqoreSelectCommonProps } from '@qoretechnologies/reqore/dist/components/Select';
import { IFieldLabels } from '../labels';

/** Where a field's own words for the offer (`typed_value_label`) put the typed text. */
export const TYPED_VALUE_TOKEN = '{value}';

/**
 * The words of the row offering the typed text: the field's own (`typed_value_label`, with `{value}` where the text
 * goes; without it the text follows the words, in quotes), else the page's (`fields.useTypedValue`).
 */
export const typedValueOfferLabel = (
  words: Pick<IFieldLabels, 'useTypedValue'>,
  value: string,
  fieldLabel?: string
): string => {
  if (!fieldLabel) {
    return words.useTypedValue(value);
  }

  return fieldLabel.includes(TYPED_VALUE_TOKEN) ?
      fieldLabel.split(TYPED_VALUE_TOKEN).join(value)
    : `${fieldLabel} “${value}”`;
};

/**
 * What a select that takes a value of its own (`canCreateItems`) offers for the text typed into its search: that text,
 * as the value, in plain words ("Use “…”", or the field's own), drawn like the other rows rather than as a coloured
 * "Create new", and with no "nothing found" row beside it. A value that is not in the list is what such a field is
 * for, so it is not a miss and not a record being created.
 *
 * Every creatable select a form draws takes these (`SelectFormField`, `MultiSelectFormField`).
 */
export const typedValueOfferProps = (
  words: Pick<IFieldLabels, 'useTypedValue'>,
  fieldLabel?: string
): Pick<IReqoreSelectCommonProps, 'createItemProps' | 'showNoMatchWhileCreating'> => ({
  createItemProps: (query: string) => ({
    label: typedValueOfferLabel(words, query, fieldLabel),
    icon: 'CornerDownLeftLine',
    // drawn like the rows around it: the default offer is green, which reads as a record being created
    effect: undefined,
  }),
  showNoMatchWhileCreating: false,
});
