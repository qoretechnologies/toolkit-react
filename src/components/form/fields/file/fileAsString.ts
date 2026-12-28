// Copyright 2026 Qore Technologies, s.r.o.
import { filesize } from 'filesize';

/** Scheme prefix expected by Qore's `FileLocationHandler` for inline file text. */
export const FILE_AS_STRING_PREFIX = 'data://';

/**
 * Largest text file accepted by a `file-as-string` field (5 MiB).
 *
 * Inline `data://` values travel in the connection/option configuration request
 * and are stored with the option, so large binaries and multi-megabyte dumps
 * are refused up front with a clear message naming this limit.
 */
export const FILE_AS_STRING_MAX_BYTES = 5 * 1024 * 1024;

/** Human-readable max-size label (`"5 MB"` for exact MiB multiples, else `filesize`). */
export const formatFileAsStringMaxSize = (maxBytes: number): string => {
  const mib = 1024 * 1024;
  if (maxBytes > 0 && maxBytes % mib === 0) {
    return `${maxBytes / mib} MB`;
  }
  return String(filesize(maxBytes));
};

/** True when `value` holds inline `data://` file content rather than a path or URL. */
export const isInlineFileAsString = (value: unknown): value is string =>
  typeof value === 'string' && value.startsWith(FILE_AS_STRING_PREFIX);

/**
 * Encodes plain text file contents for a `file-as-string` option with a single
 * trailing space.
 *
 * The trailing space is intentional and required: Qore's `FileLocationHandler`
 * strips a trailing `{...}` block from any location string as location options
 * (`((?:{).*(?:}))$`). Without the trailing space, JSON payloads such as an
 * OpenAPI schema or a service account key (which end with `}`) would be
 * misparsed as location options and fail with `LOCATION-ERROR`. Trailing
 * whitespace is harmless to JSON, YAML, XML, and PEM parsers.
 */
export const encodeFileAsString = (content: string): string =>
  `${FILE_AS_STRING_PREFIX}${content} `;

/** Byte length of the inline payload stored inside a `data://... ` value. */
export const inlineFileAsStringByteSize = (value: string): number => {
  if (!isInlineFileAsString(value)) {
    return 0;
  }
  const withoutPrefix = value.slice(FILE_AS_STRING_PREFIX.length);
  const body = withoutPrefix.endsWith(' ') ? withoutPrefix.slice(0, -1) : withoutPrefix;
  return new TextEncoder().encode(body).byteLength;
};

const BINARY_MIME_PREFIXES = ['image/', 'audio/', 'video/', 'font/'];

const BINARY_MIME_TYPES = new Set([
  'application/pdf',
  'application/zip',
  'application/x-zip-compressed',
  'application/gzip',
  'application/x-gzip',
  'application/x-tar',
  'application/x-7z-compressed',
  'application/x-rar-compressed',
  'application/wasm',
  'application/x-executable',
  'application/x-mach-binary',
  'application/x-msdownload',
  'application/msword',
  'application/vnd.ms-excel',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
]);

/** True when a MIME type is known to represent non-text binary data. */
export const isBinaryMimeType = (mimeType?: string): boolean => {
  if (!mimeType) {
    return false;
  }
  const normalized = mimeType.toLowerCase().split(';')[0].trim();
  if (!normalized) {
    return false;
  }
  return (
    BINARY_MIME_PREFIXES.some((prefix) => normalized.startsWith(prefix)) ||
    BINARY_MIME_TYPES.has(normalized)
  );
};

export type TDecodeTextFileResult =
  | { ok: true; text: string }
  | { ok: false; reason: 'empty' | 'not-text' };

/**
 * Validates raw file bytes as UTF-8 plain text.
 * Refuses empty files, known binary MIME types, NUL bytes, invalid UTF-8
 * sequences, and non-whitespace ASCII control characters.
 */
export const decodeTextFileBytes = (
  bytes: Uint8Array,
  mimeType?: string
): TDecodeTextFileResult => {
  if (bytes.byteLength === 0) {
    return { ok: false, reason: 'empty' };
  }
  if (isBinaryMimeType(mimeType)) {
    return { ok: false, reason: 'not-text' };
  }
  for (let i = 0; i < bytes.byteLength; i++) {
    const b = bytes[i];
    if (b === 0) {
      return { ok: false, reason: 'not-text' };
    }
    // Disallow non-whitespace ASCII control characters (allow \b, \t, \n, \f, \r).
    if ((b < 0x20 && b !== 0x08 && b !== 0x09 && b !== 0x0a && b !== 0x0c && b !== 0x0d) || b === 0x7f) {
      return { ok: false, reason: 'not-text' };
    }
  }
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { ok: true, text };
  } catch {
    return { ok: false, reason: 'not-text' };
  }
};

const readFileBytes = (file: File): Promise<Uint8Array> => {
  if (typeof file.arrayBuffer === 'function') {
    return file.arrayBuffer().then((buf) => new Uint8Array(buf));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error ?? new Error('Failed to read file'));
    reader.readAsArrayBuffer(file);
  });
};

export type TReadTextFileResult =
  | { ok: true; value: string; name: string; size: number }
  | { ok: false; reason: 'too-large' | 'empty' | 'not-text'; name: string; maxBytes: number };

/** Reads a picked/dropped `File`, enforcing size limit and text-only validation. */
export const readTextFileAsString = async (
  file: File,
  maxBytes: number = FILE_AS_STRING_MAX_BYTES
): Promise<TReadTextFileResult> => {
  if (file.size > maxBytes) {
    return { ok: false, reason: 'too-large', name: file.name, maxBytes };
  }
  if (file.size === 0) {
    return { ok: false, reason: 'empty', name: file.name, maxBytes };
  }
  if (isBinaryMimeType(file.type)) {
    return { ok: false, reason: 'not-text', name: file.name, maxBytes };
  }
  try {
    const bytes = await readFileBytes(file);
    const decoded = decodeTextFileBytes(bytes, file.type);
    if ('reason' in decoded) {
      return { ok: false, reason: decoded.reason, name: file.name, maxBytes };
    }
    return {
      ok: true,
      value: encodeFileAsString(decoded.text),
      name: file.name,
      size: file.size,
    };
  } catch {
    return { ok: false, reason: 'not-text', name: file.name, maxBytes };
  }
};
