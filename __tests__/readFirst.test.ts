import { vi } from 'vitest';
/**
 * Unit tests for src/components/form/engine/readFirst.ts — the pure helpers
 * behind the FormEngine `compact` (read-first) mode.
 *
 * Each test calls real production code and asserts on actual behaviour.
 * Breaking the implementation must cause at least one test to fail.
 */

import type { TQorusFormFieldSchema } from '@qoretechnologies/ts-toolkit';
import {
  colorToCss,
  formatBytes,
  formatColorValue,
  formatDataProviderValue,
  formatFileValue,
  formatOptionValue,
  hostValuePreview,
  getDataProviderPreview,
  getAllowedValueIcon,
  getAllowedValueImage,
  getFirstAttentionOptionName,
  getHashEntries,
  getOptionGroup,
  getOptionGroupLabel,
  getReadFirstBucket,
  getReadFirstCompletion,
  getReadFirstStatus,
  isFixedCompactAllowedValueOption,
  isCompactBooleanOption,
  isOptionValueEmpty,
  shouldAutoCollapseCompactOption,
  shouldAutoCollapseCompactAllowedValueOption,
  type IFirstAttentionFieldMeta,
} from '../src/components/form/engine/readFirst';

describe('getDataProviderPreview', () => {
  // A provider as the picker stores it: what it IS (type, name, path), what the
  // server said it can do when it was picked, and the picker's descriptions of
  // each step of its path, in the server's markdown.
  const stored = {
    type: 'datasource',
    name: 'omquser',
    path: '/bb_local',
    transaction_management: true,
    record_requires_search_options: false,
    supports_read: true,
    supports_update: true,
    supports_create: true,
    supports_delete: true,
    supports_messages: 'NONE',
    supports_request: false,
    supports_observable: false,
    up: true,
    can_manage_fields: false,
    is_api_call: false,
    optionsChanged: false,
    searchOptionsChanged: false,
    descriptions: ['Data provider for database `pgsql:omquser@omquser`'],
  };

  it("keeps the provider's identity and leaves the capability cache out", () => {
    const preview = getDataProviderPreview(stored)!;
    expect(preview.identity).toEqual({ type: 'datasource', name: 'omquser', path: '/bb_local' });
    // in the order the picker says them: kind, name, path
    expect(Object.keys(preview.identity)).toEqual(['type', 'name', 'path']);
    for (const cached of [
      'transaction_management',
      'record_requires_search_options',
      'supports_read',
      'supports_messages',
      'up',
      'descriptions',
    ]) {
      expect(preview.identity).not.toHaveProperty(cached);
    }
  });

  it('keeps how the provider was set up: its subtype, options and search options', () => {
    const options = { dbtype: { type: 'string', value: 'pgsql' } };
    const searchOptions = { limit: { type: 'int', value: 10 } };
    const preview = getDataProviderPreview({
      type: 'factory',
      name: 'db',
      path: '/table',
      subtype: 'request',
      options,
      search_options: searchOptions,
      supports_read: true,
    })!;
    expect(preview.identity).toEqual({
      type: 'factory',
      name: 'db',
      path: '/table',
      subtype: 'request',
      options,
      search_options: searchOptions,
    });
  });

  it('leaves out parts that are empty', () => {
    const preview = getDataProviderPreview({
      type: 'datasource',
      name: 'omquser',
      path: '',
      subtype: undefined,
      options: {},
      search_options: null,
    })!;
    expect(preview.identity).toEqual({ type: 'datasource', name: 'omquser' });
  });

  it("describes the provider by its own description: the last step's", () => {
    // descriptions[0] is the name's, each later entry the next path step's,
    // and the host's picker shows the last one as the provider's description
    expect(
      getDataProviderPreview({
        ...stored,
        descriptions: [
          'Data provider for database `pgsql:omquser@omquser`',
          'The `bb_local` table',
          '',
        ],
      })!.description
    ).toBe('The `bb_local` table');
    // the markdown is kept as written: drawing it is the renderer's job
    expect(getDataProviderPreview(stored)!.description).toBe(
      'Data provider for database `pgsql:omquser@omquser`'
    );
  });

  it("falls back to the provider's desc, and has no description when there is none", () => {
    expect(
      getDataProviderPreview({ type: 'type', name: 'qore', desc: 'Qore **types**' })!.description
    ).toBe('Qore **types**');
    expect(
      getDataProviderPreview({ type: 'type', name: 'qore', descriptions: ['  ', 7] })!.description
    ).toBeUndefined();
    expect(getDataProviderPreview({ type: 'type', name: 'qore' })!.description).toBeUndefined();
  });

  it('is undefined for a value that is not a provider object, or has nothing to show', () => {
    expect(getDataProviderPreview(undefined)).toBeUndefined();
    expect(getDataProviderPreview(null)).toBeUndefined();
    expect(getDataProviderPreview('datasource/omquser/bb_local')).toBeUndefined();
    expect(getDataProviderPreview([stored])).toBeUndefined();
    expect(getDataProviderPreview({ supports_read: true, up: true })).toBeUndefined();
  });

  it('shows a description even when the provider has no identity of its own', () => {
    expect(getDataProviderPreview({ supports_read: true, descriptions: ['A `table`'] })).toEqual({
      identity: {},
      description: 'A `table`',
    });
  });
});

