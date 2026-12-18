import { ReqoreIcon, ReqoreMessage, ReqoreSpan, useReqoreTheme } from '@qoretechnologies/reqore';
import { IReqoreMessageProps } from '@qoretechnologies/reqore/dist/components/Message';
import { IReqoreIconName } from '@qoretechnologies/reqore/dist/types/icons';
import { HTMLAttributes, ReactNode, memo, useMemo } from 'react';
import styled from 'styled-components';
import { plainTextNode } from '../../../helpers/markdownText';
import {
  TMarkdownRenderer,
  useMarkdownRenderer,
} from '../../Description/markdownRendererContext';
import { getCalmAttentionColours, getCalmIntentText, useIsCalmForm } from './formAppearance';

/** The icons Reqore's own messages carry for the two intents a person acts on, and for a note. */
const MESSAGE_ICONS: Record<'danger' | 'warning' | 'note', IReqoreIconName> = {
  danger: 'ErrorWarningLine',
  warning: 'AlarmWarningLine',
  note: 'InformationLine',
};

export interface IFieldMessageLineProps
  extends Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'content' | 'children' | 'onClick'> {
  /** `danger` or `warning` say something is wrong; anything else only informs (a note). */
  intent?: string;
  /** The status word ("Incomplete", "Broken"), said first in the status colour. */
  title?: string;
  /** The sentence. */
  content?: ReactNode;
  /**
   * The sentence is the author's markdown (a schema message): the host's renderer draws it, or without one it
   * reads as the plain text it renders to. A reason the form wrote is said as it is.
   */
  markdown?: boolean;
  /**
   * No icon: a requirement said in the value's place ("Required · add a value"). A new form is not already
   * wrong, so it is a quiet line in its colour, not a status.
   */
  plain?: boolean;
  /** What follows the sentence under it: a details reveal, values it offers. */
  children?: ReactNode;
  /** The line's icon in place of its intent's: a reading of the value rather than a message about it (a clock). */
  icon?: IReqoreIconName;
}

/** The sentence as it is drawn: the author's markdown through the host's renderer, else as it is. */
const sentenceOf = (
  content: ReactNode,
  markdown: boolean | undefined,
  markdownRenderer: TMarkdownRenderer | undefined
): ReactNode =>
  markdown && typeof content === 'string' ?
    markdownRenderer ?
      markdownRenderer({ value: content, compact: true })
    : plainTextNode(content)
  : content;

const StyledFieldMessageLine = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 8px;
  min-width: 0;
  font-size: 13px;
  line-height: 19px;

  > .reqore-icon {
    /* centred on the first line of the sentence */
    margin-top: 2px;
    flex-shrink: 0;
  }

  .options-field-message-body {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  /* The status word floats, so the sentence runs on after it on the same line even when the host draws it as a
     block (a paragraph of markdown), and wraps under it. */
  .options-field-message-title {
    float: left;
    margin-right: 6px;
  }

  .options-field-message-body p {
    margin: 0;
  }
`;

/**
 * A message about a field, under the field, in the calm look: an icon and a status word in the status colour,
 * then the sentence in grey. No band: a field that needs attention is said by its words and its icon, not by a
 * red or amber surface across the form. A message with no status word says its sentence in the status colour,
 * because the sentence is then all there is to say it. A note (info, success, none) is grey, its word and icon too.
 */
export const FieldMessageLine = memo(
  ({
    intent,
    title,
    content,
    markdown,
    plain,
    children,
    icon,
    className,
    style,
    ...rest
  }: IFieldMessageLineProps) => {
    const theme = useReqoreTheme();
    const markdownRenderer = useMarkdownRenderer();
    const tone = intent === 'danger' || intent === 'warning' ? intent : undefined;
    // the calm form's own words for a status (moved until they read on its surfaces) and for quiet text
    const { toneInk, quietInk } = useMemo(
      () => ({
        toneInk: tone ? getCalmIntentText(theme, tone) : undefined,
        quietInk: getCalmAttentionColours(theme).pending,
      }),
      [theme, tone]
    );

    return (
      <StyledFieldMessageLine
        {...rest}
        className={`options-field-message-line${className ? ` ${className}` : ''}`}
        data-intent={tone ?? 'note'}
        // with a status word the sentence is grey; without one, a status says itself in its colour
        style={{ ...style, color: title || !toneInk ? quietInk : toneInk }}
      >
        {plain ? null : (
          <ReqoreIcon
            icon={icon ?? MESSAGE_ICONS[tone ?? 'note']}
            size='13px'
            color={(toneInk ?? quietInk) as never}
            className='options-field-message-icon'
          />
        )}
        <div className='options-field-message-body'>
          {title ?
            <ReqoreSpan
              className='options-field-message-title'
              effect={{ weight: 600, color: (toneInk ?? quietInk) as never }}
            >
              {title}
            </ReqoreSpan>
          : null}
          <div className='options-field-message-text'>
            {sentenceOf(content, markdown, markdownRenderer)}
          </div>
          {children}
        </div>
      </StyledFieldMessageLine>
    );
  }
);

export interface IFieldMessageProps extends IFieldMessageLineProps {
  /** The classic look's message beyond its intent, title and words: how it sits among the editor's parts. */
  classic?: Partial<Omit<IReqoreMessageProps, 'children'>>;
}

/**
 * A message about a field in the form's look: the calm line (`FieldMessageLine`), or the classic look's flat
 * message, which stays as it was.
 */
export const FieldMessage = memo(({ classic, plain, icon, ...line }: IFieldMessageProps) => {
  const calm = useIsCalmForm();
  const markdownRenderer = useMarkdownRenderer();
  if (calm) {
    return <FieldMessageLine {...line} plain={plain} icon={icon} />;
  }
  const { intent, title, content, markdown, children, ...rest } = line;
  return (
    <ReqoreMessage
      {...rest}
      intent={intent as never}
      title={title}
      size='small'
      opaque={false}
      flat
      {...classic}
    >
      {sentenceOf(content, markdown, markdownRenderer)}
      {children}
    </ReqoreMessage>
  );
});
