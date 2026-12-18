import { ReqoreInput, ReqoreTextarea } from '@qoretechnologies/reqore';
import { IReqoreTextareaProps } from '@qoretechnologies/reqore/dist/components/Textarea';
import {
  ChangeEvent,
  CSSProperties,
  KeyboardEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useDebounce } from 'react-use';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import {
  flattenToSingleLine,
  hasLineBreak,
  isSingleLineStringType,
} from '../../../../helpers/singleLineString';
import { sayTemplateTypesInWords } from '../../../../helpers/templateItems';
import { useTypeLabel } from '../../typeSentenceForm';
import { useEmittedValues } from '../emittedValues';
import { usePendingEdit } from '../pendingEdit';
import { secretInputProps } from '../string/secretInput';

export interface ILongStringFormFieldProps extends Omit<IReqoreTextareaProps, 'onChange'> {
  value?: string;
  onChange?: (value: string, event?: ChangeEvent<HTMLTextAreaElement>) => void;
  /**
   * The field's declared type, which decides whether it holds one line.
   *
   * Without it every string field is a growing textarea, so a technical name, a
   * version and an IP address all accept Enter — and become YAML keys, class
   * names and URLs with a newline in them. See `helpers/singleLineString`.
   */
  type?: string;
  /**
   * How long the text waits after the last key before it is passed on (ms). `0` passes
   * every change on at once: a form submitted by Enter — a Qonsole question — must see
   * the last thing typed, not the text from 100 ms earlier.
   */
  debounceMs?: number;
  /**
   * The value is a secret (the field schema's `sensitive`). One that holds one line is typed into a masked box with
   * a button that shows it and hides it again. One that spans lines (a key file) stays a text area: a password box
   * would drop its line breaks.
   */
  sensitive?: boolean;
}

/** What a secret's box takes of the props a text area was given; the rest is a text area's own. */
const SECRET_BOX_PROPS = [
  'id',
  'className',
  'placeholder',
  'intent',
  'disabled',
  'readOnly',
  'size',
  'flat',
  'minimal',
  'autoFocus',
  'tooltip',
  'onFocus',
  'onBlur',
  'onKeyDown',
  'aria-label',
  'aria-labelledby',
  'aria-describedby',
  'aria-invalid',
  'aria-required',
] as const;

