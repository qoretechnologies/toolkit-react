// Copyright 2026 Qore Technologies, s.r.o.
import { NARROW_CONTAINER_BREAKPOINT_PX } from '@qoretechnologies/reqore';
import type { IReqoreButtonProps } from '@qoretechnologies/reqore/dist/components/Button';
import {
  CONTROL_TEXT_FROM_SIZE,
  ICON_FROM_SIZE,
  PADDING_FROM_SIZE,
} from '@qoretechnologies/reqore/dist/constants/sizes';
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import styled, { css } from 'styled-components';
import { ISelectFormFieldItem, SelectFormField } from '../select/Select';

type TControlSize = NonNullable<IReqoreButtonProps['size']>;

/**
 * Container width (px) at which an open-type field places its type selector
 * beside the editor on one row. Below this width (phones, narrow drawers, tight
 * multi-column cards) the selector stacks above the editor so the field is never
 * squeezed. Matches Reqore's `NARROW_CONTAINER_BREAKPOINT_PX` (480px).
 */
export const OPEN_TYPE_INLINE_BREAKPOINT_PX = NARROW_CONTAINER_BREAKPOINT_PX;

const DISPLAY_CONTENTS_STYLE: React.CSSProperties = { display: 'contents' };
const INLINE_CONTAINER_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'row',
  alignItems: 'flex-start',
  gap: 5,
  width: '100%',
  minWidth: 0,
};
const STACKED_CONTAINER_STYLE: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'stretch',
  gap: 5,
  width: '100%',
  minWidth: 0,
};
const INLINE_EDITOR_SLOT_STYLE: React.CSSProperties = {
  flex: '1 1 0%',
  minWidth: 0,
};
const STACKED_EDITOR_SLOT_STYLE: React.CSSProperties = {
  width: '100%',
  minWidth: 0,
};
const TRAILING_SLOT_STYLE: React.CSSProperties = {
  flex: '0 0 auto',
  display: 'flex',
  alignItems: 'center',
};

/**
 * Returns the longest selectable label in `items`, used to give every open-type
 * selector in a wide form the exact same width so editors align on one left edge
 * and nothing jumps when the user switches types.
 */
export const longestChoiceLabel = (
  items: readonly { display_name?: string; name?: unknown }[] | undefined,
  fallback?: string
): string => {
  let longest = fallback ?? '';
  for (const item of items ?? []) {
    const label = item.display_name || (typeof item.name === 'string' ? item.name : '');
    if (label.length > longest.length) {
      longest = label;
    }
  }
  return longest;
};

const readContentWidth = (node: HTMLElement): number => {
  const cs = typeof getComputedStyle === 'function' ? getComputedStyle(node) : undefined;
  const padX = cs ? (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0) : 0;
  return Math.max(0, node.clientWidth - padX);
};

/* Uses a CSS pseudo-element (`::after { content: attr(data-sizer) }`) rather than
   a hidden text node so the longest choice never leaks into `textContent`,
   `screen.getByText`, or the accessibility tree while still measuring in the live
   font with zero flash or JS canvas dependency. */
const StyledOpenTypePickerSlot = styled.div<{ $inline: boolean; $size: TControlSize }>`
  ${({ $inline, $size }) => {
    if (!$inline) {
      return css`
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 5px;
        width: 100%;
        min-width: 0;
      `;
    }
    const fontSize = CONTROL_TEXT_FROM_SIZE[$size] ?? CONTROL_TEXT_FROM_SIZE.normal;
    const icon = ICON_FROM_SIZE[$size] ?? ICON_FROM_SIZE.normal;
    const pad = PADDING_FROM_SIZE[$size] ?? PADDING_FROM_SIZE.normal;
    // Left caret icon + left/right compact button padding + spacer + 2px border + breathing room
    const padLeft = icon + pad + 10;
    const padRight = pad + 10;
    return css`
      flex: 0 0 auto;
      display: inline-grid;
      align-items: start;
      & > * {
        grid-area: 1 / 1;
        width: 100%;
      }
      &::after {
        content: attr(data-sizer);
        grid-area: 1 / 1;
        height: 0;
        overflow: hidden;
        visibility: hidden;
        pointer-events: none;
        white-space: nowrap;
        font-family: inherit;
        font-weight: 570;
        font-size: ${fontSize}px;
        padding-left: ${padLeft}px;
        padding-right: ${padRight}px;
        box-sizing: border-box;
      }
    `;
  }}
`;

