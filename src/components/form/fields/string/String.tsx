import { ReqoreInput } from '@qoretechnologies/reqore';
import { IReqoreInputProps } from '@qoretechnologies/reqore/dist/components/Input';
import { ChangeEvent } from 'react';

import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { TFormFieldValueType } from '../../../../types/Form';
import { secretInputProps } from './secretInput';

export interface IStringFormFieldProps extends Omit<IReqoreInputProps, 'onChange' | 'value'> {
  /** The value is a secret: masked while typed, with a button that shows it and hides it again. */
  sensitive?: boolean;
  value?: TFormFieldValueType<'string'>;
  onChange?: (value?: TFormFieldValueType<'string'>, event?: ChangeEvent<HTMLInputElement>) => void;
}

export const StringFormField = ({ onChange, sensitive, ...rest }: IStringFormFieldProps) => {
  const fieldWords = useReqraftLabels().fields;
  // When input value changes
  const handleChange = (event: ChangeEvent<HTMLInputElement>): void => {
    onChange(event.target.value?.toString(), event);
  };

  // Clear the input on reset click
  const handleClearClick = (): void => {
    onChange('');
  };

  return (
    <ReqoreInput
      clearButtonTapArea
      wrapperStyle={{
        width: '100%',
      }}
      onFocus={(event) => {
        event.stopPropagation();
        rest?.onFocus?.(event);
      }}
      onClick={(event) => {
        event.stopPropagation();
        rest?.onClick?.(event);
      }}
      onChange={handleChange}
      type='text'
      onClearClick={handleClearClick}
      {...rest}
      {...(sensitive ? secretInputProps(fieldWords) : {})}
    />
  );
};
