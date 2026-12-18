import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  MarkdownRendererContext,
  TMarkdownRenderer,
} from '../src/components/Description/markdownRendererContext';
import MarkdownFormField from '../src/components/form/fields/markdown/Markdown';

const VALUE = '## Heading\n\nSome **bold** prose.';

const field = (value: string, renderer?: TMarkdownRenderer) => {
  const markdown = <MarkdownFormField value={value} onChange={vi.fn()} aria-label='Markdown' />;

  return (
    <ReqoreUIProvider>
      {renderer ?
        <MarkdownRendererContext.Provider value={renderer}>
          {markdown}
        </MarkdownRendererContext.Provider>
      : markdown}
    </ReqoreUIProvider>
  );
};

// The switch itself (Write, Preview, an empty field's Preview off, no switch with `hidePreview`) is the story's
// play (`Components/Form/Markdown`); these are what it does not show.
describe('MarkdownFormField', () => {
  it('draws the preview with the renderer in scope, densely', () => {
    const renderer = vi.fn(({ value, compact }) => (
      <div data-testid='host-preview' data-compact={String(compact)}>
        {value}
      </div>
    ));
    const { getByRole, getByTestId } = render(field(VALUE, renderer as TMarkdownRenderer));

    fireEvent.click(getByRole('radio', { name: 'Preview' }));

    // the preview sits in a form's value column, so the host is told to render densely rather than at document scale
    expect(getByTestId('host-preview').getAttribute('data-compact')).toBe('true');
    expect(getByTestId('host-preview').textContent).toContain('## Heading');
  });

  it('shows its editor again when its text is emptied while previewed', () => {
    const { container, getByRole, rerender } = render(field(VALUE));

    fireEvent.click(getByRole('radio', { name: 'Preview' }));
    expect(container.querySelector('h2')?.textContent).toBe('Heading');
    expect(container.querySelector('textarea')).toBeNull();

    // emptied from outside (a revert, a reset): nothing to read, so the field is its editor
    rerender(field(''));
    expect(container.querySelector('textarea')).toBeTruthy();
    expect(getByRole('radio', { name: 'Preview' })).toHaveProperty('disabled', true);
  });
});
