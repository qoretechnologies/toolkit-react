import { useFormValueLabel } from '../../engine/valueLabel';
import {
  ReqoreButton,
  ReqoreControlGroup,
  ReqorePanel,
  ReqoreTag,
  ReqoreTagGroup,
  ReqoreVerticalSpacer,
  useReqoreProperty,
} from '@qoretechnologies/reqore';
import { IQorusFormSchema } from '@qoretechnologies/ts-toolkit';
import { isEqual, map, size } from 'lodash';
import { recordIdentity } from '../../engine/readFirst';
import React, { Fragment, memo, useCallback, useEffect, useRef, useState } from 'react';
import { useDebounce } from 'react-use';
import { useEmittedValues } from '../emittedValues';
import { usePendingEdit } from '../pendingEdit';
import { validateFieldWithResult } from '../../../../helpers/validations';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { useDestructiveButtonProps } from '../../../../hooks/useDestructiveButtonProps';

export interface IArrayAutoFieldProps {
  name: string;
  value?: unknown[];
  display_name?: string;
  type?: string;
  arg_schema?: IQorusFormSchema;
  disabled?: boolean;
  readOnly?: boolean;
  size?: string;
  allowed_values?: unknown[];
  allowed_values_creatable?: boolean;
  onChange: (name: string, value: unknown[] | undefined) => void;
  /**
   * How long the list waits after its last edit before it is passed on (ms). `0` passes every edit on at once: a
   * form submitted the moment an item is picked (a chat question's Answer) must see the item.
   */
  debounceMs?: number;
  /** Render function for each item — avoids circular FormField → ArrayAutoField → FormField */
  renderItem: (props: {
    value: unknown;
    onChange: (value: unknown) => void;
    index: number;
    type?: string;
    arg_schema?: IQorusFormSchema;
    allowed_values?: unknown[];
    allowed_values_creatable?: boolean;
    disabled?: boolean;
    readOnly?: boolean;
    size?: string;
  }) => React.ReactNode;
}

const defaultValueByType: Record<string, unknown> = {
  string: undefined,
  int: undefined,
  float: undefined,
  date: undefined,
  hash: {},
  list: [],
};

const formatTagLabel = (val: unknown): string => {
  if (val === undefined || val === null) return '';
  return String(val);
};

