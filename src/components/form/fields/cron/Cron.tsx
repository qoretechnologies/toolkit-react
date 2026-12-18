import {
  ReqoreButton,
  ReqoreColumns,
  ReqoreControlGroup,
  ReqoreInput,
  ReqoreSpan,
  useReqoreTheme,
} from '@qoretechnologies/reqore';
import { IReqoreControlGroupProps } from '@qoretechnologies/reqore/dist/components/ControlGroup';
import { TReqoreEffectColor } from '@qoretechnologies/reqore/dist/components/Effect';
import { IReqoreInputProps } from '@qoretechnologies/reqore/dist/components/Input';
import { TSizes } from '@qoretechnologies/reqore/dist/constants/sizes';
import { useNarrowContainer } from '@qoretechnologies/reqore/dist/hooks/useNarrowContainer';
import cronstrue from 'cronstrue';
import { useMemo } from 'react';
import styled from 'styled-components';
import { pageLocale } from '../../../../helpers/locale';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { TCronPart } from '../labels';
import { FieldMessage } from '../../engine/FieldMessageLine';
import { getCalmAttentionColours, useIsCalmForm } from '../../engine/formAppearance';

/** The parts of a cron expression, in the order it is written: the data key of each box, never its words. */
const CRON_PARTS: TCronPart[] = ['minute', 'hour', 'day', 'month', 'weekday'];

/**
 * The language cronstrue describes an expression in: the page's (`pageLocale`), where the host has loaded
 * cronstrue's words for it (`import 'cronstrue/locales/de'`), else English. Only a loaded one is asked for: cronstrue
 * warns of any other on the console. `de-AT` is `de`, `pt-BR` is `pt_BR`, as cronstrue names them.
 */
export const cronLocale = (locale = pageLocale()): string | undefined => {
  const loaded = (cronstrue as unknown as { locales?: Record<string, unknown> }).locales ?? {};
  const [language, region] = (locale ?? '').split('-');
  return [`${language}_${region}`, language].find((name) => name && loaded[name]);
};

/** Below this width of its own the cron's names are drawn a size smaller (11px), so "Weekday" stays whole over a
 *  phone's fifth of the field. */
const CRON_SMALL_NAMES_BELOW_PX = 300;

/** A calm cron's names over a field narrower than `CRON_SMALL_NAMES_BELOW_PX`: a size smaller than `small`'s 12px,
 *  so "Weekday" stays whole over a phone's fifth. */
const CRON_SMALL_NAME_SIZE = '11px';

/** A calm box is as wide as its column: Reqore's input keeps 60px at the least, wider than a phone's fifth. */
const CRON_BOX_WRAPPER_STYLE = { minWidth: 0 };

/** A calm cron: five boxes in equal columns, each under its name, so a phone's narrow field keeps all five on one
 *  line; under them the line that reads them, across the whole field (it grows in the row the field's editor is
 *  drawn in). */
const StyledCalmCron = styled.div`
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  gap: 6px;
  width: 100%;
  min-width: 0;
`;

/** Under the boxes: what the schedule reads as, and at its end the field's clear (there is only something to clear
 *  when there is something to read). */
const StyledCronReading = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;

  > .reqraft-cron-reading {
    flex: 1 1 auto;
  }
