// Copyright 2026 Qore Technologies, s.r.o.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { findScrollContainer } from './revealRow';
import { IRowHosts } from './rowPlaces';

/*
 * A row the person is at work in stays where it is.
 *
 * The status boxes (Needs attention, Set, Optional) follow what a row holds: a field filled in belongs in Set. A row
 * that moved as it was typed in moved the page under the person: the first character typed into an optional field
 * took it out of Optional, and the rest of the form moved with it, as they wrote. So a row holding the focus stays in
 * the box it is shown in, whatever it holds now. The readiness line and the box headers count it by what it holds,
 * so they may be a step ahead of it for a moment.
 *
 * It moves when the person leaves it: the focus goes to another row, out of the form, or to nothing by a press
 * elsewhere. A pointer pressed at that moment is let go first, so its click lands where it was aimed, and what the
 * person went to stays where it was on the screen when they pressed it: the page is scrolled by what the move shifted
 * it. A layer opened from the row (a list to pick from, a dialog) is still the row; so is the focus going to nothing
 * with no press, as it does when the element holding it is taken away.
 *
 * Closing the row (Done, Escape) is leaving it: it moves at once, and the form follows it there. The focus the close
 * puts back on the row does not hold it again; a press on it, or opening it again, does.
 */

/** Where the person is: in one of the form's rows, in a layer over the page, or elsewhere. */
type TAt = { row: string } | 'layer' | 'elsewhere';

const NONE_HELD: string[] = [];

/** How long a press waits for its click before it is settled without one (a finger's click follows its lift late). */
const CLICK_WAIT_MS = 400;

/**
 * How long what the person went to is kept where it was on the screen while the form settles around it: a box drawn
 * for the row that moved, or the row they opened, may take its height in a later commit than the move.
 */
const ANCHOR_KEEP_MS = 600;

/** The person moving the page themselves, which ends keeping what they went to in place (typing in it does not). */
const OWN_SCROLL_EVENTS = ['wheel', 'touchmove'] as const;

/** The layer over the page a node is in (a popover, a drawer, a dialog), if any. */
const layerOf = (element: Element): Element | undefined => {
  const popover = element.closest('.reqore-popover-content');
  if (popover) return popover;
  const portal = element.closest('#reqore-portal');
  if (!portal) return undefined;
  let layer: Element = element;
  while (layer.parentElement && layer.parentElement !== portal) layer = layer.parentElement;
  return layer;
};

export interface IHeldRows {
  /** The rows held in the box they are shown in. */
  held: string[];
  /** The rows let go since the last call, which a move then follows without scrolling to them. */
  takeReleased: () => Set<string>;
  /** A row the person closed: it is let go, and the focus left on it does not hold it again. */
  closed: (name: string) => void;
  /** A row opened again: the person is at work in it once more. */
  opened: (name: string) => void;
}

