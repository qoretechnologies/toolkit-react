// Copyright 2026 Qore Technologies, s.r.o.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { findInternalNames, publicFiles } from '../scripts/publicTextGate.mjs';

/**
 * Reqraft is open source: its sources, stories, tests and docs name nothing truly internal (a product's screens and
 * internals, people and personas, private issues and PRs, review, board, queue and decision ids, chats and internal
 * hosts). Qorus and its products may be named where they explain a component. See `scripts/publicTextGate.mjs`.
 */
test("a product is named, its screens and internals are not", () => {
  const file = join(mkdtempSync(join(tmpdir(), 'public-text-')), 'sample.ts');
  writeFileSync(
    file,
    [
      '// A field for the Qorus IDE and Qonsole: both are products, and named.',
      "// The IDE's service page draws it at 14px.",
      '// It sits in an IDE drawer.',
      '// The host passes its value back, as the IDE does.',
      "// Qonsole’s input keeps the caret.",
      "const story = 'the IDE\\'s picker';",
    ].join('\n')
  );

  expect(findInternalNames([file]).map(({ line, text }) => `${line}: ${text}`)).toEqual([
    "2: IDE's service",
    '3: IDE drawer',
    '4: as the IDE',
    '5: Qonsole’s input',
    "6: IDE\\'s picker",
  ]);
});

test('the public text names nothing internal', () => {
  const found = findInternalNames(publicFiles()).map(
    ({ file, line, kind, text }) => `${file}:${line}: ${text} (${kind})`
  );

  expect(found).toEqual([]);
});
