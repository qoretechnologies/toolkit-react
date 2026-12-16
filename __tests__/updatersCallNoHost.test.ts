import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * A state updater never calls a host's callback (`onSomething`). React runs a pending updater during the next
 * render, so a host's setState called from one came from the component's render: React warns "Cannot update a
 * component while rendering a different component", and the host's update lands out of order. A component that has
 * something to tell its host queues it and tells it after the commit (FormEngine's `changeReports`).
 */

const ROOT = join(__dirname, '..', 'src');

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) && !/\.(stories|test)\.tsx?$/.test(name) ? [path] : [];
  });

/** The body of each block-bodied functional updater, `setX((…) => { … })`, with the line it starts on. */
const updaterBodies = (source: string): Array<{ line: number; body: string }> => {
  const found: Array<{ line: number; body: string }> = [];
  const start = /\bset[A-Z]\w*\(\s*\(([^)]*)\)\s*=>\s*\{/g;
  for (let match = start.exec(source); match; match = start.exec(source)) {
    let depth = 1;
    let index = match.index + match[0].length;
    while (depth && index < source.length) {
      if (source[index] === '{') depth++;
      else if (source[index] === '}') depth--;
      index++;
    }
    found.push({
      line: source.slice(0, match.index).split('\n').length,
      body: source.slice(match.index + match[0].length, index),
    });
  }
  return found;
};

describe('state updaters', () => {
  it('call no host callback', () => {
    const offenders = sourceFiles(ROOT).flatMap((file) =>
      updaterBodies(readFileSync(file, 'utf8')).flatMap(({ line, body }) =>
        [...body.matchAll(/\b(on[A-Z]\w*)\??\.?\(/g)].map(
          ([, name]) => `${relative(ROOT, file)}:${line} calls ${name}`
        )
      )
    );
    expect(offenders).toEqual([]);
  });

  it('are found by the scan (it reads the shape it guards)', () => {
    const [updater] = updaterBodies(
      'setValue((current) => {\n  onChange?.(current);\n  return current;\n});'
    );
    expect(updater.body).toContain('onChange?.(current)');
  });
});
