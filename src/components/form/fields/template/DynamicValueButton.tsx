// Copyright 2026 Qore Technologies, s.r.o.
import {
  ReqoreMenu,
  ReqoreMenuDivider,
  ReqoreMenuItem,
} from '@qoretechnologies/reqore';
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { IReqoreDropdownProps } from '@qoretechnologies/reqore/dist/components/Dropdown';
import { memo } from 'react';
import { IValueTabsLabels, useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { TemplateBrowser } from './TemplateBrowser';

/**
 * What a field offers beyond its own control, decided once for every field type: a value from where the field is
 * (its templates, grouped by where they come from), an expression written or built, and, while it holds one of
 * those, the way back to its own control. Nothing to offer: no button.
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
}

/**
 * The one way, beside a field's own control, to anything that is not a plain value: a value from where the field
 * is (an earlier step's output, the order's data, a config item...) or an expression, written or built. A field
 * has no value tabs: its control is the plain value, and this button is the rest - the same button on every field
 * type, so nobody has to know that typing in a text opens the list too.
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
  }: IDynamicValueButtonProps) => {
    const said = { ...useReqraftLabels().valueTabs, ...words };
    if (!offer.show) return null;
    const hasMenu = offer.expressions || offer.plainValue;
    return (
      <TemplateBrowser
        className='dynamic-value-button'
        templates={offer.values ? templates : undefined}
        wholeRecords={wholeRecords}
        focusFilter
        handler='click'
        icon='BracesLine'
        label={said.useAValue}
        tooltip={said.useAValueTooltip}
        aria-label={said.useAValue}
        aria-haspopup='dialog'
        fixed
        compact
        size={size}
        disabled={disabled}
        minWidth='300px'
        caretPosition='right'
        listCustomTheme={listCustomTheme}
        onItemSelect={(item: { value?: unknown }) => {
          if (typeof item?.value === 'string' && item.value) onPickValue(item.value);
        }}
        afterPicker={
          hasMenu ?
            (close) => (
              <>
                <ReqoreMenu
                  transparent
                  padded={false}
                  size={size}
                  className='dynamic-value-actions'
                >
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
                      {said.writeExpression}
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
                      {said.buildVisually}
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
                      {said.usePlainValue}
                    </ReqoreMenuItem>
                  : null}
                </ReqoreMenu>
              </>
            )
          : undefined
        }
      />
    );
  }
);