export const LongStringFormField = ({
  value,
  onChange,
  onClearClick,
  type,
  debounceMs = 100,
  sensitive,
  ...rest
}: ILongStringFormFieldProps) => {
  const fieldWords = useReqraftLabels().fields;
  const [localValue, setLocalValue] = useState<string>(value ?? '');
  /* What this field last TOLD its parent, which is not the same as the value it
     was given. Comparing against the prop loses a clear wherever the parent
     does not feed the value back: the prop stays `undefined`, so emptying the
     text makes `localValue` '' and `value ?? ''` '' too, and the parent never
     learns the field was emptied. Seeded from the initial value so a mount
     reports nothing — an empty field's text is '' and its value `undefined`,
     and reporting that difference marked every form holding an empty text
     field as changed before anyone typed. */
  const lastEmittedRef = useRef<string>(value ?? '');
  /* The emits the parent has not handed back yet. Its echo of an earlier one
     arrives while the next keys are being typed, and copying it over the text
     lost them ("ship-order" typed 150 ms apart became "shp-order"). An echo is
     the parent catching up, not a change; see `EmittedValues`. */
  const emitted = useEmittedValues<string>();

  const emit = useCallback(
    (next: string) => {
      lastEmittedRef.current = next;
      emitted.record(next);
      onChange?.(next);
    },
    [onChange, emitted]
  );

  /* What is typed and not yet reported: the pause below dies with the field, and Done closes the field
     inside it. See `usePendingEdit`. */
  const pending = usePendingEdit<string>((next) => {
    if (next !== lastEmittedRef.current) {
      emit(next);
    }
  });

  useEffect(() => {
    const incoming = value ?? '';
    if (emitted.isEcho(incoming)) {
      return;
    }
    // the parent has a value of its own: what was typed before it is no edit to send any more
    pending.release();
    if (incoming !== localValue) {
      setLocalValue(incoming);
    }
    // A value from outside is not something to report back to whoever sent it.
    lastEmittedRef.current = incoming;
  }, [value]);

  useDebounce(
    () => {
      pending.release();
      if (localValue !== lastEmittedRef.current) {
        emit(localValue);
      }
    },
    debounceMs,
    [localValue, emit]
  );

  const singleLine = isSingleLineStringType(type);

  const handleChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>): void => {
      const raw = event.target.value;
      // Flatten here rather than only blocking the Enter key: a line break also
      // arrives by paste, by drag-and-drop, from autofill and from an IME, and
      // a keydown guard catches none of those.
      const next = singleLine && hasLineBreak(raw) ? flattenToSingleLine(raw) : raw;
      setLocalValue(next);
      if (debounceMs === 0) {
        // No pause asked for: reported at once, so a form submitted by Enter sees the last key, and nothing
        // is held back.
        pending.release();
        if (next !== lastEmittedRef.current) {
          emit(next);
        }
      } else {
        pending.hold(next);
      }
    },
    [singleLine, debounceMs, emit, pending]
  );

  // Stop Enter before it inserts anything, so the caret does not jump to a
  // second line that is then flattened away under the cursor.
  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLTextAreaElement>): void => {
      if (singleLine && event.key === 'Enter') {
        event.preventDefault();
      }
      (rest as { onKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => void }).onKeyDown?.(
        event
      );
    },
    [singleLine, rest.onKeyDown]
  );

  const handleClearClick = useCallback(() => {
    setLocalValue('');
    // Reported at once, and recorded like any emit, so the debounce does not
    // report it a second time and its echo is not mistaken for a change.
    pending.release();
    emit('');
    onClearClick?.();
  }, [emit, onClearClick, pending]);

  const style = (rest as { style?: CSSProperties }).style;
  /* The templates its list offers say their type in words under their name, as every list of templates does
     (`sayTemplateTypesInWords`); drawn here, at the hand-off to Reqore. This list dropped the type's badge ("int")
     and said nothing in its place. */
  const typeLabel = useTypeLabel();
  const templates = useMemo(
    () =>
      rest.templates && {
        ...rest.templates,
        items: sayTemplateTypesInWords(rest.templates.items, typeLabel),
      },
    [rest.templates, typeLabel]
  );

  /* A one-line secret is masked while it is typed. A new connection's form draws its text through this field (and
     through the rich-text one, which hands a secret here), so an API secret was typed in clear on a shared screen;
     only the plain string field masked one. Same value, same pause and same clear: only the box differs. */
  if (sensitive && singleLine) {
    const boxProps = Object.fromEntries(
      SECRET_BOX_PROPS.filter((key) => key in rest).map((key) => [
        key,
        (rest as Record<string, unknown>)[key],
      ])
    );
    return (
      <ReqoreInput
        clearButtonTapArea
        {...boxProps}
        fluid
        value={localValue}
        onChange={(event) => handleChange(event as unknown as ChangeEvent<HTMLTextAreaElement>)}
        onClearClick={handleClearClick}
        {...secretInputProps(fieldWords)}
      />
    );
  }

  return (
    <ReqoreTextarea
      clearButtonTapArea
      /* A one-line field holds no line break, but a long one wraps: it grows with its text, so the whole value
         is read in the row's editor (an editable row shows three lines of it, and the rest is here). It offers
         no resize grip: its height is its text's, and in its one-line height the clear button covered the
         corner the grip is drawn in - the grip showed and could not be dragged (FormEngine · A Row
         Stacks On A Narrow Form Even With Short Labels). A multi-line field grows and keeps its grip. */
      scaleWithContent
      rows={singleLine ? 1 : undefined}
      fluid
      value={localValue}
      onChange={handleChange}
      onClearClick={handleClearClick}
      {...rest}
      templates={templates}
      style={singleLine ? { ...style, resize: 'none' } : style}
      onKeyDown={handleKeyDown}
    />
  );
};

export default LongStringFormField;
