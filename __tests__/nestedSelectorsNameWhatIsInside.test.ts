// Copyright 2026 Qore Technologies, s.r.o.
// A nested rule in a styled-components template that starts with `:where(…)` or `:is(…)` names the element it is
// nested in, not one inside it: the stylis styled-components 5 compiles with joins a leading pseudo-class to the
// parent with no space, as it joins `:hover` (`:where(.place) .row` under `.box` becomes `.box:where(.place) .row`).
// A rule meant for what is inside starts with `&` (`& :where(.place) .row`) or a combinator (`> :where(.place)`).
// The last row of a classic form's box drew the hairline meant only for the rows between them, because its rule
// started with a constant holding `:where(…)`. This test fails when such a rule comes back.
import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { describe, expect, it } from 'vitest';

const SRC = join(__dirname, '..', 'src');

/** Every source file, without the stories and tests. */
const sources = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.(stories|test)\.tsx?$/.test(name) ? [path] : [];
  });

/** The file's constants whose text starts with a pseudo-class that stylis joins to the parent. */
const pseudoConstants = (text: string): string[] =>
  [...text.matchAll(/const (\w+) = ['`]:(?:where|is)\(/g)].map((match) => match[1]);

/** The lines of a file whose selector starts with `:where(` / `:is(`, written or through one of its constants. */
const joinedToTheParent = (text: string): number[] => {
  const constants = pseudoConstants(text);
  const start = new RegExp(
    `^\\s*(?:,\\s*)?(?::(?:where|is)\\(${constants.length ? `|\\$\\{(?:${constants.join('|')})\\}` : ''})`
  );

  return text
    .split('\n')
    .map((line, index) => (start.test(line) && !/^\s*const /.test(line) ? index + 1 : 0))
    .filter(Boolean);
};

describe('a nested selector names what is inside the element it is nested in', () => {
  it('finds a rule that starts with a pseudo-class, written or through a constant', () => {
    const sample = [
      "const LAST = ':where(.place):last-child >';",
      'const Box = styled.div`',
      '  ${LAST} .row::after { display: none; }',
      '  & ${LAST} .row::after { display: none; }',
      '  > :where(.place) { margin: 0; }',
      '  :where(.row) { margin: 0; }',
      '  .row,',
      '  :is(.a, .b) { margin: 0; }',
      '`;',
    ].join('\n');

    expect(joinedToTheParent(sample)).toEqual([3, 6, 8]);
  });

  it('no rule in the sources starts with one', () => {
    const offenders = sources(SRC).flatMap((path) => {
      const text = readFileSync(path, 'utf8');
      return /createGlobalStyle/.test(text) ?
          []
        : joinedToTheParent(text).map((line) => `${relative(SRC, path)}:${line}`);
    });

    expect(offenders).toEqual([]);
  });
});