describe('isOptionValueEmpty', () => {
  it('treats nullish, empty string and empty array as empty', () => {
    expect(isOptionValueEmpty(undefined)).toBe(true);
    expect(isOptionValueEmpty(null)).toBe(true);
    expect(isOptionValueEmpty('')).toBe(true);
    expect(isOptionValueEmpty([])).toBe(true);
  });

  it('treats real values (including 0 and false) as set', () => {
    expect(isOptionValueEmpty(0)).toBe(false);
    expect(isOptionValueEmpty(false)).toBe(false);
    expect(isOptionValueEmpty('x')).toBe(false);
    expect(isOptionValueEmpty(['a'])).toBe(false);
  });
});

describe('shouldAutoCollapseCompactAllowedValueOption', () => {
  const fixedChoiceSchema: TQorusFormFieldSchema = {
    type: 'string',
    ui_type: 'string',
    allowed_values: [{ value: { type: 'string', value: 'api' }, display_name: 'API' }],
  };

  it('identifies fixed allowed-value fields that do not need a Done confirmation', () => {
    expect(isFixedCompactAllowedValueOption(fixedChoiceSchema)).toBe(true);
    expect(
      isFixedCompactAllowedValueOption({
        ...fixedChoiceSchema,
        allowed_values_creatable: true,
      })
    ).toBe(false);
    expect(isFixedCompactAllowedValueOption({ ...fixedChoiceSchema, arg_schema: {} })).toBe(false);
  });

  it('auto-collapses fixed allowed-value selections', () => {
    expect(shouldAutoCollapseCompactAllowedValueOption(fixedChoiceSchema, 'api')).toBe(true);
  });

  it('does not auto-collapse empty values', () => {
    expect(shouldAutoCollapseCompactAllowedValueOption(fixedChoiceSchema, '')).toBe(false);
  });

  it('does not auto-collapse creatable allowed-value fields', () => {
    expect(
      shouldAutoCollapseCompactAllowedValueOption(
        { ...fixedChoiceSchema, allowed_values_creatable: true },
        'custom'
      )
    ).toBe(false);
  });

  it('does not auto-collapse multiselect fields', () => {
    expect(
      shouldAutoCollapseCompactAllowedValueOption({ ...fixedChoiceSchema, multiselect: true }, [
        'api',
      ])
    ).toBe(false);
  });
});

describe('shouldAutoCollapseCompactOption', () => {
  it('identifies both supported boolean schema names', () => {
    expect(isCompactBooleanOption({ type: 'bool' } as never)).toBe(true);
    expect(isCompactBooleanOption({ ui_type: 'boolean' } as never)).toBe(true);
    expect(isCompactBooleanOption({ type: 'string' } as never)).toBe(false);
  });

  it('reads a type the server sends as a list by its first entry', () => {
    // A data provider option can accept several types, and the server sends
    // them as a list (`DataProvider::getInfoAsData()`); calling `toLowerCase`
    // on that list threw and took the form to the error boundary.
    expect(isCompactBooleanOption({ type: ['bool', 'string'] } as never)).toBe(true);
    expect(isCompactBooleanOption({ type: ['string', 'bool'] } as never)).toBe(false);
  });

  it('auto-collapses explicit true and false choices but not an unset boolean', () => {
    const schema = { type: 'bool', ui_type: 'bool' } as never;

    expect(shouldAutoCollapseCompactOption(schema, true)).toBe(true);
    expect(shouldAutoCollapseCompactOption(schema, false)).toBe(true);
    expect(shouldAutoCollapseCompactOption(schema, undefined)).toBe(false);
  });

  it('keeps an expression open while it is built, on a boolean or a fixed-choice field', () => {
    const bool = { type: 'bool', ui_type: 'bool' } as never;
    const fixed = {
      type: 'string',
      ui_type: 'string',
      allowed_values: [{ value: 'api', display_name: 'API' }],
    } as never;
    // the operation chosen, its arguments still to be filled in
    const building = { exp: '>', args: [{ type: 'int' }, { type: 'int' }] };

    expect(shouldAutoCollapseCompactOption(bool, building, true)).toBe(false);
    expect(shouldAutoCollapseCompactOption(fixed, building, true)).toBe(false);
    // a value still completes the row
    expect(shouldAutoCollapseCompactOption(bool, true, false)).toBe(true);
    expect(shouldAutoCollapseCompactOption(fixed, 'api', false)).toBe(true);
  });

  it('keeps the row open while an answer is still being typed', () => {
    const bool = { type: 'bool', ui_type: 'bool' } as never;
    const fixed = {
      type: 'string',
      ui_type: 'string',
      allowed_values: [{ value: 'High', display_name: 'High' }],
    } as never;

    expect(shouldAutoCollapseCompactOption(bool, 'ye')).toBe(false);
    expect(shouldAutoCollapseCompactOption(fixed, 'Hi')).toBe(false);
    expect(shouldAutoCollapseCompactOption(fixed, 'High')).toBe(true);
  });
});

