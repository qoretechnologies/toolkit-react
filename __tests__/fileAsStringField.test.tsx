// Copyright 2026 Qore Technologies, s.r.o.
// A `file-as-string` option saves inline text file content as `'data://' + content + ' '`
// (always with a trailing space), refuses non-text or oversized files, keeps an existing
// path or address visible and editable, and masks sensitive private keys without ever
// showing them again in the form.
import { ReqoreUIProvider } from '@qoretechnologies/reqore';
import { fireEvent, render, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FormEngine } from '../src/components/form/engine/FormEngine';
import { formatOptionValue } from '../src/components/form/engine/readFirst';
import { AutoFormField } from '../src/components/form/fields/auto/AutoFormField';
import { ReqraftFileFormField } from '../src/components/form/fields/file/File';
import { ReqraftFileAsStringFormField } from '../src/components/form/fields/file/FileAsString';
import {
  decodeTextFileBytes,
  encodeFileAsString,
} from '../src/components/form/fields/file/fileAsStringCodec';
import { FetchContext } from '../src/contexts/FetchContext';
import { stripSensitiveOptions } from '../src/helpers/options';
import { validateField } from '../src/helpers/validations';
import { emptyFetchContext } from './support/fetchContext';

const wrap = (node: React.ReactNode) => (
  <ReqoreUIProvider>
    <FetchContext.Provider value={emptyFetchContext()}>{node}</FetchContext.Provider>
  </ReqoreUIProvider>
);

const dropFile = (container: HTMLElement, file: File) => {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement;
  expect(input, 'file input').toBeTruthy();
  fireEvent.change(input, { target: { files: [file] } });
};

