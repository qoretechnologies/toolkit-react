// Copyright 2026 Qore Technologies, s.r.o.
import { ReqoreFonts, useReqoreTheme } from '@qoretechnologies/reqore';
import { useMemo } from 'react';
import { getCalmPanelSurface, useIsCalmForm } from '../form/engine/formAppearance';
import { IReqoreCustomTheme } from '@qoretechnologies/reqore/dist/constants/theme';
import { TReqoreDropdownItem } from '@qoretechnologies/reqore/dist/components/Dropdown/list';
import type React from 'react';
import { builtInTypeLabel, TTypeLabel } from '../../helpers/qorusTypeCatalogue';
import { sayTemplateTypesInWords } from '../../helpers/templateItems';
import { mapCompletionKindToIcon } from './helpers';
import { reqraftLabels } from '../../helpers/reqraftLabels';
import { COMPLETION_KIND_INTENTS } from './styling';

/*
 * One look for the two lists a field offers what can be written in, the same components for one consistent
 * experience: the completion list typing opens (`CompletionList`) and the list a field's
 * templates are browsed in (`TemplateBrowser`, kept apart because a large catalogue needs its hierarchy). Both
 * take their color, their rows' font, and their kinds' icons and chips from here, so they cannot drift.
 */

/** The lists' own color in the classic look: a dark purple. */
export const COMPLETION_LIST_THEME: IReqoreCustomTheme = { main: '#1e0d29' };

/**
 * The lists' own color in the look in force, for every list a field offers what can be written in: the completion
 * list, the template picker and browser, a rich-text field's and a number field's template lists. The classic look's
 * dark purple (`COMPLETION_LIST_THEME`); in the calm look the theme's panel surface, neutral - purple is for an AI or
 * a Qonsole action, and a list of values is neither. Its rows, its search box and the row under the pointer are
 * drawn from it, so none of them is purple either.
 */
export const useCompletionListTheme = (): IReqoreCustomTheme => {
  const calm = useIsCalmForm();
  const theme = useReqoreTheme();
  return useMemo(
    (): IReqoreCustomTheme =>
      calm ? { main: getCalmPanelSurface(theme) as IReqoreCustomTheme['main'] } : COMPLETION_LIST_THEME,
    [calm, theme]
  );
};

/** A row's text: reqore's mono stack, as what it writes. Module-scoped, so a memoized row keeps its reference. */
export const COMPLETION_ITEM_STYLE: React.CSSProperties = { fontFamily: ReqoreFonts.mono };

/** The LSP completion kinds a template is drawn as: a record's field, and any other template. */
export const FIELD_KIND = 5;
export const TEMPLATE_KIND = 6;

/** The LSP kind Qonsole draws its wizard items as: its chip keeps its purple in either look (a Qonsole action). */
const QONSOLE_SNIPPET_KIND = 15;

/**
 * The color a row's kind chip takes in the lists of values (`useCompletionListTheme`): its kind's in the classic look;
 * none in the calm one, where the chip's words already say what the row is - blue says only "a filter is on", and
 * purple only an AI or Qonsole action, so an assistant's own items keep theirs. A value's chip in the text it is written
 * in keeps its color either way: the template chips stay as they are.
 */
export const listKindIntent = <T extends string | undefined>(
  intent: T,
  calm: boolean,
  kind?: number
): T | undefined => (calm && kind !== QONSOLE_SNIPPET_KIND ? undefined : intent);

/**
 * A row's kind chip (Field, Variable, Function...), as the completion list draws it. Its words are the row's own
 * (`label`, a completion's `kindLabel`) or else the host's for the kind, read when it is drawn: never a copy of the
 * English taken when the module loaded.
 */
export const kindBadge = (kind: number | undefined, calm = false, label?: string) => {
  const words = label ?? (kind !== undefined ? reqraftLabels().editor.completionKinds[kind] : undefined);
  return words ?
      {
        label: words,
        minimal: true as const,
        size: 'small' as const,
        intent: listKindIntent(kind !== undefined ? COMPLETION_KIND_INTENTS[kind] : undefined, calm, kind),
      }
    : undefined;
};

/** The kind a template value is drawn as. */
export const templateKind = (value: unknown) =>
  typeof value === 'string' && value.startsWith('$record:') ? FIELD_KIND : TEMPLATE_KIND;

/**
 * A catalogue's rows drawn as the completion list draws its own: the kind's icon, its type said in words under its
 * name (`sayTemplateTypesInWords`, `typeLabel`, the built-in catalogue's unless the list is given the server's), its
 * text monospace, compact and borderless. A group (a row with members and no value of its own) keeps its icon and
 * its own badge. Members, the "+" that takes a record whole and the "?" that opens an example are kept as they are.
 */
export const styleTemplateItems = <T extends TReqoreDropdownItem>(
  items?: T[],
  typeLabel: TTypeLabel = builtInTypeLabel
): T[] | undefined => drawnAsCompletions(sayTemplateTypesInWords(items, typeLabel));

/** The completion list's look on a catalogue's rows and their members, their words already said. */
const drawnAsCompletions = <T extends TReqoreDropdownItem>(items?: T[]): T[] | undefined =>
  items?.map((item) => {
    const entry = item as T & {
      value?: unknown;
      items?: T[];
      style?: React.CSSProperties;
    };
    const isGroup =
      Array.isArray(entry.items) && entry.items.length > 0 && entry.value === undefined;
    const kind = isGroup ? undefined : templateKind(entry.value);
    return {
      ...entry,
      // the kind's icon, as the completion list draws it
      icon: kind !== undefined ? mapCompletionKindToIcon(kind) : (entry as { icon?: unknown }).icon,
      // a value is drawn as what it writes (the code font); a group's name and what it says are words
      style: isGroup ? entry.style : { ...COMPLETION_ITEM_STYLE, ...entry.style },
      compact: true,
      minimal: true,
      flat: true,
      // only a row with members carries `items`: Reqore draws a row whose `items` is empty as disabled
      ...(Array.isArray(entry.items) ? { items: drawnAsCompletions(entry.items) } : {}),
    } as T;
  });