describe('formatOptionValue', () => {
  it('returns an empty string when nothing is set', () => {
    expect(formatOptionValue({ type: 'string', value: '' })).toBe('');
    expect(formatOptionValue({ type: 'list', value: [] })).toBe('');
    expect(formatOptionValue(undefined)).toBe('');
  });

  it('formats booleans as Yes / No', () => {
    expect(formatOptionValue({ type: 'bool', value: true })).toBe('Yes');
    expect(formatOptionValue({ type: 'bool', value: false })).toBe('No');
  });

  it('names a data provider instead of counting its keys', () => {
    // The variables editor showed "11 fields" for a datasource provider — a
    // count that read as a string and said nothing about WHICH provider.
    const provider = {
      type: 'datasource',
      name: 'omquser',
      transaction_management: true,
      record_requires_search_options: false,
      path: '/bb_local',
      supports_read: true,
      supports_update: true,
      supports_create: true,
      supports_delete: true,
      supports_messages: 'NONE',
      descriptions: ['Record-based data provider for db table `public.bb_local`'],
    };
    expect(formatOptionValue({ type: 'data-provider', value: provider })).toBe(
      'datasource · omquser · /bb_local'
    );
    // Without a path the line is the kind and the name; a provider with no
    // recognisable shape falls back to the field count rather than to nothing.
    expect(formatDataProviderValue({ type: 'factory', name: 'wsclient' })).toBe(
      'factory · wsclient'
    );
    expect(formatDataProviderValue({ foo: 1 })).toBeUndefined();
    expect(formatOptionValue({ type: 'data-provider', value: { foo: 1, bar: 2 } })).toBe(
      '2 fields'
    );
    // A plain hash keeps its count: that row has the structured preview to say more.
    expect(formatOptionValue({ type: 'hash', value: { a: 1, b: 2 } })).toBe('2 fields');
  });

  // Security: a sensitive option (password/token) must never leak its value
  // into the read-first row or its hover title.
  it('masks sensitive option values', () => {
    expect(
      formatOptionValue({ type: 'string', value: 'hunter2' }, { sensitive: true } as never)
    ).toBe('••••••');
    // Empty sensitive values still show as empty (the "Not set" placeholder).
    expect(formatOptionValue({ type: 'string', value: '' }, { sensitive: true } as never)).toBe('');
  });

  // Regression: a `richtext` ui_type option can hold a plain scalar (set
  // programmatically / loaded from the server) — `richtextToString` used to
  // call `.map` on it and crash the compact row.
  it('formats richtext options that hold plain scalar values', () => {
    const schema = { type: 'string', ui_type: 'richtext' } as never;
    expect(formatOptionValue({ type: 'string', value: '123' }, schema)).toBe('123');
    expect(formatOptionValue({ type: 'string', value: 123 as never }, schema)).toBe('123');
  });

  it('formats richtext Slate documents as their text content', () => {
    expect(
      formatOptionValue(
        {
          type: 'richtext' as never,
          value: [
            {
              type: 'paragraph',
              children: [
                { text: 'Hello ' },
                { type: 'tag', value: '$local:x', children: [{ text: '' }] },
              ],
            },
          ] as never,
        },
        { type: 'richtext', ui_type: 'richtext' } as never
      )
    ).toBe('Hello $local:x');
  });

  it('resolves allowed_values to their display label', () => {
    const schema: any = {
      type: 'string',
      ui_type: 'string',
      allowed_values: [
        { value: { type: 'string', value: 'qore' }, display_name: 'Qore' },
        { value: { type: 'string', value: 'python' }, display_name: 'Python' },
      ],
    };
    expect(formatOptionValue({ type: 'string', value: 'python' }, schema)).toBe('Python');
  });

  it('falls back to the raw value when no allowed_value matches', () => {
    const schema: any = {
      type: 'string',
      allowed_values: [{ value: { type: 'string', value: 'qore' }, display_name: 'Qore' }],
    };
    expect(formatOptionValue({ type: 'string', value: 'unknown' }, schema)).toBe('unknown');
  });

  it('joins list item names', () => {
    expect(formatOptionValue({ type: 'list', value: ['a', 'b', 'c'] })).toBe('a, b, c');
    expect(formatOptionValue({ type: 'list', value: [{ name: 'one' }, { value: 'two' }] })).toBe(
      'one, two'
    );
  });

  it('summarises a list of unnameable objects by count', () => {
    expect(formatOptionValue({ type: 'list', value: [{}, {}] })).toBe('2 items');
    expect(formatOptionValue({ type: 'list', value: [{}] })).toBe('1 item');
  });

  it('unwraps typed {type,value} envelopes in a list of hashes (never "[object Object]")', () => {
    const methods = [
      { type: 'hash', value: { name: 'init', body: 'sub init() { }' } },
      { type: 'hash', value: { name: 'run', body: 'sub run() {}' } },
    ];
    const summary = formatOptionValue({ type: 'list', value: methods });
    expect(summary).toBe('init, run');
    expect(summary).not.toContain('[object Object]');
  });

  it('counts a list of anonymous hash envelopes rather than printing objects', () => {
    const rows = [
      { type: 'hash', value: { a: 1 } },
      { type: 'hash', value: { b: 2 } },
    ];
    expect(formatOptionValue({ type: 'list', value: rows })).toBe('2 items');
  });

  it('marks expression values', () => {
    expect(formatOptionValue({ type: 'string', value: 'anything', is_expression: true })).toBe(
      'Expression'
    );
  });

  it('summarises a hash object by its field count', () => {
    expect(formatOptionValue({ type: 'hash', value: { a: 1 } })).toBe('1 field');
    expect(formatOptionValue({ type: 'hash', value: { a: 1, b: 2 } })).toBe('2 fields');
  });

  it('summarises a structured (arg_schema) hash value by its sub-field count', () => {
    expect(
      formatOptionValue({
        type: 'hash',
        value: {
          host: { type: 'string', value: 'db.local' },
          port: { type: 'int', value: 5432 },
        },
      })
    ).toBe('2 fields');
  });

  it('falls back to the generic marker for an empty object', () => {
    expect(formatOptionValue({ type: 'hash', value: {} as any })).toBe('Set');
  });

  it('formats an rgbcolor value as an uppercase hex string', () => {
    expect(formatOptionValue({ type: 'rgbcolor', value: { r: 0, g: 0, b: 255, a: 1 } })).toBe(
      '#0000FF'
    );
  });

  it('formats a non-opaque rgbcolor value as rgba(…)', () => {
    expect(formatOptionValue({ type: 'rgbcolor', value: { r: 255, g: 0, b: 0, a: 0.5 } })).toBe(
      'rgba(255, 0, 0, 0.5)'
    );
  });

  it('formats a file value as its filename', () => {
    expect(
      formatOptionValue({ type: 'file', value: { name: 'config.txt', size: 1234, content: 'x' } })
    ).toBe('config.txt');
  });

  it('stringifies scalars', () => {
    expect(formatOptionValue({ type: 'number', value: 42 })).toBe('42');
    expect(formatOptionValue({ type: 'string', value: 'hello' })).toBe('hello');
  });

  it('summarises a YAML-serialized list value instead of dumping raw YAML', () => {
    // The object/list editor stores list values as a YAML string; the read row
    // must summarise it, not print `%YAML 1.2 --- [ … ]`.
    const yamlList = '%YAML 1.2\n---\n["https://x/youtube.force-ssl", "email", "profile"]\n';
    expect(formatOptionValue({ type: 'list', value: yamlList })).toBe(
      'https://x/youtube.force-ssl, email, profile'
    );
  });

  it('summarises a YAML-serialized hash value as a field count', () => {
    const yamlHash = '%YAML 1.2\n---\naccess_type: offline\nprompt: consent\n';
    expect(formatOptionValue({ type: 'hash', value: yamlHash })).toBe('2 fields');
  });

  it('does not over-parse a plain string that merely looks bracketed', () => {
    // type is not list/hash and there's no YAML doc marker → leave it alone.
    expect(formatOptionValue({ type: 'string', value: '[draft]' })).toBe('[draft]');
  });
});

