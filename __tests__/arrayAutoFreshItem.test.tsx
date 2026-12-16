/**
 * A list item someone has just added is not wrong while it is being filled in, as an empty field of a new form is
 * not: it says nothing until it is left empty. An item that came with the list is judged as before.
 * Story: `Components/Form/Template → Element Type In List Shows Correct Templates`.
 */
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ArrayAuto } from '../src/components/form/fields/array/ArrayAuto';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

const renderList = (value: unknown[]) =>
  render(
    <ReqoreUIProvider>
      <FetchContext.Provider value={emptyFetchContext()}>
        <ArrayAuto name='counts' display_name='Counts' type='number' value={value as never} onChange={() => {}} />
      </FetchContext.Provider>
    </ReqoreUIProvider>
  );

const items = () => [...document.querySelectorAll<HTMLElement>('.array-auto-item')];
const MUST_BE = /Value must be/;

test('an item just added says nothing until it is left empty', async () => {
  renderList([1]);
  fireEvent.click(screen.getByRole('button', { name: /Add new item/ }));

  await waitFor(() => expect(items()).toHaveLength(2));
  expect(items()[1].textContent).not.toMatch(MUST_BE);

  // focus leaves the item with nothing in it
  fireEvent.focusOut(items()[1], { relatedTarget: document.body });
  await waitFor(() => expect(items()[1].textContent).toMatch(MUST_BE));
});

test('an empty item that came with the list is judged as before', async () => {
  renderList([1, undefined]);

  await waitFor(() => expect(items()).toHaveLength(2));
  expect(items()[1].textContent).toMatch(MUST_BE);
});
