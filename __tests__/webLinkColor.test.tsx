// Copyright 2026 Qore Technologies, s.r.o.
// A web-address value in a compact read-first row must be drawn in the same
// readable text color as every other set value, never in `theme.intents.info`
// (which hosts may configure as a dark neutral fill such as `#3d3d3d`).
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { render, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { FetchContext } from '../src/contexts/FetchContext';
import { emptyFetchContext } from './support/fetchContext';

describe('compact row web-address link color', () => {
  it('draws a web-address value in the same readable color as other values even when intents.info is a dark neutral fill', async () => {
    const { container } = render(
      <ReqoreUIProvider
        theme={{
          main: '#121212',
          intents: {
            info: '#3d3d3d',
          },
        }}
      >
        <FetchContext.Provider value={emptyFetchContext()}>
          <FormEngine
            compact
            name='connection-options'
            options={{
              name: {
                type: 'string',
                display_name: 'Internal name',
                preselected: true,
              },
              url: {
                type: 'string',
                display_name: 'Service URL',
                preselected: true,
              },
              ssl_cert_path: {
                type: 'file-as-string',
                display_name: 'SSL Certificate Location',
                preselected: true,
              },
            }}
            value={{
              name: { type: 'string', value: 'storage-conn' },
              url: { type: 'string', value: 'https://storage.googleapis.com' },
              ssl_cert_path: { type: 'file-as-string', value: 'https://certs.example.com/ca.pem' },
            }}
            onChange={() => undefined}
          />
        </FetchContext.Provider>
      </ReqoreUIProvider>
    );

    const urlLink = (await waitFor(() => {
      const el = container.querySelector<HTMLAnchorElement>(
        '[data-field="url"] a.options-readfirst-link'
      );
      expect(el).toBeTruthy();
      return el!;
    })) as HTMLAnchorElement;

    const certLink = container.querySelector<HTMLAnchorElement>(
      '[data-field="ssl_cert_path"] a.options-readfirst-link'
    )!;
    const plainValue = container.querySelector<HTMLElement>(
      '[data-field="name"] .options-readfirst-valuetext'
    )!;

    expect(certLink).toBeTruthy();
    expect(plainValue).toBeTruthy();

    const plainColor = getComputedStyle(plainValue).color;
    const urlColor = getComputedStyle(urlLink).color;
    const certColor = getComputedStyle(certLink).color;

    expect(urlColor).not.toBe('rgb(61, 61, 61)');
    expect(certColor).not.toBe('rgb(61, 61, 61)');
    expect(urlColor).toBe(plainColor);
    expect(certColor).toBe(plainColor);
  });
});
