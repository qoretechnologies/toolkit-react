import { ReqoreControlGroup, ReqoreTextarea } from '@qoretechnologies/reqore';
import { IReqoreTextareaProps } from '@qoretechnologies/reqore/dist/components/Textarea';
import { ChangeEvent, memo, useCallback, useEffect, useState } from 'react';
import { useDebounce } from 'react-use';
import { useEmittedValues } from '../emittedValues';
import { withCodeFont } from '../codeFont';
import { usePendingEdit } from '../pendingEdit';
import { IFileFormFieldValue, ReqraftFileFormField } from '../file/File';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';

export interface IReqraftBinaryFormFieldProps extends Omit<IReqoreTextareaProps, 'onChange' | 'value'> {
  value?: string;
  onChange?: (value: string) => void;
}

/**
 * Strip a `data:<mime-type>;base64,` prefix so the emitted value carries raw base64, matching the
 * canonical binary wire form the Qorus server expects. `ReqraftFileFormField` reads uploads with
 * `readAsDataURL`, so its `content` always carries that prefix.
 */
const stripDataUrlPrefix = (dataUrl: string): string => {
  const commaIndex = dataUrl.indexOf(',');
  return commaIndex === -1 ? dataUrl : dataUrl.slice(commaIndex + 1);
};

/**
 * A field for binary values encoded as base64. The value can be typed or pasted directly into the
 * textarea, or populated by uploading a file — the upload reuses {@link ReqraftFileFormField} (the
 * shared Reqraft file picker / drop zone) rather than a bespoke dropzone; its data-URL content is
 * decoded to raw base64 for the field value.
 */
export const ReqraftBinaryFormField = memo(
  ({ value, onChange, ...rest }: IReqraftBinaryFormFieldProps) => {
    const fieldWords = useReqraftLabels().fields;
    const [localValue, setLocalValue] = useState<string>(value ?? '');
    // The parent's echo of an emit still in flight is not a change: copying it
    // over the local value lost what was typed since. See `EmittedValues`.
    const emitted = useEmittedValues<string | undefined>();
    /* What the parent holds, as the field shows it: no value is the empty text. Compared with `undefined`,
       the empty text of a field opened without a value was a change, and the field reported '' 100 ms
       after it opened - the form counted itself edited, and an unset field got ''. */
    const held = value ?? '';

    /* What is typed and not yet reported: the pause below dies with the field, and Done closes the field
       inside it. See `usePendingEdit`. */
    const pending = usePendingEdit<string>((next) => {
      if (next !== emitted.settled(held)) {
        emitted.record(next);
        onChange?.(next);
      }
    });

    useEffect(() => {
      if (emitted.isEcho(value)) {
        return;
      }
      // the parent has a value of its own: what was typed before it is no edit to send any more
      pending.release();
      if (value !== localValue) {
        setLocalValue(value ?? '');
      }
    }, [value]);

    useDebounce(
      () => {
        pending.release();
        if (localValue !== emitted.settled(held)) {
          emitted.record(localValue);
          onChange?.(localValue);
        }
      },
      100,
      [localValue, onChange]
    );

    const handleChange = useCallback(
      (event: ChangeEvent<HTMLTextAreaElement>): void => {
        setLocalValue(event.target.value);
        pending.hold(event.target.value);
      },
      [pending]
    );

    const handleFileChange = useCallback(
      (file?: IFileFormFieldValue) => {
        const base64 = stripDataUrlPrefix(file?.content ?? '');
        setLocalValue(base64);
        // reported at once, so nothing waits
        pending.release();
        emitted.record(base64);
        onChange?.(base64);
      },
      [onChange, pending]
    );

    return (
      <ReqoreControlGroup vertical fluid>
        <ReqoreTextarea
          clearButtonTapArea
          scaleWithContent
          fluid
          value={localValue}
          onChange={handleChange}
          onClearClick={() => {
            setLocalValue('');
            pending.release();
            emitted.record('');
            onChange?.('');
          }}
          placeholder={fieldWords.binaryValuePlaceholder}
          {...rest}
          // Encoded bytes (base64, hex): data, so it asks for monospace.
          effect={withCodeFont(rest.effect)}
        />
        <ReqraftFileFormField disabled={rest.disabled} onChange={handleFileChange} />
      </ReqoreControlGroup>
    );
  }
);

export default ReqraftBinaryFormField;