describe('formatColorValue', () => {
  it('converts an RGB object to uppercase hex', () => {
    expect(formatColorValue({ r: 0, g: 0, b: 255 })).toBe('#0000FF');
    expect(formatColorValue({ r: 255, g: 165, b: 0 })).toBe('#FFA500');
  });

  it('renders rgba(…) only when alpha is below 1', () => {
    expect(formatColorValue({ r: 0, g: 0, b: 0, a: 1 })).toBe('#000000');
    expect(formatColorValue({ r: 0, g: 0, b: 0, a: 0.25 })).toBe('rgba(0, 0, 0, 0.25)');
  });

  it('accepts a { hex } object or a raw hex string', () => {
    expect(formatColorValue({ hex: '#abcdef' })).toBe('#ABCDEF');
    expect(formatColorValue('#abcdef')).toBe('#ABCDEF');
  });

  it('prefers rgba over an accompanying opaque hex when alpha is below 1', () => {
    // react-color emits both `hex` (opaque) and `{ r, g, b, a }`; a semi-
    // transparent color must render as rgba(), not the opaque hex.
    expect(formatColorValue({ hex: '#0000ff', r: 0, g: 0, b: 255, a: 0.5 })).toBe(
      'rgba(0, 0, 255, 0.5)'
    );
  });

  it('returns undefined for unrecognisable color values', () => {
    expect(formatColorValue('not-a-color')).toBeUndefined();
    expect(formatColorValue({})).toBeUndefined();
    expect(formatColorValue(undefined)).toBeUndefined();
  });
});

describe('colorToCss', () => {
  it('keeps the alpha channel for the swatch preview', () => {
    expect(colorToCss({ r: 0, g: 0, b: 255, a: 1 })).toBe('rgba(0, 0, 255, 1)');
    expect(colorToCss({ r: 255, g: 0, b: 0, a: 0.5 })).toBe('rgba(255, 0, 0, 0.5)');
  });

  // painted as reqraft's one hex reader reads it
  it('paints hex forms as the hex reader reads them', () => {
    expect(colorToCss({ hex: '#abcdef' })).toBe('rgba(171, 205, 239, 1)');
    expect(colorToCss('#abcdef')).toBe('rgba(171, 205, 239, 1)');
  });
});

describe('formatFileValue', () => {
  it('returns the filename from the upload descriptor', () => {
    expect(formatFileValue({ name: 'config.txt', size: 10, content: 'x' })).toBe('config.txt');
  });

  it('reads the build-tab { name: { value } } shape', () => {
    expect(formatFileValue({ name: { value: 'built.json' } })).toBe('built.json');
  });

  it('takes the basename of a path string', () => {
    expect(formatFileValue('/tmp/uploads/report.pdf')).toBe('report.pdf');
  });

  it('returns undefined when no filename is present', () => {
    expect(formatFileValue({ size: 10 })).toBeUndefined();
    expect(formatFileValue(undefined)).toBeUndefined();
  });
});

