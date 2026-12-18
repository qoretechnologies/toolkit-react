import { ReqoreColumn, ReqoreMessage, ReqoreSegmentedControl } from '@qoretechnologies/reqore';
import { IReqoreMessageProps } from '@qoretechnologies/reqore/dist/components/Message';
import { useState } from 'react';
import styled from 'styled-components';
import LongStringFormField, { ILongStringFormFieldProps } from '../long-string/LongString';
import { useMarkdownRenderer } from '../../../Description/markdownRendererContext';
import { defaultMarkdownRenderer } from './MarkdownView';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';

export interface IMarkdownFormFieldProps extends ILongStringFormFieldProps {
  /**
   * No preview: the field is its editor alone, with no Write | Preview switch. For a host that shows the rendered
   * text elsewhere.
   */
  hidePreview?: boolean;
}

/** What a markdown field shows: the text it is written in, or that text rendered. */
type TMarkdownView = 'write' | 'preview';

/** The switch above, the editor or the preview under it, as wide as the field. */
const StyledMarkdownField = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 100%;
  min-width: 0;
`;

/** The switch sits at the field's right edge, over the end of the editor. */
const StyledSwitch = styled.div`
  display: flex;
  justify-content: flex-end;
`;

const StyledLongStringWrapper = styled(ReqoreColumn)`
  .reqore-control-wrapper {
    display: flex;
    flex-direction: column;
  }
`;

const StyledPreviewWrapper = styled(ReqoreMessage)<IReqoreMessageProps>`
  & div div {
    justify-content: start;
  }
`;

/**
 * A markdown field: its text, and a Write | Preview switch to read that text rendered in the editor's place. The
 * preview was drawn beside the editor, which halved the column and did not fit a phone, where it was dropped; the
 * switch gives every width both, at the full width of the field.
 */
export const MarkdownFormField = ({ hidePreview, ...rest }: IMarkdownFormFieldProps) => {
  const fieldWords = useReqraftLabels().fields;
  // The shared context is empty unless a host supplied a renderer. The row
  // inset deliberately draws nothing in that case; the field's preview
  // cannot -- a blank preview is worse than reqraft's own CommonMark -- so it
  // falls back to the built-in view.
  const renderMarkdown = useMarkdownRenderer() ?? defaultMarkdownRenderer;
  const [view, setView] = useState<TMarkdownView>('write');
  // An empty field has nothing to preview: its Preview is off, and a field emptied while previewed shows its editor.
  const hasSomethingToPreview =
    typeof rest.value === 'string' ? rest.value.trim() !== '' : rest.value != null;
  const shown: TMarkdownView = hasSomethingToPreview ? view : 'write';

  const editor = (
    <StyledLongStringWrapper flexFlow='column'>
      <LongStringFormField {...rest} />
    </StyledLongStringWrapper>
  );

  if (hidePreview) {
    return editor;
  }

  return (
    <StyledMarkdownField className='reqraft-markdown-field'>
      <StyledSwitch>
        <ReqoreSegmentedControl
          // the field's own control size: one height with the form's other controls
          size={rest.size}
          fitSize
          value={shown}
          onChange={(value) => setView(value === 'preview' ? 'preview' : 'write')}
          items={[
            { value: 'write', label: fieldWords.write },
            {
              value: 'preview',
              label: fieldWords.preview,
              disabled: !hasSomethingToPreview,
              tooltip: hasSomethingToPreview ? undefined : fieldWords.nothingToPreview,
            },
          ]}
        />
      </StyledSwitch>
      {shown === 'write' ?
        editor
      : <StyledPreviewWrapper size='small' aria-label={fieldWords.preview} flat fluid>
          {renderMarkdown({ value: rest.value ?? '', compact: true })}
        </StyledPreviewWrapper>
      }
    </StyledMarkdownField>
  );
};

export default MarkdownFormField;