describe('file-as-string field', () => {
  it('saves a chosen text schema file as "data://" + content + trailing space and validates as string', async () => {
    const onChange = vi.fn();
    const yamlSchema = 'openapi: 3.0.3\ninfo:\n  title: Orders\n  version: "1.0"\n';
    const file = new File([yamlSchema], 'openapi.yaml', { type: 'text/yaml' });

    const { container } = render(
      wrap(
        <AutoFormField
          name='openapi3'
          defaultType='file-as-string'
          value={undefined}
          onChange={onChange}
        />
      )
    );

    dropFile(container, file);

    await waitFor(() => expect(onChange).toHaveBeenCalled());
    const [fieldName, emittedValue, emittedType] = onChange.mock.calls.at(-1)!;
    expect(fieldName).toBe('openapi3');
    expect(emittedType).toBe('file-as-string');
    expect(emittedValue).toBe(`data://${yamlSchema} `);
    expect(emittedValue.endsWith(' ')).toBe(true);
    expect(validateField('file-as-string', emittedValue)).toBe(true);
  });

  it('refuses a non-text binary file (control case) with an error message and does not emit', async () => {
    const onChange = vi.fn();
    const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0xff]);
    const file = new File([pngBytes], 'diagram.png', { type: 'image/png' });

    const { container } = render(
      wrap(
        <AutoFormField
          name='swagger'
          defaultType='file-as-string'
          value={undefined}
          onChange={onChange}
        />
      )
    );

    dropFile(container, file);

    await waitFor(() =>
      expect(container.textContent).toMatch(/diagram\.png.*not a text file/i)
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('refuses a text file larger than 5 MB with a message naming the limit and does not emit', async () => {
    const onChange = vi.fn();
    const oversized = 'a'.repeat(5 * 1024 * 1024 + 1);
    const file = new File([oversized], 'huge-spec.json', { type: 'application/json' });

    const { container } = render(
      wrap(
        <AutoFormField
          name='openapi3'
          defaultType='file-as-string'
          value={undefined}
          onChange={onChange}
        />
      )
    );

    dropFile(container, file);

    await waitFor(() =>
      expect(container.textContent).toMatch(/huge-spec\.json.*too large.*5\s*(MB|MiB)/i)
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('keeps an existing path or URL visible and editable, and allows editing it as text', async () => {
    const onChange = vi.fn();
    const existingUrl = 'https://api.example.com/service.wsdl';

    const { container } = render(
      wrap(
        <AutoFormField
          name='wsdl_url'
          defaultType='file-as-string'
          value={existingUrl}
          onChange={onChange}
        />
      )
    );

    const textInput = (await waitFor(() => {
      const el = container.querySelector('input[type="text"], input:not([type])');
      expect(el).toBeTruthy();
      return el;
    })) as HTMLInputElement;

    expect(textInput.value).toBe(existingUrl);

    fireEvent.change(textInput, { target: { value: '/etc/ssl/certs/ca.pem' } });
    await waitFor(() =>
      expect(onChange).toHaveBeenLastCalledWith(
        'wsdl_url',
        '/etc/ssl/certs/ca.pem',
        'file-as-string',
        false
      )
    );
  });

  it('masks a sensitive private key like a password and never renders key content in the DOM', async () => {
    const onChange = vi.fn();
    const privateKey =
      '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSjAgEAAoIBAQCsecretKeyBody\n-----END PRIVATE KEY-----\n';
    const storedKeyValue = `data://${privateKey} `;

    const { container } = render(
      wrap(
        <AutoFormField
          name='ssl_key_path'
          defaultType='file-as-string'
          sensitive
          value={storedKeyValue}
          onChange={onChange}
        />
      )
    );

    const passwordInput = (await waitFor(() => {
      const el = container.querySelector('input[type="password"]');
      expect(el).toBeTruthy();
      return el;
    })) as HTMLInputElement;

    // Key material must never appear anywhere in the rendered DOM or input value.
    expect(passwordInput.value).not.toContain('BEGIN PRIVATE KEY');
    expect(passwordInput.value).not.toContain('secretKeyBody');
    expect(container.innerHTML).not.toContain('BEGIN PRIVATE KEY');
    expect(container.innerHTML).not.toContain('secretKeyBody');
    // No show/reveal toggle for a stored sensitive file key.
    expect(container.querySelector('[aria-label="Show the value"]')).toBeNull();
  });

  it('uploads a sensitive service account JSON key as data://... and keeps it masked in FormEngine', async () => {
    const onChange = vi.fn();
    const saJson = '{"type":"service_account","private_key":"TOP_SECRET_SA_KEY"}';
    const file = new File([saJson], 'gcp-sa.json', { type: 'application/json' });

    const { container } = render(
      wrap(
        <FormEngine
          compact
          initialExpandedOptions={['gcp_sa_json_path']}
          name='gcs-conn'
          options={{
            gcp_sa_json_path: {
              type: 'file-as-string',
              ui_type: 'file-as-string',
              display_name: 'Service Account Key',
              sensitive: true,
              preselected: true,
            },
          }}
          value={{}}
          onChange={onChange}
        />
      )
    );

    await waitFor(() =>
      expect(container.querySelector('[data-field="gcp_sa_json_path"] input[type="file"]')).toBeTruthy()
    );

    dropFile(container.querySelector('[data-field="gcp_sa_json_path"]') as HTMLElement, file);

    await waitFor(() =>
      expect(onChange.mock.calls.at(-1)?.[1]?.gcp_sa_json_path).toMatchObject({
        type: 'file-as-string',
        value: `data://${saJson} `,
      })
    );
    expect(container.innerHTML).not.toContain('TOP_SECRET_SA_KEY');

    // Collapsed read-first summary must also mask the sensitive value and summarize non-sensitive inline files.
    expect(
      formatOptionValue(
        { type: 'file-as-string', value: `data://${saJson} ` },
        { type: 'file-as-string', sensitive: true } as any
      )
    ).toBe('••••••');
    expect(
      formatOptionValue(
        { type: 'file-as-string', value: 'data://openapi: 3.0.3 ' },
        { type: 'file-as-string' } as any
      )
    ).not.toContain('data://');
  });

  it('refuses an empty text file with an explicit message and does not emit', async () => {
    const onChange = vi.fn();
    const emptyFile = new File([''], 'empty.yaml', { type: 'text/yaml' });

    const { container } = render(
      wrap(
        <AutoFormField
          name='openapi3'
          defaultType='file-as-string'
          value={undefined}
          onChange={onChange}
        />
      )
    );

    dropFile(container, emptyFile);

    await waitFor(() =>
      expect(container.textContent).toMatch(/empty\.yaml.*empty/i)
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it('lets a user type a full path into an empty sensitive field without locking mid-typing, then masks on blur', async () => {
    const onChange = vi.fn();
    let currentValue: string | undefined;

    const { container, rerender } = render(
      wrap(
        <AutoFormField
          name='ssl_key_path'
          defaultType='file-as-string'
          sensitive
          value={currentValue}
          onChange={(_name, val) => {
            currentValue = val;
            onChange(val);
            rerender(
              wrap(
                <AutoFormField
                  name='ssl_key_path'
                  defaultType='file-as-string'
                  sensitive
                  value={currentValue}
                  onChange={(_n, v) => {
                    currentValue = v;
                    onChange(v);
                  }}
                />
              )
            );
          }}
        />
      )
    );

    const passwordInput = container.querySelector('input[type="password"]') as HTMLInputElement;
    expect(passwordInput).toBeTruthy();
    expect(passwordInput.readOnly).toBe(false);

    fireEvent.change(passwordInput, { target: { value: '/etc/ssl/private/key.pem' } });
    expect(onChange).toHaveBeenLastCalledWith('/etc/ssl/private/key.pem');
    expect(passwordInput.readOnly).toBe(false);

    fireEvent.blur(passwordInput);
    await waitFor(() => {
      const locked = container.querySelector('input[type="password"]') as HTMLInputElement;
      expect(locked.readOnly).toBe(true);
      expect(locked.value).not.toContain('key.pem');
    });
  });

  it('decodes UTF-8 text including non-ASCII characters and refuses NUL or invalid UTF-8 bytes', () => {
    const utf8 = new TextEncoder().encode('title: Objednávky — café\n');
    expect(decodeTextFileBytes(utf8)).toEqual({ ok: true, text: 'title: Objednávky — café\n' });
    expect(encodeFileAsString('hello')).toBe('data://hello ');
    expect(encodeFileAsString('hello ')).toBe('data://hello  ');

    // NUL byte
    expect(decodeTextFileBytes(new Uint8Array([0x61, 0x00, 0x62]))).toEqual({
      ok: false,
      reason: 'not-text',
    });
    // Invalid UTF-8 sequence
    expect(decodeTextFileBytes(new Uint8Array([0xff, 0xfe, 0xfd]))).toEqual({
      ok: false,
      reason: 'not-text',
    });
  });

  it('strips sensitive file-as-string keys when packing drafts while keeping non-sensitive schemas', () => {
    const schema = {
      ssl_key_path: { type: 'file-as-string', sensitive: true },
      gcp_sa_json_path: { type: 'file-as-string', sensitive: true },
      openapi3: { type: 'file-as-string' },
      url: { type: 'string' },
    } as any;

    const options = {
      ssl_key_path: { type: 'file-as-string', value: 'data://-----BEGIN PRIVATE KEY----- ' },
      gcp_sa_json_path: { type: 'file-as-string', value: 'data://{"private_key":"secret"} ' },
      openapi3: { type: 'file-as-string', value: 'data://openapi: 3.0.3 ' },
      url: { type: 'string', value: 'https://api.example.com' },
    };

    const draft = stripSensitiveOptions(options, schema);
    expect(draft).toEqual({
      openapi3: options.openapi3,
      url: options.url,
    });
    expect(draft).not.toHaveProperty('ssl_key_path');
    expect(draft).not.toHaveProperty('gcp_sa_json_path');
  });

  it('uses touch-friendly wording on coarse pointers for both upload fields and prompts for an address', async () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query === '(pointer: coarse)',
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
      onchange: null,
    }));

    try {
      const { container: textContainer, unmount: unmountText } = render(
        wrap(<ReqraftFileAsStringFormField onChange={vi.fn()} />)
      );
      await waitFor(() => expect(textContainer.textContent).toContain('Choose a text file'));
      expect(textContainer.textContent).not.toContain('Click or drop');
      expect(textContainer.querySelector('input[placeholder="Or enter an address"]')).toBeTruthy();
      unmountText();

      const { container: fileContainer, unmount: unmountFile } = render(
        wrap(<ReqraftFileFormField onChange={vi.fn()} />)
      );
      await waitFor(() => expect(fileContainer.textContent).toContain('Choose files'));
      expect(fileContainer.textContent).not.toContain('Click or drop');
      unmountFile();
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