`;

interface ICalmCronProps {
  wrapperProps?: Partial<IReqoreControlGroupProps>;
  /** The five boxes, minute to weekday. */
  boxes: React.ReactNode[];
  /** Under them: what the schedule reads as, and the field's clear. */
  reading: React.ReactNode;
}

/**
 * A calm cron, a column of its own (Reqore's control group hands each child its props, which a plain row is not):
 * the boxes under their names, then the reading line. Its own component, so it measures its width from the moment it
 * is drawn, whichever look the form had before.
 */
const CalmCron = ({ wrapperProps, boxes, reading }: ICalmCronProps) => {
  const words = useReqraftLabels().fields;
  const theme = useReqoreTheme();
  // its names a size smaller where the field is narrow: its own width decides, not the window's
  const [cronRef, smallNames] = useNarrowContainer(CRON_SMALL_NAMES_BELOW_PX);
  // a name in the quiet ink, on one line (an ellipsis rather than a second line)
  const nameEffect = useMemo(
    () => ({ color: getCalmAttentionColours(theme).pending as TReqoreEffectColor, noWrap: true }),
    [theme]
  );
  return (
    <StyledCalmCron
      className={`reqraft-cron${wrapperProps?.className ? ` ${wrapperProps.className}` : ''}`}
      id={wrapperProps?.id}
      aria-label={wrapperProps?.['aria-label']}
      style={wrapperProps?.style}
      ref={cronRef}
    >
      <ReqoreColumns
        className='reqraft-cron-parts'
        columns={5}
        minColumnWidth='0px'
        columnsGap='4px 6px'
        alignItems='end'
      >
        {CRON_PARTS.map((part) => (
          <ReqoreSpan
            key={part}
            size={smallNames ? CRON_SMALL_NAME_SIZE : 'small'}
            maxWidth='100%'
            className='reqraft-cron-part-name'
            aria-hidden
            effect={nameEffect}
          >
            {words.cronParts[part]}
          </ReqoreSpan>
        ))}
        {boxes}
      </ReqoreColumns>
      {reading}
    </StyledCalmCron>
  );
};

export interface ICronFormFieldProps {
  value?: string;
  onChange?(value: string): void;
  wrapperProps?: Partial<IReqoreControlGroupProps>;
  inputProps?: IReqoreInputProps[];
  size?: TSizes;
}

export const CronFormField = ({
  onChange,
  value = '',
  wrapperProps,
  inputProps,
  size,
}: ICronFormFieldProps) => {
  const words = useReqraftLabels().fields;
  const { message, isError } = useMemo(() => {
    try {
      return { message: cronstrue.toString(value, { locale: cronLocale() }) };
    } catch (message: any) {
      return {
        message,
        isError: true,
      };
    }
  }, [value]);

  const calm = useIsCalmForm();
  const parts = value.split(' ');
  const changePart = (part: TCronPart, partValue: string) => {
    const cronData: Record<string, string> = {};
    [
      cronData.minute = '',
      cronData.hour = '',
      cronData.day = '',
      cronData.month = '',
      cronData.weekday = '',
    ] = parts;
    cronData[part] = partValue;

    onChange?.(
      `${cronData.minute} ${cronData.hour} ${cronData.day} ${cronData.month} ${cronData.weekday}`
    );
  };
  const box = (part: TCronPart, index: number) => (
    <ReqoreInput
      {...(inputProps?.[index] ?? {})}
      key={part}
      size={size}
      aria-label={words.cronParts[part]}
      // a calm box has its name over it
      placeholder={calm ? undefined : words.cronParts[part]}
      wrapperStyle={calm ? CRON_BOX_WRAPPER_STYLE : undefined}
      onChange={(event) => changePart(part, event.currentTarget.value)}
      value={parts[index] ?? ''}
    />
  );
  const clear = (
    <ReqoreButton
      tapArea
      fixed
      size={size}
      // calm: a quiet icon at the end of the reading line
      flat={calm || undefined}
      minimal={calm || undefined}
      className='reqraft-cron-clear'
      onClick={() => onChange?.('')}
      icon={'CloseLine'}
      aria-label={words.clearCron}
      tooltip={words.clearCron}
    />
  );

  if (calm) {
    return (
      <CalmCron
        wrapperProps={wrapperProps}
        boxes={CRON_PARTS.map(box)}
        reading={
          value ?
            <StyledCronReading>
              {/* what the schedule reads as: a line with a clock */}
              <FieldMessage
                intent={isError ? 'danger' : 'info'}
                icon={isError ? undefined : 'TimeLine'}
                content={message}
                className='reqraft-cron-reading'
              />
              {clear}
            </StyledCronReading>
          : null
        }
      />
    );
  }

  return (
    <ReqoreControlGroup fluid stack={false} vertical gapSize='big' size={size} {...wrapperProps}>
      <ReqoreControlGroup fluid stack size={size}>
        {CRON_PARTS.map(box)}
        {clear}
      </ReqoreControlGroup>
      {value ?
        <FieldMessage
          // the classic look's message, as it was
          intent={isError ? 'danger' : 'info'}
          content={message}
          classic={{ size: undefined, flat: false }}
        />
      : null}
    </ReqoreControlGroup>
  );
};

export default CronFormField;