describe('formatBytes', () => {
  it('formats raw bytes, KB, MB and GB', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1234)).toBe('1.2 KB');
    expect(formatBytes(1024 * 1024)).toBe('1 MB');
    expect(formatBytes(5 * 1024 * 1024 * 1024)).toBe('5 GB');
  });
});

describe('getHashEntries', () => {
  it('expands a structured (arg_schema) hash into labelled sub-rows', () => {
    const schema: any = {
      type: 'hash',
      arg_schema: {
        host: { type: 'string', display_name: 'Host' },
        secure: { type: 'bool', display_name: 'Secure' },
      },
    };
    const entries = getHashEntries(
      {
        type: 'hash',
        value: {
          host: { type: 'string', value: 'db.local' },
          secure: { type: 'bool', value: true },
        },
      },
      schema
    );
    expect(entries).toEqual([
      { name: 'host', label: 'Host', value: 'db.local' },
      { name: 'secure', label: 'Secure', value: 'Yes' },
    ]);
  });

  it('expands a plain free-hash object using keys as labels', () => {
    expect(getHashEntries({ type: 'hash', value: { a: '1', b: '2' } })).toEqual([
      { name: 'a', label: 'a', value: '1' },
      { name: 'b', label: 'b', value: '2' },
    ]);
  });

  it('expands a YAML-serialized hash string', () => {
    const yamlHash = '%YAML 1.2\n---\naccess_type: offline\nprompt: consent\n';
    expect(getHashEntries({ type: 'hash', value: yamlHash })).toEqual([
      { name: 'access_type', label: 'access_type', value: 'offline' },
      { name: 'prompt', label: 'prompt', value: 'consent' },
    ]);
  });

  it('does not mistake a free-hash value with a `value` key for a field descriptor', () => {
    // Without an arg_schema this is a plain free-hash; the inner object must be
    // summarised whole, not collapsed to its `value` property.
    expect(getHashEntries({ type: 'hash', value: { conf: { value: 'prod', env: 'eu' } } })).toEqual(
      [{ name: 'conf', label: 'conf', value: '2 fields' }]
    );
  });

  // Regression: a schema-less hash whose entries are typed envelopes (the
  // server's serialization — e.g. the Basic fixture's `selectedOption`
  // default_value) must unwrap each envelope, not count its own keys as
  // "2 fields".
  it('unwraps typed-envelope entries in a schema-less hash', () => {
    const entries = getHashEntries({
      type: 'hash',
      value: {
        option1: { type: 'string', value: 'value1' },
        option2: {
          type: 'hash',
          value: {
            option3: { type: 'string', value: 'value3' },
            option4: { type: 'list', value: [{ type: 'string', value: 'value4' }] },
          },
        },
      } as never,
    });
    expect(entries).toEqual([
      { name: 'option1', label: 'option1', value: 'value1' },
      { name: 'option2', label: 'option2', value: '2 fields' },
    ]);
  });

  // The engine has ONE envelope definition (structuredData's allow-list): an
  // entry carrying extended envelope keys (`sensitive`, `required`, …) must
  // unwrap in the summary exactly like the structured tree unwraps it.
  it('unwraps envelopes carrying extended allow-list keys', () => {
    const entries = getHashEntries({
      type: 'hash',
      value: {
        token: { type: 'string', value: 'secret', sensitive: true, required: true },
      } as never,
    });
    expect(entries).toEqual([{ name: 'token', label: 'token', value: 'secret' }]);
  });

  it('resolves enum items (label + image) the same as allowed_values', () => {
    // IDE enum shape: { items: [{ value, title, image }] }
    const enumSchema = { items: [{ value: 'qore', title: 'Qore', image: 'q.png' }] };
    expect(formatOptionValue({ type: 'enum', value: 'qore' } as never, enumSchema as never)).toBe(
      'Qore'
    );
    expect(getAllowedValueImage('qore', enumSchema as never)).toBe('q.png');
    // reqraft allowed_values shape still resolves label + image
    const avSchema = {
      allowed_values: [
        { value: { type: 'string', value: 'x' }, display_name: 'X', image: 'x.png' },
      ],
    };
    expect(formatOptionValue({ type: 'string', value: 'x' } as never, avSchema as never)).toBe('X');
    expect(getAllowedValueImage('x', avSchema as never)).toBe('x.png');
  });

  it('renders an expression value as an offline DPQL-ish summary', () => {
    const expr = {
      is_expression: true,
      value: {
        exp: '==',
        args: [
          { type: 'string', value: '$local:name' },
          { type: 'string', value: 'John' },
        ],
      },
    };
    expect(formatOptionValue(expr as never)).toBe('"$local:name" == "John"');
    // unrenderable / empty AST → the generic marker, never blank-looking
    expect(formatOptionValue({ is_expression: true, value: { args: [] } } as never)).toBe(
      'Expression'
    );
  });

  it('summarises a schema-definition as the schema name + table count', () => {
    const def = { schema: { name: 'orders_db' }, tables: { orders: {}, lines: {} } };
    expect(
      formatOptionValue(
        { type: 'hash', value: def } as never,
        { ui_type: 'schema-definition' } as never
      )
    ).toBe('orders_db · 2 tables');
    // no tables → name only; no name → generic marker
    expect(
      formatOptionValue(
        { type: 'hash', value: { schema: { name: 's' } } } as never,
        { ui_type: 'schema-definition' } as never
      )
    ).toBe('s');
    expect(
      formatOptionValue(
        { type: 'hash', value: {} } as never,
        { ui_type: 'schema-definition' } as never
      )
    ).toBe('Schema');
  });

  it('returns [] for empty or non-hash values', () => {
    expect(getHashEntries({ type: 'hash', value: undefined })).toEqual([]);
    expect(getHashEntries({ type: 'list', value: ['a', 'b'] })).toEqual([]);
    expect(getHashEntries(undefined)).toEqual([]);
  });
});

