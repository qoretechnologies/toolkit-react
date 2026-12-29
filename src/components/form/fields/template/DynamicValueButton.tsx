// Copyright 2026 Qore Technologies, s.r.o.
import {
  ReqoreButton,
  ReqoreMenu,
  ReqoreMenuDivider,
  ReqoreMenuItem,
} from '@qoretechnologies/reqore';
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { IReqoreDropdownProps } from '@qoretechnologies/reqore/dist/components/Dropdown';
import React, { memo } from 'react';
import { IValueTabsLabels, useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { TemplateBrowser } from './TemplateBrowser';
import { REPLACE_VALUE_ICON, TEMPLATE_ICON } from '../../../../helpers/templates';

/**
 * What a field's insert button offers, decided once for every field type: a value from where the field is (its
 * templates, grouped by where they come from), an expression written or built, and, while it holds one of those,
 * the way back to a plain value. Nothing to offer: no button.
 */
export interface IDynamicValueOffer {
  show: boolean;
  /** Its templates are listed. */
  values: boolean;
  /** "Write an expression" and "Build it visually" are offered. */
  expressions: boolean;
  /** "Type a plain value" is offered: the field holds a template or an expression. */
  plainValue: boolean;
}

export const dynamicValueOffer = ({
  hasValues,
  takesExpressions,
  holdsOther,
}: {
  /** The field takes templates and has some to offer. */
  hasValues: boolean;
  /** The field takes an expression. */
  takesExpressions: boolean;
  /** The field holds, or shows, something other than its own control's value: a template or an expression. */
  holdsOther: boolean;
}): IDynamicValueOffer => {
  const values = hasValues;
  const expressions = takesExpressions;
  const plainValue = holdsOther && (values || expressions);
  return { show: values || expressions, values, expressions, plainValue };
};

export interface IDynamicValueButtonProps {
  offer: IDynamicValueOffer;
  /** The field's templates, as its list offers them. */
  templates?: IReqoreFormTemplates;
  /** Whether the field takes a record whole. */
  wholeRecords?: boolean;
  /** The host's words, over Reqraft's. */
  words?: Partial<IValueTabsLabels>;
  /** A template was picked: what is written for it. */
  onPickValue: (value: string) => void;
  onWriteExpression?: () => void;
  onBuildVisually?: () => void;
  onUsePlainValue?: () => void;
  size?: 'tiny' | 'small' | 'normal' | 'big' | 'huge';
  disabled?: boolean;
  /** The list's color in the look in force (`useTemplatesListProps`). */
  listCustomTheme?: IReqoreDropdownProps['listCustomTheme'];
  /**
   * Opens the field's own list instead of one of the button's: a field written as text opens, from its text, the
   * list of its choices, its values and its expressions, and the button opens that same list (a value picked goes
   * into the text where the caret is). Without it the button lists the values and expressions itself, for a field
   * with an editor of its own (a date, a file) or one that holds an expression.
   */
  onOpen?: () => void;
  /**
   * The field holds an expression, and a value picked here takes its place: the button says so with a sign and a name
   * of its own. An expression's editor has a template button (`{ }`) beside its text, which writes at the caret.
   */
  replaces?: boolean;
}

/**
 * A field's small insert button, at its end: its icon (`{ }`) says what it does, and its hover and name say it in
 * words. It opens the list the field opens when its text is clicked: a value from where the field is (an earlier
 * step's output, the order's data, a config item...) and an expression, written or built. Every field is one
 * input with no mode to choose first; this button is the way into its list that a finger can see.
 */
export const DynamicValueButton = memo(
  ({
    offer,
    templates,
    wholeRecords,
    words,
    onPickValue,
    onWriteExpression,
    onBuildVisually,
    onUsePlainValue,
    size,
    disabled,
    listCustomTheme,
    onOpen,
    replaces,
  }: IDynamicValueButtonProps) => {
    const said = { ...useReqraftLabels().valueTabs, ...words };
    if (!offer.show) return null;
    const hasMenu = offer.expressions || offer.plainValue;
    const look =
      replaces ?
        {
          icon: REPLACE_VALUE_ICON,
          tooltip: said.replaceExpressionWithAValue,
          'aria-label': said.replaceExpressionWithAValue,
        }
      : {
          icon: TEMPLATE_ICON,
          tooltip: said.insertAValueTooltip,
          'aria-label': said.insertAValue,
        };
    if (onOpen) {
      return (
        <ReqoreButton
          className='dynamic-value-button'
          {...look}
          aria-haspopup='dialog'
          fixed
          compact
          minimal
          size={size}
          disabled={disabled}
          // the press is not a move out of the text: the caret the list puts a value at stays in it
          onMouseDown={(event: React.MouseEvent) => event.preventDefault()}
          onClick={onOpen}
        />
      );
    }
    return (
      <TemplateBrowser
        className='dynamic-value-button'
        templates={offer.values ? templates : undefined}
        wholeRecords={wholeRecords}
        focusFilter
        handler='click'
        {...look}
        showCaret={false}
        aria-haspopup='dialog'
        fixed
        compact
        minimal
        size={size}
        disabled={disabled}
        minWidth='300px'
        listCustomTheme={listCustomTheme}
        onItemSelect={(item: { value?: unknown }) => {
          if (typeof item?.value === 'string' && item.value) onPickValue(item.value);
        }}
        afterPicker={
          hasMenu ?
            (close) => (
              <DynamicValueActions
                offer={offer}
                words={said}
                size={size}
                close={close}
                onWriteExpression={onWriteExpression}
                onBuildVisually={onBuildVisually}
                onUsePlainValue={onUsePlainValue}
              />
            )
          : undefined
        }
      />
    );
  }
);

export interface IDynamicValueActionsProps
  extends Pick<
    IDynamicValueButtonProps,
    'offer' | 'size' | 'onWriteExpression' | 'onBuildVisually' | 'onUsePlainValue'
  > {
  /** The words, the host's over Reqraft's. */
  words: IValueTabsLabels;
  /** Puts the list away. */
  close: () => void;
}

/**
 * The last rows of a field's list, after its choices and its values: "Write an expression" and "Build it visually"
 * where the field takes expressions, and "Type a plain value" while it holds a value from elsewhere or an
 * expression. The same rows in the list the field's text opens and in the one its insert button opens.
 */
export const DynamicValueActions = ({
  offer,
  words,
  size,
  close,
  onWriteExpression,
  onBuildVisually,
  onUsePlainValue,
}: IDynamicValueActionsProps) =>
  offer.expressions || offer.plainValue ?
    <ReqoreMenu transparent padded={false} size={size} className='dynamic-value-actions'>
      {offer.values ?
        <ReqoreMenuDivider />
      : null}
      {offer.expressions ?
        <ReqoreMenuItem
          icon='CodeLine'
          className='dynamic-value-write'
          onClick={() => {
            close();
            onWriteExpression?.();
          }}
        >
          {words.writeExpression}
        </ReqoreMenuItem>
      : null}
      {offer.expressions ?
        <ReqoreMenuItem
          icon='NodeTree'
          className='dynamic-value-visual'
          onClick={() => {
            close();
            onBuildVisually?.();
          }}
        >
          {words.buildVisually}
        </ReqoreMenuItem>
      : null}
      {offer.plainValue ?
        <ReqoreMenuItem
          icon='EditLine'
          className='dynamic-value-plain'
          onClick={() => {
            close();
            onUsePlainValue?.();
          }}
        >
          {words.usePlainValue}
        </ReqoreMenuItem>
      : null}
    </ReqoreMenu>
  : null;
