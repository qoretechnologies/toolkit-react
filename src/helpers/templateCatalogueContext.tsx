// Copyright 2026 Qore Technologies, s.r.o.
/**
 * The template catalogue of the fields inside it, and where they are: a host that knows where its fields
 * are - an interface's editor, a Qog state's options - asks Qorus for their catalogue (REST `getTemplateCatalogue`
 * with their field context) and gives both here. Every rich-text, template and DPQL field inside offers the
 * catalogue's contexts without each being handed it, and a DPQL field tells its language server where it is
 * (`field_context`), for the server's own catalogue and completions. Where the fields are an action's options,
 * the host names the action too (`app`, `action`): Qorus then reads a search's condition as a search's.
 * A field's own props are its own.
 */
import { createContext, ReactNode, useContext, useMemo } from 'react';
import type { ITemplateCatalogue, ITemplateFieldContext } from './templateCatalogue';
import type { ITemplatePickerLabels } from './templateListLabels';

interface ITemplateCatalogueContextValue {
  catalogue?: ITemplateCatalogue;
  fieldContext?: ITemplateFieldContext;
  pickerLabels?: Partial<ITemplatePickerLabels>;
  app?: string;
  action?: string;
}

const TemplateCatalogueContext = createContext<ITemplateCatalogueContextValue>({});

export const TemplateCatalogueProvider = ({
  catalogue,
  fieldContext,
  pickerLabels,
  app,
  action,
  children,
}: {
  catalogue?: ITemplateCatalogue;
  fieldContext?: ITemplateFieldContext;
  /** The words of the template picker of the fields here, in the host's language. */
  pickerLabels?: Partial<ITemplatePickerLabels>;
  /** The application whose action these fields configure, by its registered name, never its display name. */
  app?: string;
  /** That action, by its registered name. Sent only together with `app`. */
  action?: string;
  children?: ReactNode;
}) => {
  const value = useMemo(
    () => ({ catalogue, fieldContext, pickerLabels, app, action }),
    [catalogue, fieldContext, pickerLabels, app, action]
  );
  return <TemplateCatalogueContext.Provider value={value}>{children}</TemplateCatalogueContext.Provider>;
};

/** The template catalogue of the fields here, if a host gave one (`TemplateCatalogueProvider`). */
export const useTemplateCatalogue = (): ITemplateCatalogue | undefined =>
  useContext(TemplateCatalogueContext).catalogue;

/** The words of the template picker of the fields here, if a host gave them (`TemplateCatalogueProvider`). */
export const useTemplatePickerLabels = (): Partial<ITemplatePickerLabels> | undefined =>
  useContext(TemplateCatalogueContext).pickerLabels;

/** Where the fields here are, if a host said (`TemplateCatalogueProvider`). */
export const useTemplateFieldContext = (): ITemplateFieldContext | undefined =>
  useContext(TemplateCatalogueContext).fieldContext;

/** The action the fields here configure, by its registered names, if a host said (`TemplateCatalogueProvider`). */
export const useHostAction = (): { app?: string; action?: string } => {
  const { app, action } = useContext(TemplateCatalogueContext);
  return { app, action };
};