describe('getOptionGroup', () => {
  it('returns the raw server group key', () => {
    expect(getOptionGroup({ group: 'info' } as any)).toBe('info');
    expect(getOptionGroup({ group: 'business_context' } as any)).toBe('business_context');
    expect(getOptionGroup({ group: '  scaling  ' } as any)).toBe('scaling');
  });

  it('routes ungrouped required/preselected fields to "general"', () => {
    expect(getOptionGroup({ type: 'string', required: true } as any)).toBe('general');
    expect(getOptionGroup({ type: 'string', preselected: true } as any)).toBe('general');
    expect(getOptionGroup({ type: 'string', required_groups: ['g'] } as any)).toBe('general');
  });

  it('routes other ungrouped fields to "optional"', () => {
    expect(getOptionGroup({ type: 'string' } as any)).toBe('optional');
    expect(getOptionGroup(undefined)).toBe('optional');
  });
});

describe('getOptionGroupLabel', () => {
  it('title-cases the raw key when no consumer label is given', () => {
    expect(getOptionGroupLabel('info')).toBe('Info');
    expect(getOptionGroupLabel('business_context')).toBe('Business Context');
    expect(getOptionGroupLabel('optional')).toBe('Optional');
  });

  it('prefers a consumer-supplied label from the groups config', () => {
    expect(getOptionGroupLabel('info', { info: { label: 'Identity' } })).toBe('Identity');
    // falls through to title-case when the key is absent from the config
    expect(getOptionGroupLabel('scaling', { info: { label: 'Identity' } })).toBe('Scaling');
  });
});

describe('getReadFirstCompletion', () => {
  it('counts how many shown options have a value set', () => {
    const result = getReadFirstCompletion({
      a: { type: 'string', value: 'x' },
      b: { type: 'string', value: '' },
      c: { type: 'bool', value: false },
      d: { type: 'list', value: [] },
    });
    expect(result.total).toBe(4);
    expect(result.set).toBe(2); // 'x' and false; '' and [] are empty
    expect(result.pct).toBe(50);
  });

  it('reports 0% for an empty form', () => {
    expect(getReadFirstCompletion({})).toEqual({ total: 0, set: 0, done: 0, pct: 0, shown: 0 });
  });

  it('rounds the percentage', () => {
    const result = getReadFirstCompletion({
      a: { type: 'string', value: 'x' },
      b: { type: 'string', value: 'y' },
      c: { type: 'string', value: '' },
    });
    expect(result.pct).toBe(67); // 2/3 → 66.6 → 67
  });
});

describe('getFirstAttentionOptionName', () => {
  // Build a getFieldMeta callback from a plain map, defaulting focusable to true.
  const metaFrom =
    (fields: Record<string, Partial<IFirstAttentionFieldMeta>>) =>
    (name: string): IFirstAttentionFieldMeta | undefined => {
      const field = fields[name];
      if (!field) return undefined;
      return { needsAttention: !!field.needsAttention, focusable: field.focusable ?? true };
    };

  it('returns the first attention field in the supplied order', () => {
    const target = getFirstAttentionOptionName(
      ['first', 'second'],
      metaFrom({ first: { needsAttention: false }, second: { needsAttention: true } })
    );
    expect(target).toBe('second');
  });

  it('respects the given order, not the map insertion order', () => {
    // Even though `b` is listed first in the meta map, `a` comes first in order.
    const target = getFirstAttentionOptionName(
      ['a', 'b'],
      metaFrom({ b: { needsAttention: true }, a: { needsAttention: true } })
    );
    expect(target).toBe('a');
  });

  it('skips fields that do not need attention', () => {
    const target = getFirstAttentionOptionName(
      ['ok', 'fix'],
      metaFrom({ ok: { needsAttention: false }, fix: { needsAttention: true } })
    );
    expect(target).toBe('fix');
  });

  it('skips non-focusable (disabled/readonly/dependency-locked) fields even when they need attention', () => {
    const target = getFirstAttentionOptionName(
      ['locked', 'open'],
      metaFrom({
        locked: { needsAttention: true, focusable: false },
        open: { needsAttention: true },
      })
    );
    expect(target).toBe('open');
  });

  it('returns undefined when nothing needs attention', () => {
    const target = getFirstAttentionOptionName(
      ['a', 'b'],
      metaFrom({ a: { needsAttention: false }, b: { needsAttention: false } })
    );
    expect(target).toBeUndefined();
  });

  it('ignores fields missing from the meta lookup', () => {
    const target = getFirstAttentionOptionName(
      ['ghost', 'real'],
      metaFrom({ real: { needsAttention: true } })
    );
    expect(target).toBe('real');
  });
});

