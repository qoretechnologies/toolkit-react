// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AttachmentChips } from '../src/components/supportTicket/AttachmentChips';

/**
 * A staged image is a small thumbnail card with its name, so it reads as the picture it is; every other file
 * stays a chip with a paperclip.
 */

// jsdom has no ResizeObserver or object URLs; the chips use both.
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
);
URL.createObjectURL = vi.fn(() => 'blob:thumbnail');
URL.revokeObjectURL = vi.fn();

const IMAGE = new File(['png'], 'mapper-error.png', { type: 'image/png' });
const PDF = new File(['%PDF-1.4'], 'runbook.pdf', { type: 'application/pdf' });

describe('a staged file', () => {
  it('that is an image is a card with its picture and its name', () => {
    const { container } = render(
      <ReqoreUIProvider>
        <AttachmentChips files={[PDF, IMAGE]} onRemove={vi.fn()} />
      </ReqoreUIProvider>
    );

    const card = container.querySelector('.attachment-image-card');
    expect(card, 'the image is a card').toBeTruthy();
    expect(card!.querySelector('img[alt="mapper-error.png"]')?.getAttribute('src')).toBe('blob:thumbnail');
    expect(card!.textContent).toContain('mapper-error.png');
  });

  it('that is not an image stays a chip, outside any card', () => {
    render(
      <ReqoreUIProvider>
        <AttachmentChips files={[PDF, IMAGE]} onRemove={vi.fn()} />
      </ReqoreUIProvider>
    );

    const pdf = screen.getByText('runbook.pdf');
    expect(pdf.closest('.attachment-image-card')).toBeNull();
    expect(pdf.closest('.reqore-tag')).toBeTruthy();
  });

  it('is removed by its chip\'s own ✕, by its place among the files the host gave', () => {
    const onRemove = vi.fn();
    const { container } = render(
      <ReqoreUIProvider>
        <AttachmentChips files={[IMAGE, PDF]} onRemove={onRemove} />
      </ReqoreUIProvider>
    );

    const remove = container.querySelector<HTMLElement>('.attachment-file-chip .attachment-file-remove');
    expect(remove, 'the chip can be removed').toBeTruthy();
    fireEvent.click(remove!);
    expect(onRemove).toHaveBeenCalledWith(1);
  });

  it('takes its chip\'s actions from the keyboard too', () => {
    const onRemove = vi.fn();
    const { container } = render(
      <ReqoreUIProvider>
        <AttachmentChips files={[PDF]} onRemove={onRemove} />
      </ReqoreUIProvider>
    );

    const remove = container.querySelector<HTMLElement>('.attachment-file-chip .attachment-file-remove')!;
    expect(remove.getAttribute('role')).toBe('button');
    expect(remove.tabIndex).toBe(0);
    fireEvent.keyDown(remove, { key: 'Enter' });
    expect(onRemove).toHaveBeenCalledWith(0);
  });

  it('names the file each of its controls acts on, for a screen reader', () => {
    const { container } = render(
      <ReqoreUIProvider>
        <AttachmentChips files={[PDF, IMAGE]} onRemove={vi.fn()} onRename={vi.fn()} />
      </ReqoreUIProvider>
    );

    // a picture's rename and remove are in its card's ⋯, named for the file
    const menu = container.querySelector('.attachment-image-card .attachment-image-card-menu');
    expect(menu?.getAttribute('aria-label')).toBe(`More actions for “${IMAGE.name}”`);
    // a chip's are its own actions
    const labels = [...container.querySelectorAll('.attachment-file-chip .reqore-tag-action')].map((action) =>
      action.getAttribute('aria-label')
    );
    expect(labels).toEqual([`Rename “${PDF.name}”`, `Remove “${PDF.name}”`]);
    // and nothing else is a button beside them
    expect(container.querySelectorAll('.attachment-file-chip .reqore-button')).toHaveLength(0);
    expect(container.querySelectorAll('.attachment-image-card .reqore-button')).toHaveLength(1);
  });

  it('offers no controls where the files cannot be changed', () => {
    const { container } = render(
      <ReqoreUIProvider>
        <AttachmentChips files={[PDF, IMAGE]} onRemove={vi.fn()} onRename={vi.fn()} disabled />
      </ReqoreUIProvider>
    );

    expect(container.querySelector('.attachment-image-card-menu')).toBeNull();
    expect(container.querySelector('.reqore-tag-action')).toBeNull();
  });
});