export const useHeldRows = ({
  wrap,
  rowHosts,
  enabled,
}: {
  /** The form's own element: the rows are its rows, and a layer it is in is not one over it. */
  wrap: HTMLElement | null;
  rowHosts: IRowHosts;
  enabled: boolean;
}): IHeldRows => {
  const [held, setHeld] = useState<string[]>([]);
  // what the handlers read and write; the state is what the form is drawn with
  const heldRef = useRef(held);
  const released = useRef(new Set<string>());
  /** The rows the person closed and is not at work in again yet. */
  const closedRows = useRef(new Set<string>());
  /** What the person went to, and where it was on the screen before the rows they left moved. */
  const anchor = useRef<{ element: Element; top: number } | undefined>(undefined);

  useEffect(() => {
    if (!enabled || !wrap) return undefined;
    const view = wrap.ownerDocument;
    /** Where a node is. */
    const at = (node: Node | null | undefined): TAt => {
      const row = rowHosts.rowOf(node);
      if (row) return { row };
      const element = node instanceof Element ? node : node?.parentElement;
      const layer = element && !wrap.contains(element) ? layerOf(element) : undefined;
      // a layer the form is in is the form's page, not a layer over it
      return layer && !layer.contains(wrap) ? 'layer' : 'elsewhere';
    };
    /** Where the person was last: what the focus going to nothing leaves them at. */
    let last: TAt = 'elsewhere';
    /* The press the person made, and where what they pressed was on the screen as they pressed it: the click it ends
       in may move it (closing the row open above it) before the rows they left are moved. */
    let pressed: { at: TAt; target: EventTarget | null; top?: number } | undefined;
    let pointerDown = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let clickWait: ReturnType<typeof setTimeout> | undefined;

    const hold = (name: string) => {
      if (!heldRef.current.includes(name)) {
        heldRef.current = [...heldRef.current, name];
        setHeld(heldRef.current);
      }
    };
    /** Where the person is now, from the focus and the press that came with it. */
    const now = (): TAt => {
      const active = view.activeElement;
      if (active && active !== view.body && active !== view.documentElement) return at(active);
      if (pressed) return pressed.at;
      return last;
    };
    /** The row the person is at work in, if they are in one they have not closed. */
    const atWork = (where: TAt) =>
      typeof where === 'object' && !closedRows.current.has(where.row) ? where.row : undefined;
    const settle = () => {
      timer = undefined;
      const where = now();
      const press = pressed;
      pressed = undefined;
      last = where;
      if (where === 'layer') return;
      // a row closed and left is the person's to hold again
      closedRows.current.forEach((name) => {
        if (typeof where !== 'object' || where.row !== name) closedRows.current.delete(name);
      });
      const row = atWork(where);
      const keep = row ? [row] : [];
      const leaving = heldRef.current.filter((name) => !keep.includes(name));
      if (!leaving.length && keep.every((name) => heldRef.current.includes(name))) return;
      // what the person went to stays where it is: their row, else what has the focus, else what they pressed (a
      // row's node draws no box of its own, so it is measured by what it holds)
      const active = view.activeElement;
      const target =
        (typeof where === 'object' ? rowHosts.hostIfAny(where.row)?.firstElementChild : undefined) ??
        (active && active !== view.body ? active : undefined) ??
        (press?.target instanceof Element ? press.target : undefined);
      // where it was when it was pressed, if it is what was pressed: the place the person aimed at
      const pressedIt =
        !!press &&
        (typeof where === 'object' ?
          typeof press.at === 'object' && press.at.row === where.row
        : press.target === target);
      anchor.current =
        target?.isConnected ?
          {
            element: target,
            top: pressedIt && press?.top !== undefined ? press.top : target.getBoundingClientRect().top,
          }
        : undefined;
      leaving.forEach((name) => released.current.add(name));
      heldRef.current = keep;
      setHeld(keep);
    };
    /** Settles once the pointer is up and its click has landed, so nothing moves under a press. */
    const settleSoon = () => {
      if (pointerDown || clickWait) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(settle, 0);
    };
    const onFocusIn = (event: FocusEvent) => {
      const where = at(event.target as Node);
      const row = atWork(where);
      if (row) hold(row);
      if (heldRef.current.length) settleSoon();
      else last = where;
    };
    const onFocusOut = (event: FocusEvent) => {
      // to nothing: the focusin that would settle never comes
      if (!event.relatedTarget && heldRef.current.length) settleSoon();
    };
    const onPointerDown = (event: PointerEvent) => {
      pointerDown = true;
      const where = at(event.target as Node);
      const pressedNode =
        typeof where === 'object' ? rowHosts.hostIfAny(where.row)?.firstElementChild
        : event.target instanceof Element ? event.target
        : undefined;
      pressed = {
        at: where,
        target: event.target,
        // measured only while a row is held, the one time a press can move the rows around what it pressed
        top: heldRef.current.length ? pressedNode?.getBoundingClientRect().top : undefined,
      };
      // a row pressed is the row the person is at, before the press changes what it holds (a switch in it)
      if (typeof where === 'object') {
        closedRows.current.delete(where.row);
        hold(where.row);
      }
    };
    const afterClick = () => {
      if (clickWait) clearTimeout(clickWait);
      clickWait = undefined;
      view.removeEventListener('click', afterClick, true);
      if (heldRef.current.length) settleSoon();
      else pressed = undefined;
    };
    const onPointerUp = () => {
      if (!pointerDown) return;
      pointerDown = false;
      if (clickWait) clearTimeout(clickWait);
      view.addEventListener('click', afterClick, true);
      clickWait = setTimeout(afterClick, CLICK_WAIT_MS);
    };

    // capture: a row's control may stop a press from reaching the document
    view.addEventListener('focusin', onFocusIn, true);
    view.addEventListener('focusout', onFocusOut, true);
    view.addEventListener('pointerdown', onPointerDown, true);
    view.addEventListener('pointerup', onPointerUp, true);
    view.addEventListener('pointercancel', onPointerUp, true);
    return () => {
      view.removeEventListener('focusin', onFocusIn, true);
      view.removeEventListener('focusout', onFocusOut, true);
      view.removeEventListener('pointerdown', onPointerDown, true);
      view.removeEventListener('pointerup', onPointerUp, true);
      view.removeEventListener('pointercancel', onPointerUp, true);
      view.removeEventListener('click', afterClick, true);
      if (timer) clearTimeout(timer);
      if (clickWait) clearTimeout(clickWait);
    };
  }, [enabled, wrap, rowHosts]);

  // After the rows the person left have moved (the rows' places move them first, as children), what they went to is
  // put back where it was on the screen, and again each time the form changes size for a moment after (a box drawn
  // for the row that moved, the row they opened), until they scroll the page themselves.
  useLayoutEffect(() => {
    const kept = anchor.current;
    anchor.current = undefined;
    if (!kept?.element.isConnected) return undefined;
    const view = kept.element.ownerDocument;
    const putBack = () => {
      if (!kept.element.isConnected) return;
      const shift = kept.element.getBoundingClientRect().top - kept.top;
      if (Math.abs(shift) < 1) return;
      const container = findScrollContainer(kept.element as HTMLElement);
      if (container) container.scrollTop += shift;
      else view.defaultView?.scrollBy(0, shift);
    };
    putBack();
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(putBack);
    if (wrap) observer?.observe(wrap);
    // `stop` reads the timer only when it runs, after the timer below is set
    const stop = () => {
      observer?.disconnect();
      clearTimeout(timer);
      OWN_SCROLL_EVENTS.forEach((type) => view.removeEventListener(type, stop, true));
    };
    const timer = setTimeout(stop, ANCHOR_KEEP_MS);
    OWN_SCROLL_EVENTS.forEach((type) => view.addEventListener(type, stop, true));
    return stop;
  }, [held, wrap]);

  const takeReleased = useCallback(() => {
    const rows = released.current;
    released.current = new Set();
    return rows;
  }, []);
  // let go as it closes: not among the released, so the form follows it to where it goes
  const closed = useCallback((name: string) => {
    closedRows.current.add(name);
    if (!heldRef.current.includes(name)) return;
    heldRef.current = heldRef.current.filter((held) => held !== name);
    setHeld(heldRef.current);
  }, []);
  const opened = useCallback((name: string) => {
    closedRows.current.delete(name);
  }, []);

  return { held: enabled ? held : NONE_HELD, takeReleased, closed, opened };
};
