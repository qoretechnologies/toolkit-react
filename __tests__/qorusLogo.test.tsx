// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ReqraftQorusLogo, setReqraftLabels } from '../src/index';

/**
 * The Qorus logo is one component every product draws: the Qorus.Cloud lockup, the Qorus wordmark or either
 * symbol, its images inside it, named for the product, and translated through the Reqraft labels.
 */

const renderLogo = (ui: React.ReactElement) => render(<ReqoreUIProvider>{ui}</ReqoreUIProvider>);

afterEach(() => setReqraftLabels({}));

describe('the Qorus logo', () => {
  it('draws the Qorus.Cloud lockup by default: the symbol, "Qorus" and ".Cloud", as one image', () => {
    const { container } = renderLogo(<ReqraftQorusLogo />);
    const logo = screen.getByRole('img', { name: 'Qorus.Cloud' });
    expect(logo.getAttribute('data-qorus-logo')).toBe('cloud');
    expect(logo.textContent).toBe('Qorus.Cloud');
    // the symbol is decoration inside the named image
    expect(container.querySelector('img').getAttribute('alt')).toBe('');
  });

  it('draws the wordmark as one image named Qorus', () => {
    renderLogo(<ReqraftQorusLogo variant='wordmark' />);
    expect(screen.getByRole('img', { name: 'Qorus' }).tagName).toBe('IMG');
  });

  it.each([
    ['cloud', 'Qorus.Cloud'],
    ['wordmark', 'Qorus'],
  ] as const)('draws the %s symbol alone when compact, still named %s', (variant, name) => {
    renderLogo(<ReqraftQorusLogo variant={variant} compact />);
    const logo = screen.getByRole('img', { name });
    expect(logo.getAttribute('data-qorus-logo')).toBe('symbol');
    expect(logo.textContent).toBe('');
  });

  it('serves no file: every image is inside the component', () => {
    const { container } = renderLogo(
      <>
        <ReqraftQorusLogo />
        <ReqraftQorusLogo variant='wordmark' />
        <ReqraftQorusLogo variant='wordmark' compact />
      </>
    );
    const sources = Array.from(container.querySelectorAll('img')).map((image) =>
      image.getAttribute('src')
    );
    expect(sources).toHaveLength(3);
    sources.forEach((source) => expect(source).toMatch(/^data:image\/(png|svg\+xml);base64,/));
    // three different images: the Cloud Q, the wordmark and the solid Q
    expect(new Set(sources).size).toBe(3);
  });

  it('takes its names from the Reqraft labels, and from its own labels over them', () => {
    setReqraftLabels({ qorusLogo: { cloud: 'Qorus.Cloud (translated)' } });
    renderLogo(<ReqraftQorusLogo />);
    expect(screen.getByRole('img', { name: 'Qorus.Cloud (translated)' })).toBeTruthy();
    renderLogo(<ReqraftQorusLogo variant='wordmark' labels={{ qorus: 'Qorus (own)' }} />);
    expect(screen.getByRole('img', { name: 'Qorus (own)' })).toBeTruthy();
  });
});