export const ArrayAutoField = memo(
  ({
    name,
    onChange,
    value = [],
    display_name,
    type,
    arg_schema,
    allowed_values,
    allowed_values_creatable,
    disabled,
    readOnly,
    size: fieldSize,
    renderItem,
    debounceMs = 300,
  }: IArrayAutoFieldProps) => {
    const formatValue = useFormValueLabel();
    const fieldWords = useReqraftLabels().fields;
    // a destructive control's look, the same wherever reqraft draws one (`useDestructiveButtonProps`)
    const destructive = useDestructiveButtonProps();
    const confirmAction = useReqoreProperty('confirmAction');
    const [localValue, setLocalValue] = useState(value);
    // the list as last edited here, for the next edit made before the list renders again
    const editedValue = useRef(value);
    // Compact mode state: staging value for the input field and optional editing index
    const [inputValue, setInputValue] = useState<unknown>(undefined);
    const [editingIndex, setEditingIndex] = useState<number | null>(null);
    const inputKeyRef = useRef(0);

    // The parent's echo of an emit still in flight is not a change: copying it
    // over the local list lost what was edited since. See `EmittedValues`.
    const emitted = useEmittedValues<unknown>(isEqual);

    /* What is edited and not yet reported: the pause below dies with the field, and Done closes the field
       inside it. See `usePendingEdit`. */
    const pending = usePendingEdit<typeof localValue>((next) => {
      if (!isEqual(next, emitted.settled(value))) {
        emitted.record(next);
        onChange(name, next);
      }
    });

    useEffect(() => {
      if (emitted.isEcho(value)) {
        return;
      }
      // the parent has a value of its own: what was edited before it is no edit to send any more
      pending.release();
      editedValue.current = value;
      setLocalValue(value);
    }, [JSON.stringify(value)]);

    useEffect(() => {
      if (!isEqual(localValue, emitted.settled(value))) {
        pending.hold(localValue);
      } else {
        pending.release();
      }
    }, [JSON.stringify(localValue)]);

    useDebounce(
      () => {
        pending.release();
        // only a change is reported: an untouched list, the one it was opened with, says nothing
        if (isEqual(localValue, emitted.settled(value))) {
          return;
        }
        emitted.record(localValue);
        onChange(name, localValue);
      },
      debounceMs,
      [JSON.stringify(localValue)]
    );

    /* Every edit of the list. With no pause asked for (`debounceMs` 0) it is reported at once, in the handler
       that made it, so a form submitted by the next click sees it and nothing is held back. */
    // what the handlers below report against and to, as of this render (they keep their identity across renders)
    const latest = useRef({ value, onChange, name });
    latest.current = { value, onChange, name };
    const editList = useCallback(
      (edit: (prev: unknown[]) => unknown[]) => {
        const next = edit(editedValue.current || []);
        editedValue.current = next;
        setLocalValue(next);
        if (debounceMs === 0) {
          pending.release();
          if (!isEqual(next, emitted.settled(latest.current.value))) {
            emitted.record(next);
            latest.current.onChange(latest.current.name, next);
          }
        }
      },
      [debounceMs, pending, emitted]
    );

    const addItem = useCallback(() => {
      editList((prev) => [...prev, defaultValueByType[type] ?? undefined]);
    }, [type, editList]);

    const removeItem = useCallback(
      (idx: number) => {
        editList((prev) => prev.filter((_, i) => i !== idx));
      },
      [editList]
    );

    const handleItemChange = useCallback(
      (idx: number, itemValue: unknown) => {
        editList((prev) => {
          const next = [...prev];
          next[idx] = itemValue;
          return next;
        });
      },
      [editList]
    );

    const renderValidationMessage = (val: unknown) => {
      if (!type) return null;
      const result = validateFieldWithResult(type, val);
      if (!result.isValid) {
        return (
          <ReqoreControlGroup vertical>
            <ReqoreVerticalSpacer height={5} />
            <ReqoreTag
              intent='danger'
              size='tiny'
              minimal
              icon='ErrorWarningLine'
              label={result.reason}
            />
          </ReqoreControlGroup>
        );
      }
      return null;
    };

    // ── Compact mode handlers ──────────────────────────────────────────────

    const resetInput = useCallback(() => {
      setInputValue(undefined);
      setEditingIndex(null);
      inputKeyRef.current += 1;
    }, []);

    const confirmInput = useCallback(() => {
      if (inputValue === undefined || inputValue === '') return;

      if (editingIndex !== null) {
        // Update existing item
        editList((prev) => {
          const next = [...prev];
          next[editingIndex] = inputValue;
          return next;
        });
      } else {
        // Add new item
        editList((prev) => [...prev, inputValue]);
      }

      resetInput();
    }, [inputValue, editingIndex, resetInput, editList]);

    const handleEditTag = useCallback(
      (idx: number) => {
        setInputValue(localValue[idx]);
        setEditingIndex(idx);
        inputKeyRef.current += 1;
      },
      [localValue]
    );

    const handleRemoveTag = useCallback(
      (idx: number) => {
        // If we're editing this item, cancel the edit
        if (editingIndex === idx) {
          resetInput();
        } else if (editingIndex !== null && idx < editingIndex) {
          // Adjust editing index if removing an item before it
          setEditingIndex((prev) => (prev !== null ? prev - 1 : null));
        }
        removeItem(idx);
      },
      [editingIndex, removeItem, resetInput]
    );

    const handleInputKeyDown = useCallback(
      (e: React.KeyboardEvent) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          confirmInput();
        } else if (e.key === 'Escape' && editingIndex !== null) {
          e.preventDefault();
          resetInput();
        }
      },
      [confirmInput, editingIndex, resetInput]
    );

    // ── Compact mode: non-hash, non-list element types ─────────────────────

    if (type !== 'hash' && type !== 'list' && type !== 'rgbcolor') {
      const isEditing = editingIndex !== null;
      const hasInput = inputValue !== undefined && inputValue !== '';

      return (
        <ReqoreControlGroup
          vertical
          fluid
          className='array-auto-compact'
          onKeyDown={handleInputKeyDown as any}
        >
          {size(localValue) > 0 && (
            <ReqoreTagGroup>
              {map(localValue, (val, idx) => (
                <ReqoreTag
                  key={`${idx}-${formatTagLabel(val)}`}
                  label={formatTagLabel(val)}
                  className='array-auto-compact-tag'
                  size={fieldSize as any}
                  intent={editingIndex === idx ? 'info' : undefined}
                  actions={
                    disabled || readOnly ? undefined : (
                      [
                        {
                          icon: 'EditLine',
                          tapArea: true,
                          tooltip: fieldWords.edit,
                          className: 'array-auto-compact-edit',
                          onClick: () => handleEditTag(idx),
                        },
                        {
                          icon: 'DeleteBinLine',
                          tapArea: true,
                          ...destructive,
                          tooltip: fieldWords.remove,
                          className: 'array-auto-compact-remove',
                          onClick: () => handleRemoveTag(idx),
                        },
                      ]
                    )
                  }
                />
              ))}
            </ReqoreTagGroup>
          )}

          <ReqoreControlGroup fluid>
            <div style={{ flex: 1 }}>
              {/* a new key remounts the input empty once its value is added; a key goes on an element, not in
                  the props the item is drawn from, which the field spreads into JSX (React warned) */}
              <Fragment key={inputKeyRef.current}>
                {renderItem({
                  value: inputValue,
                  onChange: (v) => setInputValue(v),
                  index: -1,
                  type,
                  arg_schema,
                  allowed_values,
                  allowed_values_creatable,
                  disabled,
                  readOnly,
                  size: fieldSize,
                })}
              </Fragment>
            </div>
            {!disabled && !readOnly && (
              <>
                <ReqoreButton
                  tapArea
                  icon={isEditing ? 'CheckLine' : 'AddLine'}
                  intent={isEditing ? 'info' : undefined}
                  className='array-auto-compact-confirm'
                  tooltip={isEditing ? fieldWords.saveChanges : fieldWords.addItem}
                  disabled={!hasInput}
                  onClick={confirmInput}
                  fixed
                />
                {isEditing && (
                  <ReqoreButton
                    tapArea
                    icon='CloseLine'
                    className='array-auto-compact-cancel'
                    tooltip={fieldWords.cancelEditing}
                    onClick={resetInput}
                    fixed
                  />
                )}
              </>
            )}
          </ReqoreControlGroup>
        </ReqoreControlGroup>
      );
    }

    // ── Complex mode: hash/list element types ──────────────────────────────

    return (
      <ReqoreControlGroup vertical fluid>
        {map(localValue, (val, idx) => {
          // The same field the collapsed preview promotes, resolved by the same
          // definition — see `recordIdentity`. Both editable list renderers head
          // their records with it, so an item cannot be called `init` in one
          // place and `#1` in another.
          const identity =
            val && typeof val === 'object' && !Array.isArray(val)
              ? recordIdentity(val as Record<string, unknown>, arg_schema, formatValue)
              : undefined;

          return (
          <ReqorePanel
            key={idx}
            // `#N` stays as the fallback: a record whose identifying field is
            // still empty has nothing to be called yet, and a blank heading
            // would be worse than a number.
            label={identity?.text || `#${idx + 1}`}
            tooltip={identity?.label}
            // The position moves to the badge once the name owns the heading,
            // so "which of these is third" stays answerable.
            badge={identity ? `#${idx + 1}` : display_name || name}
            collapsible
            unMountContentOnCollapse={false}
            responsiveActions={false}
            responsiveTitle={false}
            className='array-auto-item'
            collapseButtonProps={{
              transparent: true,
              tapArea: true,
              style: { paddingLeft: 0, paddingRight: 0, minWidth: '10px' },
            }}
            size='small'
            minimal
            actions={[
              {
                show: size(localValue) !== 1 && !disabled && !readOnly,
                icon: 'DeleteBinLine',
                tapArea: true,
                ...destructive,
                className: 'array-auto-item-remove',
                tooltip: fieldWords.removeItem,
                onClick: () => confirmAction({ onConfirm: () => removeItem(idx) }),
                minimal: true,
              },
            ]}
          >
            {renderItem({
              value: val,
              onChange: (v) => handleItemChange(idx, v),
              index: idx,
              type,
              arg_schema,
              allowed_values,
              allowed_values_creatable,
              disabled,
              readOnly,
              size: fieldSize,
            })}
            {renderValidationMessage(val)}
          </ReqorePanel>
          );
        })}

        {/* The add control is an ordinary button as wide as its words, with one leading +: an
            action, not a colored bar across the field (a filled indigo bar read as a status). */}
        <ReqoreButton
          className='array-auto-add'
          onClick={addItem}
          icon='AddLine'
          fixed
          size={fieldSize as any}
          disabled={disabled || readOnly}
        >
          {fieldWords.addNewItem(display_name || name)}
        </ReqoreButton>
      </ReqoreControlGroup>
    );
  }
);
