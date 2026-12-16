// Copyright 2026 Qore Technologies, s.r.o.
import { IReqoreInputProps } from '@qoretechnologies/reqore/dist/components/Input';
import { IFieldLabels } from '../labels';

/**
 * What makes a text box a secret's box (a field the schema marks `sensitive`: a password, an API key or secret):
 * the value is masked while it is typed, a button shows it and hides it again, and the browser does not offer to
 * fill in a saved password of its own.
 *
 * Every editor a one-line secret can be typed into takes these, so a secret is masked on every path a form draws
 * it by (`StringFormField`, `LongStringFormField`, `RichTextFormField`). Spread after the caller's own props: a
 * `type` passed through must not unmask it.
 */
export const secretInputProps = (
  words: Pick<IFieldLabels, 'showSecret' | 'hideSecret'>
): Pick<IReqoreInputProps, 'type' | 'autoComplete' | 'passwordToggle'> => ({
  type: 'password',
  autoComplete: 'new-password',
  passwordToggle: { showLabel: words.showSecret, hideLabel: words.hideSecret },
});
