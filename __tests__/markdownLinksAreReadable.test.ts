// Copyright 2026 Qore Technologies, s.r.o.
/*
 * A link in a markdown text (a help dialog, a field's description, a code doc) is drawn in the theme's `info`, in a
 * shade that reads on the surface it is on (`getReadableLinkColor`). A theme whose `info` is a dark blue left a link
 * on a dark help dialog barely readable.
 */
import { IReqoreTheme } from '@qoretechnologies/reqore/dist/constants/theme';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  getReadableLinkColor,
  getThemeSurfaces,
  READABLE_TEXT,
} from '../src/helpers/readableColors';

const theme = (main: string, info: string) => ({ main, intents: { info } }) as unknown as IReqoreTheme;

const readsOn = (t: IReqoreTheme) =>
  Math.min(...getThemeSurfaces(t).map((surface) => contrastRatio(getReadableLinkColor(t), surface)));

describe('a markdown link', () => {
  it('reads on a dark theme whose info is a dark blue', () => {
    const dark = theme('#18181b', '#1d3b8b');
    expect(contrastRatio('#1d3b8b', '#18181b')).toBeLessThan(READABLE_TEXT);
    expect(readsOn(dark)).toBeGreaterThanOrEqual(READABLE_TEXT);
  });

  it('reads on a light theme, and keeps an info that already reads', () => {
    expect(readsOn(theme('#fafafa', '#7fb2ff'))).toBeGreaterThanOrEqual(READABLE_TEXT);
    expect(getReadableLinkColor(theme('#101014', '#8ab4ff'))).toBe('#8ab4ff');
  });

  it('is drawn in that color by every markdown view', () => {
    for (const file of [
      'src/components/Description/index.tsx',
      'src/components/form/fields/markdown/MarkdownView.tsx',
      'src/components/smartEditor/MarkdownDoc.tsx',
    ]) {
      const source = readFileSync(join(process.cwd(), file), 'utf8');
      expect(source, file).toContain('getReadableLinkColor(theme)');
      expect(source, file).not.toMatch(/intents\?\.info \?\?|color: 'info'/);
    }
  });
});
