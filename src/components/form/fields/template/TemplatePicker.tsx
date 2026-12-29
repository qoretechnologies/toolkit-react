// Copyright 2026 Qore Technologies, s.r.o.
import { reqraftLabels, useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { useTemplatePickerLabels } from '../../../../helpers/templateCatalogueContext';
import { ITemplatePickerLabels } from '../../../../helpers/templateListLabels';
import { rowTitle } from '../../../smartEditor/contextTitle';
import {
  ReqoreButton,
  ReqoreControlGroup,
  ReqoreInput,
  ReqoreMenu,
  ReqoreMenuItem,
  ReqoreP,
} from '@qoretechnologies/reqore';
import { TReqoreBadge } from '@qoretechnologies/reqore/dist/components/Button';
import { IReqoreIconName } from '@qoretechnologies/reqore/dist/types/icons';
import React, {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from 'react';
import { flushSync } from 'react-dom';
import { useCoarsePointer } from '../../../../hooks/useCoarsePointer';
import { TTypeLabel } from '../../../../helpers/qorusTypeCatalogue';
import {
  ITemplateNode,
  loadTemplateChildren,
  searchTemplateTree,
  templateNodeKindLabel,
  templateNodeById,
  templateNodeIntent,
  templateNodeFor,
  unbracedReference,
} from '../../../../helpers/templateTree';
import {
  COMPLETION_ITEM_STYLE,
  listKindIntent,
  useCompletionListTheme,
} from '../../../smartEditor/completionStyle';
import { useIsCalmForm } from '../../engine/formAppearance';
import { SMART_EDITOR_OVERLAY_EFFECT } from '../../../smartEditor/styling';
import { useTypeLabel } from '../../typeSentenceForm';
import {
  TMarkdownRenderer,
  useMarkdownRenderer,
} from '../../../Description/markdownRendererContext';
import { markdownToProse } from '../../../../helpers/markdownText';
import { TEMPLATE_ICON } from '../../../../helpers/templates';

/*
 * The one picker a field's templates are chosen in: a rich-text field's, a DPQL
 * field's and a template control's alike, at the caret or from a button. A catalogue is browsed level by level -
 * a Qog state, a record in it - with the way back above the rows ("Templates › Receive order › Customer"); a
 * search finds a template at any depth by its name, or by its reference as it is typed (`$data:receive_order.`),
 * and says where each one it finds is. A group is opened, and one that is a value too (a record) is also taken
 * whole ("Use"). A template that stands for a hash of any keys (`$dynamic:*`) has its key written. Nothing is
 * listed flat: a level is paged.
 */

/** How many rows a level shows before "Show more". */
export const TEMPLATE_PICKER_PAGE = 50;

/** How wide the picker is: as the completion list, and never wider than a phone's screen with its margins. */
export const TEMPLATE_PICKER_WIDTH = 'min(360px, calc(100vw - 32px))';

export interface ITemplatePickerProps {
  /** Its words in the host's language, over those of the fields where it is (`TemplateCatalogueProvider`). */
  labels?: Partial<ITemplatePickerLabels>;
  /** What can be chosen: the field's templates and fields (`templateTree`). */
  roots: ITemplateNode[];
  /** The group it opens at (`ITemplateNode.id`): the group of a chip being replaced, or one chosen while typing. */
  levelId?: string;
  /** What it opens with in its search box: a reference being typed where it was opened. */
  initialQuery?: string;
  /** The value already chosen (a chip being replaced): its row is the one the keyboard starts on. */
  selectedValue?: string;
  /**
   * A node was chosen. `written` is what is written for it where that is not its value: a template of any keys
   * with its key (`$dynamic:order.id`).
   */
  onPick: (node: ITemplateNode, written?: string) => void;
  /** Escape: put the picker away. */
  onClose?: () => void;
  /** Its search box takes the keyboard when it opens - from a button, where typing has nowhere else to go. */
  focusFilter?: boolean;
  /**
   * The keys that move through the rows are heard from the page while the focus is elsewhere - in the text the
   * picker was opened from, which keeps the caret: the arrows, Enter, Escape and Tab.
   */
  keysFromPage?: boolean;
  /**
   * With `keysFromPage`: the text the picker was opened from is empty, so its caret has nowhere to go - ← and
   * Backspace go back a level, → opens a group, as they do in the picker's own search box.
   */
  arrowsFromPage?: boolean;
  /**
   * With `keysFromPage`: told in the commit the picker starts hearing the page's keys. A picker is drawn some
   * commits after it is asked for (a popover opens once it is mounted); whoever opened it hears the keys until
   * then, and hands them on now (`useLspAutocomplete`'s `pickerHears`), so a key pressed in between is not lost.
   */
  onKeysHeard?: () => void;
  /**
   * Fills the surface it is drawn in (a dropdown's popover, as wide as its field within the popover's bounds)
   * instead of keeping its own width, which left the popover's far side empty.
   */
  fill?: boolean;
  /** The listbox's id, for the control that drives it (`aria-controls`). */
  id: string;
  /** How a type is named; the surrounding form's catalogue's when not given. */
  typeLabel?: TTypeLabel;
}

const kindIcon = (node: ITemplateNode, isGroup: boolean): IReqoreIconName =>
  isGroup ? 'FolderOpenLine'
  : node.kind === 'field' ? 'Database2Line'
  // one of the field's own choices, drawn as its chip is
  : node.kind === 'choice' ? 'ListCheck'
  : TEMPLATE_ICON;

// a group whose members have come and are none is no group: it opens on nothing
const isGroup = (node: ITemplateNode) =>
  !!node.children?.length || (!!node.loadChildren && !node.children);

/** Nothing can be done with it: no members to open, no value to take, nothing to write after it. */
/** What a host's refusal to give a group's members says: its words, never its code (`failed` for no words). */
const loadFailureReason = (error: unknown): string | undefined => {
  const said = (error as { desc?: unknown; message?: unknown } | undefined) ?? {};
  const text = typeof said.desc === 'string' ? said.desc : said.message;
  return typeof text === 'string' && text.trim() ? text.trim() : undefined;
};

const isDeadEnd = (node: ITemplateNode) =>
  !!node.disabled || (!isGroup(node) && !node.writesKey && !node.continues && !node.value);

/** The press is not a move out of the text the picker was opened from: the caret stays where the pick goes. */
const keepTheFocus = (event: React.MouseEvent) => event.preventDefault();

/**
 * A row's badges: what it is (State data, Context, Field...), where the rows shown are of more than one kind (the
 * same tag on every row says nothing a group's heading does not); a group's app, as its catalogue badges it (the app it
 * comes from, never a type). Never its type: that is said in words under its name
 * (`RowDescription`), and stays the value's to be matched by (`node.type`).
 */
const rowBadges = (node: ITemplateNode, calm: boolean, showKind = true): TReqoreBadge[] => {
  const kind = showKind ? templateNodeKindLabel(node.kind) : undefined;
  const app = !node.row?.value && typeof node.row?.badge === 'string' ? node.row.badge : undefined;
  return [
    ...(app ? [{ label: app, minimal: true, size: 'small' as const }] : []),
    ...(kind ?
      // what it is, in its chip's color (`TEMPLATE_INTENT_MEANINGS`); none in the calm look (`listKindIntent`)
      [
        {
          label: kind,
          minimal: true,
          size: 'small' as const,
          intent: listKindIntent(templateNodeIntent(node), calm),
        },
      ]
    : []),
  ] as TReqoreBadge[];
};

/**
 * What a row says under its name: where it is, when it is found by a search ("in Receive order › Customer"), and
 * what it is, in its own words, ending with what kind of value it is ("… · Whole number", never "int", and never a
 * chip) as the other lists end with it; where it comes from, as its host says, after that. A row
 * that says nothing else says its kind of value on a line of its own. Where it is and what it is are
 * drawn apart, so that a group's name is never read as a description of the row (each
 * state's data said "Receive order" as if it were what it is).
 */
const RowDescription = ({
  node,
  showWhere,
  renderMarkdown,
  typeLabel,
  technicalName,
}: {
  node: ITemplateNode;
  showWhere: boolean;
  /** The row leads with its readable name (`readableName`): its own word, in the code font, comes here instead. */
  technicalName?: string;
  renderMarkdown?: TMarkdownRenderer;
  typeLabel: TTypeLabel;
}) => {
  const editorWords = useReqraftLabels().editor;
  const where = showWhere && node.trail.length ? node.trail.join(' › ') : undefined;
  const typeWords = node.type ? typeLabel(node.type, node.baseType) : undefined;
  if (!where && !typeWords && !node.description && !node.source) {
    return null;
  }
  if (technicalName) {
    return (
      <span className='template-picker-row-description' style={{ display: 'block' }}>
        {where ?
          <span className='template-picker-row-where' style={{ display: 'block', opacity: 0.7 }}>
            {editorWords.inTrail(where)}
          </span>
        : null}
        <span className='template-picker-row-what' style={ROW_WHAT_STYLE}>
          <span className='template-picker-row-technical' style={COMPLETION_ITEM_STYLE}>
            {technicalName}
          </span>
          {typeWords ?
            <span className='template-picker-row-type' style={ROW_TYPE_STYLE}>
              {` · ${typeWords}`}
            </span>
          : null}
        </span>
        {node.source ?
          <span className='template-picker-row-source' style={{ display: 'block', opacity: 0.7 }}>
            {editorWords.fromSource(node.source)}
          </span>
        : null}
      </span>
    );
  }
  return (
    <span className='template-picker-row-description' style={{ display: 'block' }}>
      {where ?
        <span className='template-picker-row-where' style={{ display: 'block', opacity: 0.7 }}>
          {editorWords.inTrail(where)}
        </span>
      : null}
      {node.description ?
        <span className='template-picker-row-what' style={ROW_WHAT_STYLE}>
          {/* prose, written in markdown: drawn by the host's renderer, as a row is a compact container; else its words */}
          {renderMarkdown ?
            renderMarkdown({ value: node.description, compact: true })
          : markdownToProse(node.description)}
          {/* its type, at the end of what it says, as the other lists say it: a line of its own made every row a
              line taller, and a picker showed a row fewer */}
          {typeWords ?
            <span className='template-picker-row-type' style={ROW_TYPE_STYLE}>
              {` · ${typeWords}`}
            </span>
          : null}
        </span>
      : null}
      {node.source ?
        <span className='template-picker-row-source' style={{ display: 'block', opacity: 0.7 }}>
          {editorWords.fromSource(node.source)}
        </span>
      : null}
      {typeWords && !node.description ?
        <span className='template-picker-row-type' style={{ display: 'block', opacity: 0.7 }}>
          {typeWords}
        </span>
      : null}
    </span>
  );
};

/** A word a field is named by in code (`pos`, `order_id`, `customer.name`): no spaces, nothing but name characters. */
const isIdentifier = (text: string) => /^[\w$.:-]+$/.test(text);

/**
 * The readable name a row leads with, where its label is a word from code and what it says of itself is a short name
 * ("Position", "Delivery date") rather than a sentence: the reader looks for the name, and the word follows it. A
 * group, a label that is already words, or a description that is prose keeps the row as it is.
 */
export const readableName = (node: ITemplateNode, group: boolean): string | undefined => {
  const said = node.description?.trim();
  // a field's own choice is called by its name; what it says is said under it
  if (group || node.kind === 'choice' || !said || !isIdentifier(node.label) || said === node.label) return undefined;
  const shortName =
    said.length <= 40 && said.split(/\s+/).length <= 5 && !/[.!?:;]$/.test(said) && !/[`*_[\]]/.test(said);
  return shortName ? said : undefined;
};

/**
 * "Use" beside a group's ">": set apart from the ">" that opens the group by a divider,
 * and saying on hover that it takes the group whole.
 */
export const USE_WHOLE_STYLE: React.CSSProperties = {
  borderLeft: '1px solid color-mix(in srgb, currentColor 35%, transparent)',
  marginLeft: 4,
};

/** What "Use" beside a group says on hover. */
export const useWholeSays = (label: string) => reqraftLabels().templateBrowser.useWhole(label);

/** A value's type at the end of what its row says: quieter than the words before it. */
const ROW_TYPE_STYLE: React.CSSProperties = { opacity: 0.7 };

/** What a row says it is: up to three lines, wrapped, never past the row (the reqraft row rule). */
const ROW_WHAT_STYLE: React.CSSProperties = {
  display: '-webkit-box',
  WebkitLineClamp: 3,
  WebkitBoxOrient: 'vertical',
  overflow: 'hidden',
  whiteSpace: 'normal',
  overflowWrap: 'anywhere',
};

/** The ids of the groups from the top to `node`, `node` included: the levels opened to show its members. */
const levelsTo = (roots: ITemplateNode[], levelId?: string): string[] => {
  /* A lone group that is a value of its own (a Qog state's data taken whole) is opened, as a lone group is
     (`templateTree`): its members are what there is to choose from, and up from them is the group, to take whole. */
  const node =
    templateNodeById(roots, levelId) ??
    (levelId === undefined && roots.length === 1 && isGroup(roots[0]) ? roots[0] : undefined);
  return node ? [...node.trailIds, node.id] : [];
};

/** The most the picker's list is drawn at before it scrolls: a whole row more where that shows every row. */
export const TEMPLATE_PICKER_LIST_CAP = 300;

/**
 * The height a template picker's list is drawn at: all of it where it is no more than a row past the cap, else
 * the end of the last row the cap holds whole. Either way no row is cut through: the list shows whole rows, and a
 * scroll brings the others.
 */
export const wholeRowsHeight = (list: HTMLElement, cap = TEMPLATE_PICKER_LIST_CAP): number => {
  const top = list.getBoundingClientRect().top - list.scrollTop;
  const rows = Array.from(list.querySelectorAll<HTMLElement>('[role="option"], .template-picker-empty')).map(
    (row) => {
      const box = row.getBoundingClientRect();
      return { bottom: box.bottom - top, height: box.height };
    }
  );
  const all = list.scrollHeight;
  if (!rows.length || all <= cap) return cap;
  const tallest = Math.max(...rows.map((row) => row.height));
  if (all <= cap + tallest) return Math.ceil(all);
  // a row is whole where it ends within the cap, to the half pixel a row's measure rounds to; the next row starts
  // where it ends, so the list ends there too (the list's own padding is under its last row, which is scrolled to)
  const whole = rows.filter((row) => row.bottom <= cap + 0.5);
  return whole.length ? Math.round(whole[whole.length - 1].bottom) : cap;
};

export const TemplatePicker = memo(
  ({
    roots,
    levelId,
    initialQuery,
    selectedValue,
    onPick,
    onClose,
    focusFilter,
    keysFromPage,
    arrowsFromPage,
    onKeysHeard,
    fill,
    id,
    typeLabel: givenTypeLabel,
    labels,
  }: ITemplatePickerProps) => {
    const browserWords = useReqraftLabels().templateBrowser;
    // the list's own color in the look in force: neutral in the calm one (`useCompletionListTheme`)
    const listTheme = useCompletionListTheme();
    const calm = useIsCalmForm();
    const coarse = useCoarsePointer();
    const formTypeLabel = useTypeLabel();
    const typeLabel = givenTypeLabel ?? formTypeLabel;
    const pickerWords = useReqraftLabels().templatePicker;
    const hostLabels = useTemplatePickerLabels();
    const words = useMemo(
      () => ({ ...pickerWords, ...hostLabels, ...labels }),
      [pickerWords, hostLabels, labels]
    );
    const renderMarkdown = useMarkdownRenderer();
    const rootRef = useRef<HTMLDivElement>(null);
    // a host's members come when they are asked for: the rows are drawn again when they have come
    const [, membersCame] = useReducer((count: number) => count + 1, 0);
    const [loading, setLoading] = useState<string | null>(null);
    // the group whose members could not be loaded, and why: said where they would be, with Try again
    const [loadFailure, setLoadFailure] = useState<{ node: ITemplateNode; reason?: string } | null>(
      null
    );
    const [loadAttempt, retryLoad] = useReducer((count: number) => count + 1, 0);
    const openedByClickRef = useRef<string | null>(null);
    const [levels, setLevels] = useState<string[]>(() => levelsTo(roots, levelId));
    const [query, setQuery] = useState(initialQuery ?? '');
    const [everywhere, setEverywhere] = useState(false);
    const [shown, setShown] = useState(TEMPLATE_PICKER_PAGE);
    const [focused, setFocused] = useState(0);
    const [keyFor, setKeyFor] = useState<ITemplateNode | null>(null);
    const [keyText, setKeyText] = useState('');
    // the key's box, which takes the keyboard in the event that shows it (`pick`)
    const keyBoxRef = useRef<HTMLDivElement>(null);

    /* Opened at another group (a chip of another state replaced): that group. The same picker given more of the
       field's templates as they come (its catalogue, its language server's completions) stays where it is browsed
       to, the row it is on still the row it is on: put back at the top, the keys pressed while they came went to
       other rows than the ones the user saw. */
    const levelIdRef = useRef(levelId);
    useEffect(() => {
      setLevels((current) => {
        const sameOpening = levelIdRef.current === levelId;
        levelIdRef.current = levelId;
        const opening = levelsTo(roots, levelId);
        // the group it was opened at, come only now, is opened
        return (
            sameOpening &&
              current.every((id) => !!templateNodeById(roots, id)) &&
              (current.length > 0 || !opening.length)
          ) ?
            current
          : opening;
      });
    }, [roots, levelId]);

    const level = levels.length ? templateNodeById(roots, levels[levels.length - 1]) : undefined;

    // a group whose members its host gives only when asked: asked for, once, when it is opened
    useEffect(() => {
      if (!level || level.children || !level.loadChildren) return undefined;
      let current = true;
      setLoading(level.id);
      setLoadFailure(null);
      loadTemplateChildren(level)
        .then(
          (members) => {
            /* Nothing in it after all: it is not opened on nothing. Its row is what it is now (`isGroup`), and a
               value it has is what the click that opened it was for. */
            if (current && !members.length) {
              setLevels((opened) => opened.filter((id) => id !== level.id));
              // a lone group opens by itself: nothing is taken but by a click
              if (level.value && openedByClickRef.current === level.id) onPick(level);
            }
          },
          (error: unknown) => {
            if (current) setLoadFailure({ node: level, reason: loadFailureReason(error) });
          }
        )
        .finally(() => {
          if (current) {
            setLoading(null);
            membersCame();
          }
        });
      return () => {
        current = false;
      };
    }, [level, onPick, loadAttempt]);

    /* A reference typed into a group whose members come only when asked (`$data:lookup_customer.`): its members
       are asked for, so that the search can go into them. */
    useEffect(() => {
      const wanted =
        /^[$@]/.test(query.trim()) ? unbracedReference(query.trim()).toLowerCase() : '';
      if (!wanted) return undefined;
      const waiting: ITemplateNode[] = [];
      const walk = (nodes: ITemplateNode[] | undefined) => {
        for (const node of nodes ?? []) {
          const reference = node.reference?.toLowerCase();
          if (reference && !wanted.startsWith(`${reference}.`)) continue;
          if (!node.children && node.loadChildren) waiting.push(node);
          walk(node.children);
        }
      };
      walk(roots);
      if (!waiting.length) return undefined;
      let current = true;
      setLoadFailure(null);
      void Promise.all(
        waiting.map((node) =>
          loadTemplateChildren(node).catch((error: unknown) => {
            if (current) setLoadFailure({ node, reason: loadFailureReason(error) });
            return [];
          })
        )
      ).then(() => {
        if (current) membersCame();
      });
      return () => {
        current = false;
      };
    }, [query, roots, loadAttempt]);

    const rows = useMemo(
      () =>
        query.trim() ?
          searchTemplateTree(roots, query, everywhere ? undefined : level)
        : level ? (level.children ?? [])
        : roots,
      // `membersCame`: a group's members, once they have come, are its members
      [roots, query, everywhere, level, level?.children]
    );
    const visible = rows.slice(0, shown);
    /* the kind tag on a row only where the rows shown are of more than one kind; the field's own choices, listed
       first, are not one: they carry no tag, and the values after them look as they do with no choices */
    const mixedKinds = new Set(visible.filter((node) => node.kind !== 'choice').map((node) => node.kind)).size > 1;

    /* a new level or search starts at its top, or at the value already chosen - in the commit that draws it, before
       the page's keys are heard (below): a passive effect ran after the keys heard on the picker's first commit, and
       put the keyboard's row back at the top under an arrow already pressed */
    useLayoutEffect(() => {
      setShown(TEMPLATE_PICKER_PAGE);
      const chosen = selectedValue ? templateNodeFor(visible, selectedValue) : undefined;
      const at = chosen ? visible.indexOf(chosen) : -1;
      setFocused(at >= 0 ? at : 0);
    }, [levels, query, everywhere]);

    const open = useCallback((node: ITemplateNode) => {
      openedByClickRef.current = node.id;
      setLevels([...node.trailIds, node.id]);
      setQuery('');
      setEverywhere(false);
      setKeyFor(null);
    }, []);

    const up = useCallback(() => {
      setLevels((current) => current.slice(0, -1));
      setQuery('');
      setKeyFor(null);
    }, []);

    const askForKey = useCallback((node: ITemplateNode) => {
      // drawn now, in the event that asked for it, so that its box takes the keyboard in it too
      flushSync(() => {
        setKeyFor(node);
        setKeyText('');
      });
      keyBoxRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    }, []);

    const pick = useCallback(
      (node: ITemplateNode) => {
        if (isDeadEnd(node)) return;
        if (node.writesKey) {
          askForKey(node);
          return;
        }
        onPick(node);
      },
      [onPick, askForKey]
    );

    /** A row taken: a group is opened, anything else chosen. */
    const take = useCallback(
      (node: ITemplateNode) => (isGroup(node) ? open(node) : pick(node)),
      [open, pick]
    );

    const writeKey = useCallback(() => {
      const key = keyText.trim();
      if (!keyFor || !key) return;
      // after the context's `:` (`$dynamic:*` → `$dynamic:order.id`; `$rest:` → `$rest:system/status`)
      onPick(keyFor, `${keyFor.value?.replace(/\*$/, '') ?? keyFor.reference ?? ''}${key}`);
    }, [keyFor, keyText, onPick]);

    /** The keys the rows are moved through with, wherever they are heard. Returns whether the key was taken. */
    const handleKey = useCallback(
      (event: KeyboardEvent | React.KeyboardEvent, fromText: boolean): boolean => {
        // from a text whose caret has somewhere to go, the arrows and Backspace are the text's
        const fromPage = fromText && !arrowsFromPage;
        const inSearchBox = (event.target as HTMLElement)?.tagName === 'INPUT';
        const count = visible.length + (rows.length > shown ? 1 : 0);
        switch (event.key) {
          case 'ArrowDown':
            setFocused((at) => Math.min(at + 1, Math.max(0, count - 1)));
            return true;
          case 'ArrowUp':
            setFocused((at) => Math.max(at - 1, 0));
            return true;
          case 'Enter': {
            if (focused === visible.length && rows.length > shown) {
              setShown((current) => current + TEMPLATE_PICKER_PAGE);
              return true;
            }
            const node = visible[focused];
            if (node) take(node);
            return true;
          }
          case 'ArrowRight': {
            // in the text or the search box, the arrow moves the caret, unless the search box is at its end
            if (
              fromPage ||
              (inSearchBox && (event.target as HTMLInputElement).selectionStart < query.length)
            ) {
              return false;
            }
            const node = visible[focused];
            if (node && isGroup(node)) {
              open(node);
              return true;
            }
            return false;
          }
          case 'ArrowLeft':
          case 'Backspace':
            if (fromPage || query || !levels.length) return false;
            up();
            return true;
          case 'Escape':
            if (keyFor) {
              setKeyFor(null);
              return true;
            }
            onClose?.();
            return true;
          case 'Tab': {
            /* From the text it was opened in, Tab takes the row the keyboard is on, as Enter does (a code editor's
               key): the text keeps the focus (Tab used to leave the half-typed reference as it
               was). From its own search box the focus moves on, and nothing is chosen. */
            if (fromText && !keyFor) {
              const node = visible[focused];
              if (node) {
                take(node);
                return true;
              }
            }
            onClose?.();
            return false;
          }
          default:
            return false;
        }
      },
      [
        visible,
        rows.length,
        shown,
        focused,
        take,
        open,
        up,
        query,
        levels.length,
        keyFor,
        onClose,
        arrowsFromPage,
      ]
    );

    // heard from the page while the text the picker was opened from keeps the focus
    const handleKeyRef = useRef(handleKey);
    handleKeyRef.current = handleKey;
    const onKeysHeardRef = useRef(onKeysHeard);
    onKeysHeardRef.current = onKeysHeard;
    /* Heard from the commit that draws the picker, not after it is painted: a passive effect left a window in which
       the rows were on the page and a key was not heard - an Escape pressed then left the picker open. Before that
       commit, whoever opened the picker hears its keys and hands them on now (`onKeysHeard`; CI, DpqlEditor › An
       Emptied Field Opens The Picker). */
    useLayoutEffect(() => {
      if (!keysFromPage) return undefined;
      const listener = (event: KeyboardEvent) => {
        // a key in the picker itself (its search box) is the picker's own
        if (rootRef.current?.contains(event.target as Node)) return;
        const keys = ['ArrowDown', 'ArrowUp', 'Enter', 'Escape', 'Tab'];
        if (arrowsFromPage) keys.push('ArrowLeft', 'ArrowRight', 'Backspace');
        if (!keys.includes(event.key)) return;
        if (handleKeyRef.current(event, true)) {
          event.preventDefault();
          event.stopPropagation();
        }
      };
      document.addEventListener('keydown', listener, true);
      // heard from now on: whoever opened the picker hands on what it heard until now
      onKeysHeardRef.current?.();
      return () => document.removeEventListener('keydown', listener, true);
    }, [keysFromPage, arrowsFromPage]);

    const crumbs = useMemo(
      () => levels.map((levelId) => templateNodeById(roots, levelId)).filter(Boolean),
      [levels, roots]
    );
    // on a phone the way back says only where it is and the group above it
    const crumbsShown = coarse && crumbs.length > 2 ? crumbs.slice(-1) : crumbs;
    const crumbsHidden = crumbs.length - crumbsShown.length;
    const isReference = /^[$@]/.test(query.trim());
    // a context as it is written, its key after its `:`: not `$dynamic:*`, which is all of it
    const keyName = keyFor?.catalogue ? (keyFor.reference ?? keyFor.label) : keyFor?.label;
    // where it would be listed: at its own level, or a search that goes into it
    const shownFailure =
      loadFailure && (level?.id === loadFailure.node.id || isReference) ? loadFailure : null;
    const optionId = (index: number) => `${id}-option-${index}`;

    /* The list's height ends at a row's end, never through a row (the last row was drawn cut
       through its description). Measured after every draw, as a row's height follows what it says. */
    const [listHeight, setListHeight] = useState(TEMPLATE_PICKER_LIST_CAP);
    useLayoutEffect(() => {
      const list = rootRef.current?.querySelector<HTMLElement>('.template-picker-list');
      if (!list) return;
      const height = wholeRowsHeight(list);
      setListHeight((was) => (was === height ? was : height));
    });

    return (
      <div
        ref={rootRef}
        className='template-picker'
        // the list's own color under all of it - its way back and search box too: the popover it opens in is
        // transparent, so without it the page shows through around the rows
        style={{
          width: fill ? '100%' : TEMPLATE_PICKER_WIDTH,
          maxWidth: '100%',
          background: listTheme.main as string,
          borderRadius: 6,
        }}
        onKeyDown={(event) => {
          if (keyFor && (event.target as HTMLElement)?.tagName === 'INPUT') return;
          if (handleKey(event, false)) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
        // a press anywhere in the picker but its search box leaves the focus where it was: in the text
        onMouseDown={(event) => {
          if (keysFromPage && (event.target as HTMLElement)?.tagName !== 'INPUT')
            keepTheFocus(event);
        }}
      >
        <ReqoreControlGroup vertical fluid size='small' customTheme={listTheme}>
          {/* where you are, once a group is open: at the top it would only say "Values", which the search box says */}
          {levels.length ?
          <ReqoreControlGroup
            fluid
            wrap
            size='small'
            className='template-picker-crumbs'
            role='navigation'
            aria-label={browserWords.whereYouAre}
          >
            {levels.length ?
              <ReqoreButton
                className='template-picker-back'
                icon='ArrowLeftSLine'
                fixed
                compact
                minimal
                flat
                aria-label={browserWords.back}
                tooltip={coarse ? undefined : browserWords.back}
                onClick={up}
              />
            : null}
            <ReqoreButton
              className='template-picker-crumb'
              compact
              minimal
              flat
              fixed
              active={!levels.length}
              onClick={() => {
                setLevels([]);
                setQuery('');
              }}
            >
              {browserWords.templates}
            </ReqoreButton>
            {crumbsHidden ?
              <ReqoreButton
                compact
                minimal
                flat
                fixed
                readOnly
                className='template-picker-crumb-hidden'
              >
                › …
              </ReqoreButton>
            : null}
            {crumbsShown.map((crumb) => (
              <ReqoreButton
                key={crumb.id}
                className='template-picker-crumb'
                compact
                minimal
                flat
                fixed
                active={crumb.id === levels[levels.length - 1]}
                onClick={() => {
                  setLevels(levels.slice(0, levels.indexOf(crumb.id) + 1));
                  setQuery('');
                }}
              >
                {`› ${crumb.label}`}
              </ReqoreButton>
            ))}
          </ReqoreControlGroup>
          : null}
          <ReqoreInput
            className='template-picker-search'
            icon='SearchLine'
            placeholder={level ? browserWords.searchIn(level.label) : browserWords.searchTemplates}
            aria-label={level ? browserWords.searchIn(level.label) : browserWords.searchTemplates}
            aria-controls={id}
            aria-activedescendant={visible.length ? optionId(focused) : undefined}
            value={query}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setQuery(event.target.value)}
            onClearClick={query ? () => setQuery('') : undefined}
            // not on a touch screen: its keyboard would come up over the rows a finger is there to tap
            focusRules={focusFilter && !coarse ? { type: 'auto' } : undefined}
            minimal
            fluid
          />
          {level && query.trim() && !isReference ?
            <ReqoreButton
              className='template-picker-scope'
              compact
              minimal
              flat
              icon={everywhere ? 'FolderOpenLine' : 'GlobalLine'}
              onClick={() => setEverywhere((current) => !current)}
            >
              {everywhere ? browserWords.onlyIn(level.label) : browserWords.searchEverywhere}
            </ReqoreButton>
          : null}
        </ReqoreControlGroup>
        {keyFor ?
          <ReqoreControlGroup
            vertical
            fluid
            size='small'
            className='template-picker-key'
            ref={keyBoxRef}
          >
            <ReqoreP size='small'>
              {
                // a context whose argument has a format of its own says it (`$rest:` <URI path>[.<key>...])
                keyFor.catalogue?.arg_format && !keyFor.catalogue.free_form_keys ?
                  browserWords.keyReads(keyName, keyFor.catalogue.arg_format)
                : browserWords.keyFree(keyName)
              }
            </ReqoreP>
            <ReqoreControlGroup fluid size='small'>
              <ReqoreInput
                className='template-picker-key-input'
                aria-label={browserWords.keyIn(keyName)}
                placeholder={
                  keyFor.catalogue?.arg_format && !keyFor.catalogue.free_form_keys ? '' : 'order.id'
                }
                value={keyText}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  setKeyText(event.target.value)
                }
                onKeyDown={(event: React.KeyboardEvent) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    writeKey();
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    setKeyFor(null);
                  }
                }}
                fluid
              />
              <ReqoreButton
                fixed
                compact
                intent='info'
                disabled={!keyText.trim()}
                onClick={writeKey}
              >
                {browserWords.use}
              </ReqoreButton>
            </ReqoreControlGroup>
          </ReqoreControlGroup>
        : null}
        {shownFailure ?
          <ReqoreControlGroup
            vertical
            fluid
            size='small'
            className='template-picker-load-failed'
            style={{ padding: 8 }}
          >
            <ReqoreP size='small' role='alert'>
              {browserWords.loadFailed(shownFailure.node.label, shownFailure.reason)}
            </ReqoreP>
            <ReqoreButton
              className='template-picker-retry'
              icon='RefreshLine'
              compact
              fixed
              onClick={() => {
                setLoadFailure(null);
                retryLoad();
              }}
            >
              {browserWords.retry}
            </ReqoreButton>
          </ReqoreControlGroup>
        : null}
        <ReqoreMenu
          id={id}
          role='listbox'
          aria-label={level ? level.label : browserWords.templates}
          className='template-picker-list'
          rounded
          flat
          maxHeight={`${listHeight}px`}
          width='100%'
          effect={SMART_EDITOR_OVERLAY_EFFECT}
          customTheme={listTheme}
        >
          {!visible.length && !shownFailure ?
            <ReqoreMenuItem
              icon={loading ? 'LoaderLine' : 'InformationLine'}
              label={
                loading ? browserWords.loading
                : query.trim() ?
                  browserWords.noMatch(query.trim())
                : browserWords.nothingHere
              }
              className='template-picker-empty'
              disabled
              compact
              style={{ opacity: 1, cursor: 'default' }}
            />
          : null}
          {visible.map((node, index) => {
            const group = isGroup(node);
            // a field named by a word ("pos") with a short name of its own ("Position"): the name leads, the word second
            const name = readableName(node, group);
            return (
              <ReqoreMenuItem
                key={node.id}
                id={optionId(index)}
                role='option'
                aria-selected={index === focused}
                className={`template-picker-row${group ? ' template-picker-group' : ''}`}
                data-value={node.value}
                data-label={node.label}
                icon={kindIcon(node, group)}
                leftIconProps={
                  node.row?.metadata?.image ?
                    { image: node.row.metadata.image as string }
                  : undefined
                }
                // a context that needs a value after it says so (`$foreach:…`)
                label={
                  (name ?? (node.kind === 'context' ? rowTitle(node.label) : node.label)) as string
                }
                description={
                  <RowDescription
                    node={node}
                    technicalName={name ? node.label : undefined}
                    showWhere={!!query.trim()}
                    renderMarkdown={renderMarkdown}
                    typeLabel={typeLabel}
                  />
                }
                badge={rowBadges(node, calm, mixedKinds) as any}
                /* a group opens; a context only the server knows goes on into what is in it as it is typed. One whose
                   catalogue lists nothing in it is no submenu: what follows it is written (`$rest:`) */
                rightIcon={group || (node.continues && !node.catalogue) ? 'ArrowRightSLine' : undefined}
                selected={index === focused}
                active={index === focused}
                disabled={isDeadEnd(node)}
                scrollIntoView={index === focused}
                minimal
                compact
                wrap
                onMouseDown={keysFromPage ? keepTheFocus : undefined}
                onClick={() => take(node)}
                rightAction={
                  node.offersKey ?
                    ({
                      label: words.writeKey,
                      className: 'template-picker-key-action',
                      'aria-label': `${words.writeKey} ${node.reference ?? node.label}`,
                      tooltip: coarse ? undefined : words.writeKeyTooltip(node.reference ?? node.label),
                      compact: true,
                      onMouseDown: keysFromPage ? keepTheFocus : undefined,
                      onClick: () => askForKey(node),
                      style: {
                        ...USE_WHOLE_STYLE,
                        ...(coarse ? { minWidth: 44, minHeight: 44 } : {}),
                      },
                    } as any)
                  : (group || node.continues) && node.takesWhole ?
                    ({
                      label: browserWords.use,
                      className: 'template-picker-use',
                      'aria-label': browserWords.useNamed(node.label),
                      tooltip: coarse ? undefined : useWholeSays(node.label),
                      compact: true,
                      onMouseDown: keysFromPage ? keepTheFocus : undefined,
                      // the whole of it: its value, not gone on into
                      onClick: () => onPick(node, node.value),
                      style: {
                        ...USE_WHOLE_STYLE,
                        ...(coarse ? { minWidth: 44, minHeight: 44 } : {}),
                      },
                    } as any)
                  : undefined
                }
                /* a template is drawn as what it writes (the code font); a group's name, a choice and what they say
                   are words */
                style={{
                  ...(group || name || node.kind === 'choice' ? {} : COMPLETION_ITEM_STYLE),
                  ...(coarse ? { minHeight: 44 } : {}),
                }}
              />
            );
          })}
          {rows.length > shown ?
            <ReqoreMenuItem
              id={optionId(visible.length)}
              role='option'
              aria-selected={focused === visible.length}
              selected={focused === visible.length}
              className='template-picker-more'
              icon='MoreLine'
              label={browserWords.showMore(
                Math.min(TEMPLATE_PICKER_PAGE, rows.length - shown),
                rows.length - shown
              )}
              compact
              minimal
              onMouseDown={keysFromPage ? keepTheFocus : undefined}
              onClick={() => setShown((current) => current + TEMPLATE_PICKER_PAGE)}
            />
          : null}
        </ReqoreMenu>
      </div>
    );
  }
);
TemplatePicker.displayName = 'TemplatePicker';
