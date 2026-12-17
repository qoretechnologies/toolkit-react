import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render } from '@testing-library/react';
import { ReactElement } from 'react';
import { describe, expect, it } from 'vitest';
import { FieldMessage } from '../src/components/form/engine/FieldMessageLine';
import {
  FormAppearanceProvider,
  TFormEngineAppearance,
} from '../src/components/form/engine/formAppearance';

/**
 * A message about a field is drawn in one place, `FieldMessage`: in the calm look a line under the field (an icon and
 * a status word, then the sentence), never a band; in the classic look the flat message it always was.
 */
const say = (appearance: TFormEngineAppearance, message: ReactElement) =>
  render(
    <ReqoreUIProvider>
      <FormAppearanceProvider value={appearance}>{message}</FormAppearanceProvider>
    </ReqoreUIProvider>
  ).container;

describe('a field message', () => {
  it('is a line in the calm look: its icon, its status word, then its sentence, and no band', () => {
    const shown = say(
      'calm',
      <FieldMessage
        intent='warning'
        title='Incomplete'
        content='The factory provider still needs its settings.'
        data-severity='warning'
      />
    );

    const line = shown.querySelector<HTMLElement>('.options-field-message-line')!;
    expect(line).toBeTruthy();
    expect(shown.querySelector('.reqore-message')).toBeNull();
    expect(line.dataset.intent).toBe('warning');
    // what the caller marks it with stays on it, in either look
    expect(line.dataset.severity).toBe('warning');
    expect(line.querySelector('.options-field-message-icon')).toBeTruthy();
    expect(line.querySelector('.options-field-message-title')?.textContent).toBe('Incomplete');
    expect(line.querySelector('.options-field-message-text')?.textContent).toBe(
      'The factory provider still needs its settings.'
    );
  });

  it('has no icon when it only says what is still to fill in', () => {
    const line = say('calm', <FieldMessage content='Required · add a value' plain />).querySelector(
      '.options-field-message-line'
    )!;
    expect(line.querySelector('.options-field-message-icon')).toBeNull();
    expect(line.getAttribute('data-intent')).toBe('note');
  });

  it('keeps the flat message of the classic look', () => {
    const shown = say(
      'classic',
      <FieldMessage
        intent='danger'
        title='Broken'
        content='This value fails validation upstream.'
        data-severity='danger'
      />
    );

    const message = shown.querySelector<HTMLElement>('.reqore-message')!;
    expect(message).toBeTruthy();
    expect(shown.querySelector('.options-field-message-line')).toBeNull();
    expect(message.dataset.severity).toBe('danger');
    expect(message.textContent).toContain('Broken');
    expect(message.textContent).toContain('This value fails validation upstream.');
  });
});
