import { useReqraftLabels } from '../../../helpers/reqraftLabels';
import { IReqoreModalProps, ReqoreModal } from '@qoretechnologies/reqore/dist/components/Modal';
import { TQorusFormFieldSchema } from '@qoretechnologies/ts-toolkit';
import { ReqoreP } from '@qoretechnologies/reqore';
import { optionTypeSentence } from '../../../helpers/qorusTypeCatalogue';
import { Description } from '../../Description';
import { AllowedValuesHelp } from '../../Description/AllowedValuesHelp';
import { useTypeName, useTypeSentenceForm } from '../typeSentenceForm';
import { isSupplementalFieldNote, type IConditionalFieldMessage } from './OptionFieldMessages';

export interface IOptionsHelpDialogProps extends IReqoreModalProps {
  option: TQorusFormFieldSchema;
  includeSupplementalNotes?: boolean;
}

export const OptionsHelpDialog = ({
  option,
  onClose,
  includeSupplementalNotes,
}: IOptionsHelpDialogProps) => {
  const feWords = useReqraftLabels().formEngine;
  const typeName = useTypeName();
  const typeSentenceForm = useTypeSentenceForm();
  if (!option) {
    return null;
  }
  /* What the option takes, beside its description: the type is said here and in the name's hover, not by
     default beside the name. Its short description stands in for a description it lacks. */
  const takes = optionTypeSentence(option, typeName, typeSentenceForm);
  const description = option.desc || option.short_desc;
  const notes = includeSupplementalNotes && option.short_desc
    ? ((option.messages || []) as IConditionalFieldMessage[]).filter(isSupplementalFieldNote)
    : [];

  return (
    <ReqoreModal
      isOpen
      label={feWords.helpFor(option.display_name)}
      onClose={onClose}
      minimal
      blur={5}
      closeButtonProps={{
        transparent: true,
        flat: true,
      }}
    >
      {takes ?
        <ReqoreP className='options-help-type' size='small'>
          {feWords.takes(takes)}
        </ReqoreP>
      : null}
      {description ?
        <Description longDescription={description} longDescriptionOnly />
      : /* why there is none, never a blank */
        <ReqoreP className='options-help-no-description' size='small'>
          {feWords.noDescription}
        </ReqoreP>
      }
      {notes.map((note, index) => (
        <Description key={index} longDescription={note.content} longDescriptionOnly />
      ))}
      {/* the values it takes, as help shows allowed values: the exact values, by name, described */}
      <AllowedValuesHelp
        values={(option.allowed_values as unknown[] | undefined) ?? []}
        suggested={!!(option as { allowed_values_creatable?: boolean }).allowed_values_creatable}
        compact
      />
    </ReqoreModal>
  );
};