export interface IOpenTypeFieldLayoutProps {
  /** Whether the open-type selector is rendered for this field. */
  showPicker: boolean;
  /** Choices offered by the type selector. */
  items: ISelectFormFieldItem[];
  /** Currently selected type value. */
  value?: string;
  /** Readable label for the current value when outside `items` (e.g. `number`, `richtext`). */
  valueLabel?: string;
  /** Control size matching the adjacent field (`small` in compact rows, `normal` in classic). */
  size?: TControlSize;
  /** Forwarded to `SelectFormField` when standalone `AutoFormField` sets `minimal`. */
  minimal?: boolean;
  /** Disables the type selector when the field is read-only or dependency-locked. */
  disabled?: boolean;
  /** Trailing controls (such as standalone `TemplateField`'s `⋮` menu). */
  pickerTrailing?: React.ReactNode;
  /** Called when the user selects a new type. */
  onChange: (nextType: string) => void;
  /** Field editor content (always mounted at a stable tree slot so toggling `showPicker` never unmounts it). */
  children: React.ReactNode;
}

/**
 * Shared layout for every open-type field (`FormEngine` classic/compact and
 * standalone `AutoFormField`).
 *
 * - Container width >= 480px (`OPEN_TYPE_INLINE_BREAKPOINT_PX`): one horizontal
 *   row with the type selector on the left (sized uniformly to the longest
 *   selectable type name) and the editor beside it taking the rest of the width.
 * - Container width < 480px: stacked vertically with a 5px gap so narrow drawers,
 *   tight columns, and phone viewports never squeeze the editor.
 * - When `showPicker` is false, both wrapper nodes collapse via `display: contents`
 *   while keeping `children` at the exact same React tree position so late host
 *   re-types or value <-> expression transitions never unmount the editor.
 */
export const OpenTypeFieldLayout: React.FC<IOpenTypeFieldLayoutProps> = ({
  showPicker,
  items,
  value,
  valueLabel,
  size = 'normal',
  minimal,
  disabled,
  pickerTrailing,
  onChange,
  children,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isNarrow, setIsNarrow] = useState(false);

  const updateWidth = (width: number) => {
    setIsNarrow(width > 0 && width < OPEN_TYPE_INLINE_BREAKPOINT_PX);
  };

  useLayoutEffect(() => {
    if (!showPicker) {
      return;
    }
    const node = containerRef.current;
    if (!node) {
      return;
    }
    updateWidth(readContentWidth(node));
  }, [showPicker]);

  useEffect(() => {
    if (!showPicker) {
      return undefined;
    }
    const node = containerRef.current;
    if (!node || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const width = Array.isArray(entry.contentBoxSize)
          ? (entry.contentBoxSize[0]?.inlineSize ?? entry.contentRect.width)
          : entry.contentRect.width;
        updateWidth(width);
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [showPicker]);

  const sizerLabel = useMemo(() => longestChoiceLabel(items, valueLabel), [items, valueLabel]);
  const inline = showPicker && !isNarrow;

  return (
    <div
      ref={containerRef}
      className={showPicker ? 'open-field-with-type-picker' : undefined}
      data-open-layout={showPicker ? (isNarrow ? 'stacked' : 'inline') : undefined}
      style={
        showPicker ?
          isNarrow ?
            STACKED_CONTAINER_STYLE
          : INLINE_CONTAINER_STYLE
        : DISPLAY_CONTENTS_STYLE
      }
    >
      {showPicker ?
        <StyledOpenTypePickerSlot
          className={isNarrow ? 'open-field-picker-row' : 'open-field-picker-slot'}
          $inline={inline}
          $size={size}
          data-sizer={inline ? sizerLabel : undefined}
        >
          <SelectFormField
            className='open-field-type-picker'
            fixed={!inline}
            fluid={inline}
            textAlign={inline ? 'left' : undefined}
            minimal={minimal}
            size={size}
            disabled={disabled}
            items={items}
            hideItemCount
            value={value}
            valueLabel={valueLabel}
            onChange={(nextType) => onChange(nextType as string)}
          />
          {isNarrow ? pickerTrailing : null}
        </StyledOpenTypePickerSlot>
      : null}
      <div
        className={showPicker ? 'open-field-editor-slot' : undefined}
        style={
          showPicker ?
            isNarrow ?
              STACKED_EDITOR_SLOT_STYLE
            : INLINE_EDITOR_SLOT_STYLE
          : DISPLAY_CONTENTS_STYLE
        }
      >
        {children}
      </div>
      {inline && pickerTrailing ?
        <div className='open-field-trailing-slot' style={TRAILING_SLOT_STYLE}>
          {pickerTrailing}
        </div>
      : null}
    </div>
  );
};