describe('getReadFirstStatus', () => {
  // Per-field status that feeds the read-first buckets. Anything other than
  // 'set' / 'optional' surfaces the row for attention (see getReadFirstBucket).
  const status = (s: Partial<Parameters<typeof getReadFirstStatus>[0]>) =>
    getReadFirstStatus({
      empty: false,
      required: false,
      covered: false,
      invalid: false,
      warned: false,
      ...s,
    });

  it("marks an empty required field 'todo'", () => {
    expect(status({ empty: true, required: true })).toBe('todo');
  });

  it("marks a filled, valid field 'set'", () => {
    expect(status({ empty: false })).toBe('set');
  });

  it("marks a FILLED but INVALID field 'invalid', not 'set'", () => {
    // The case behind the autofocus fix: a required field can carry a value and
    // still need fixing, so it must not read as a completed ('set') row.
    expect(status({ empty: false, required: true, invalid: true })).toBe('invalid');
  });

  it("treats an empty one-of member covered by a satisfied sibling as 'set'", () => {
    expect(status({ empty: true, required: true, covered: true })).toBe('set');
  });

  it("marks an empty warned field 'todo'", () => {
    expect(status({ empty: true, warned: true })).toBe('todo');
  });

  it("marks an empty, non-required, non-warned field 'optional'", () => {
    expect(status({ empty: true })).toBe('optional');
  });

  it("marks an empty required field nobody has been to 'pending', still in the first box", () => {
    // A new form is not already wrong: the field is to fill in, not a fault.
    expect(status({ empty: true, required: true, visited: false })).toBe('pending');
    expect(getReadFirstBucket('pending')).toBe('attention');
  });

  it("keeps a warned or invalid field a fault, visited or not", () => {
    expect(status({ empty: true, warned: true, visited: false })).toBe('todo');
    expect(status({ empty: false, invalid: true, visited: false })).toBe('invalid');
  });

  it("marks an empty required field 'todo' once it has been visited", () => {
    expect(status({ empty: true, required: true, visited: true })).toBe('todo');
  });
});

describe('getReadFirstBucket', () => {
  it("buckets 'invalid' as 'attention' (a filled-but-invalid row still needs fixing)", () => {
    expect(getReadFirstBucket('invalid')).toBe('attention');
  });

  it("buckets 'todo' as 'attention'", () => {
    expect(getReadFirstBucket('todo')).toBe('attention');
  });

  it("buckets 'set' as 'set'", () => {
    expect(getReadFirstBucket('set')).toBe('set');
  });

  it("buckets 'optional' as 'optional'", () => {
    expect(getReadFirstBucket('optional')).toBe('optional');
  });
});

describe('formatOptionValue for a multi-select', () => {
  const schema = {
    type: 'list',
    ui_type: 'select-array',
    element_type: 'string',
    allowed_values: [
      {
        display_name: 'Require Types',
        desc: 'Requires types to be declared everywhere they can be.',
        value: { type: 'richtext', value: 'PO_REQUIRE_TYPES' },
      },
      {
        display_name: 'Strict Arguments',
        desc: 'Rejects excess arguments in calls.',
        value: { type: 'richtext', value: 'PO_STRICT_ARGS' },
      },
    ],
  } as never;

  it('reads the selection the way the picker does, not the way the wire does', () => {
    // the stored value IS the constant name; showing it back is the picker's
    // job undone
    expect(
      formatOptionValue(
        { type: 'select-array', value: ['PO_REQUIRE_TYPES', 'PO_STRICT_ARGS'] } as never,
        schema
      )
    ).toBe('Require Types, Strict Arguments');
  });

  it('keeps a value the allowed list does not carry', () => {
    // a value the server accepts but this schema does not describe must still
    // be visible — silently dropping it would read as "not set"
    expect(
      formatOptionValue(
        { type: 'select-array', value: ['PO_REQUIRE_TYPES', 'PO_LEGACY'] } as never,
        schema
      )
    ).toBe('Require Types, PO_LEGACY');
  });

  it('reads a LIST selection through element_allowed_values, the key a list uses', () => {
    // A list constrains its ELEMENTS, so its options live under
    // `element_allowed_values`. Missing that key made every multi-select print
    // what it stores rather than what was picked.
    const listSchema = {
      type: 'list',
      ui_type: 'list',
      element_allowed_values: [
        { display_name: 'Orders', value: { type: 'string', value: 'orders' } },
        { display_name: 'Batch', value: { type: 'string', value: 'batch' } },
      ],
    } as never;

    expect(
      formatOptionValue({ type: 'list', value: ['orders', 'batch'] } as never, listSchema)
    ).toBe('Orders, Batch');
    // stored as typed envelopes rather than bare strings
    expect(
      formatOptionValue(
        { type: 'list', value: [{ type: 'string', value: 'orders' }] } as never,
        listSchema
      )
    ).toBe('Orders');
    // a value the list does not describe stays visible
    expect(
      formatOptionValue({ type: 'list', value: ['orders', 'other'] } as never, listSchema)
    ).toBe('Orders, other');
  });

  it('leaves a list with no allowed values alone', () => {
    expect(
      formatOptionValue(
        { type: 'list', value: ['one', 'two'] } as never,
        {
          type: 'list',
          element_type: 'string',
        } as never
      )
    ).toBe('one, two');
  });
});

describe('the mark beside a chosen option', () => {
  const kinds = {
    allowed_values: [
      { value: { type: 'string', value: 'service' }, display_name: 'Service', icon: 'ServerLine' },
      {
        value: { type: 'string', value: 'fsm' },
        display_name: 'Qog',
        icon: 'FlowChart',
        image: '/Qog.svg',
      },
      { value: { type: 'string', value: 'plain' }, display_name: 'Plain' },
    ],
  };

  /* A picker whose entries are told apart by their ICON showed the mark while
     choosing and lost it the moment the row went read-only — and read-only is
     the surface a reader spends the most time on. */
  it('reads the icon of an option that has one', () => {
    expect(getAllowedValueIcon('service', kinds as never)).toBe('ServerLine');
  });

  /* A logo is the more specific mark and the icon behind it is a fallback, not
     a second thing to draw — so the image path keeps the option and the icon
     path stands down. */
  it('stands down for an option that carries a logo', () => {
    expect(getAllowedValueImage('fsm', kinds as never)).toBe('/Qog.svg');
    expect(getAllowedValueIcon('fsm', kinds as never)).toBeUndefined();
  });

  it('reads nothing for an option with no mark, and for no match at all', () => {
    expect(getAllowedValueIcon('plain', kinds as never)).toBeUndefined();
    expect(getAllowedValueIcon('nope', kinds as never)).toBeUndefined();
    expect(getAllowedValueIcon('service', undefined)).toBeUndefined();
  });

  it('resolves an enum item the same way it resolves an allowed value', () => {
    const enumSchema = { items: [{ value: 'qore', title: 'Qore', icon: 'CodeLine' }] };
    expect(getAllowedValueIcon('qore', enumSchema as never)).toBe('CodeLine');
  });
});

describe('getReadFirstCompletion with a needs-attention verdict', () => {
  const OPTIONS = {
    title: { type: 'string', value: 'Order intake' },
    cases: { type: 'list', value: [1] },
    notes: { type: 'string', value: undefined },
  } as never;

  it('counts a set-but-flagged field as set, and not as done', () => {
    const result = getReadFirstCompletion(OPTIONS, (name) => name === 'cases');
    // `notes` is empty and nothing asks for it: not part of what is left to do
    expect(result.total).toBe(2);
    expect(result.set).toBe(2);
    expect(result.done).toBe(1);
    expect(result.pct).toBe(50);
  });

  it('leaves an empty optional field out, so nothing outstanding reads 100%', () => {
    const result = getReadFirstCompletion(OPTIONS, () => false);
    expect(result).toEqual({ total: 2, set: 2, done: 2, pct: 100, shown: 3 });
  });

  it('keeps an empty field the verdict asks for', () => {
    const result = getReadFirstCompletion(OPTIONS, (name) => name === 'notes');
    expect(result).toEqual({ total: 3, set: 2, done: 2, pct: 67, shown: 3 });
  });

  /* The bar draws the amber run from `done%` onward and makes it `attention%`
     wide, so the two runs must fit inside the track together. While `done`
     counted a flagged field, they did not, and the amber run was clipped away
     by the meter's own `overflow: hidden` — the outstanding work was invisible
     precisely when there was some. */
  it('leaves the attention run room inside the track', () => {
    const needsAttention = (name: string) => name === 'cases' || name === 'notes';
    const result = getReadFirstCompletion(OPTIONS, needsAttention);
    const attention = Object.keys(OPTIONS).filter(needsAttention).length;
    expect(result.done + attention).toBeLessThanOrEqual(result.total);
  });

  it('falls back to counting values when no verdict is supplied', () => {
    const result = getReadFirstCompletion(OPTIONS);
    expect(result.done).toBe(result.set);
  });
});

describe('host value labels', () => {
  const formatValue = (name: string, value: unknown) =>
    name !== 'team' ? undefined : value === 'hidden' ? '' : value === 'a7' ? 'Field service' : undefined;
  const preview = (value: unknown, name = 'team') =>
    hostValuePreview(name, { value } as never, undefined, formatValue);

  it('uses the host label for each stored item and preserves the usual label of other items', () => {
    expect(preview(['a7', { name: 'West' }, 'hidden'])).toBe('Field service, West');
    expect(preview(['hidden'])).toBe('');
    expect(preview('a7')).toBe('Field service');
    expect(preview('a7', 'part')).toBeUndefined();
    expect(preview(['other'])).toBeUndefined();
  });

  it('does not pass sensitive values to a host formatter', () => {
    const formatter = vi.fn(() => 'label');
    expect(hostValuePreview('team', { value: 'a7' } as never, { sensitive: true } as never, formatter)).toBeUndefined();
    expect(hostValuePreview('settings', { value: [{ token: 'private' }] } as never, {
      type: 'list', arg_schema: { token: { sensitive: true } },
    } as never, formatter)).toBeUndefined();
    expect(formatter).not.toHaveBeenCalled();
  });
});
