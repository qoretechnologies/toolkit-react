export * from './components/form';
// the one model of what a field can refer to: its templates and record fields, as a tree (`TemplatePicker`)
export * from './helpers/templateTree';
export * from './components/log/Log';
export * from './helpers/templateCatalogue';
export * from './helpers/templateCatalogueContext';
// the words a list of templates is read with, which a host that translates its interface passes to `buildTemplates`
export * from './helpers/reqraftLabels';
export * from './helpers/templateListLabels';
// the one builder of a list of templates from the server's payload, grouped by the server's group codes
export {
  buildTemplates,
  DEFAULT_REQRAFT_TEMPLATE_GROUPS,
  getTemplateStateAlias,
  reqraftTemplateGroups,
  setReqraftTemplateGroups,
} from './helpers/templates';
export type {
  IBuildTemplatesOptions,
  IReqraftTemplateGroups,
  ITemplatesPayload,
} from './helpers/templates';
export { stripSensitiveOptions } from './helpers/options';
export {
  validateField,
  validateFieldWithResult,
  isValueSet,
  getTypeFromValue,
  maybeParseYaml,
  hasAllDependenciesFullfilled,
  parseDependency,
  validateOptionWithRequiredGroups,
  unsatisfiedRequiredGroups,
} from './helpers/validations';
export type { IValidationResult } from './helpers/validations';
export { thinScrollbar } from './helpers/scrollbar';
export * from './components/imageLightbox';
export { ReqraftMenu } from './components/menu/Menu';
export type {
  IReqraftMenuItem,
  IReqraftMenuProps,
  TReqraftMenu,
  TReqraftMenuItem,
} from './components/menu/Menu';

export { useFetch } from './hooks/useFetch/useFetch';
export type { IReqraftUseFetch } from './hooks/useFetch/useFetch';
export { useReqraftStorage } from './hooks/useStorage/useStorage';
export type { TReqraftUseStorage } from './hooks/useStorage/useStorage';
export * from './hooks/useWebSocket/useWebSocket';
export {
  initializeReqraft,
  ReqraftProvider,
  ReqraftQueryClient,
} from './providers/ReqraftProvider';
export { currentUserStore as ReqraftCurrentUserStore } from './stores/currentUser/currentUser';
export type {
  ICurrentUser,
  ICurrentUserStore,
  ICurrentUserSupportSession,
} from './stores/currentUser/currentUser';
export {
  fetchConfig,
  isQueryCancelled,
  query,
  queryRaw,
  reqraftApiPath,
  reqraftCacheKey,
  setupFetch,
} from './utils/fetch';
export type {
  IReqraftFetchConfig,
  IReqraftFetchResponse,
  IReqraftQueryConfig,
  IReqraftRawResponse,
  IReqraftRequest,
  IReqraftRequestRefusal,
  IReqraftUnauthorizedInfo,
} from './utils/fetch';
export * from './utils/websocket';
export { ReqraftLspClient } from './utils/lspClient';
export type { IReqraftLspClientOptions } from './utils/lspClient';
export type {
  ILspCompletionItem,
  ILspDiagnostic,
  ILspMarkupContent,
  ILspParameterInformation,
  ILspPosition,
  ILspRange,
  ILspSemanticToken,
  ILspSemanticTokensLegend,
  ILspServerCapabilities,
  ILspSignatureHelp,
  ILspSignatureInformation,
  ILspTextEdit,
  TLspDocumentText,
} from './utils/lspClient.types';
export * from './components/composer';
export * from './components/smartEditor';
export * from './components/dpqlEditor';
export * from './components/qonsoleSmartInput';
export * from './components/supportTicket';
export * from './components/ticketThread';
export * from './components/ticketReferences';
export * from './components/searchFilterBar';
export * from './components/codeSize';
export * from './components/colorValue';
export * from './components/qorusLogo';
// The Qorus type catalogue: the built-in copy of GET /system/qorus-type-info, what a type is called and takes
// (`qorusTypeEntry`: by its name, an optional, soft or complex form of one, or its base type), and what a picker
// that lists every type offers.
export {
  builtInQorusTypes,
  defaultQorusTypes,
  getQorusTypes,
  offeredQorusTypes,
  qorusTypeDisplayName,
  qorusTypeEntry,
  qorusTypeSentenceForm,
  qorusTypeTakesRecords,
  UNKNOWN_TYPE_NAME,
  useQorusTypes,
} from './hooks/useQorusTypes';
export type { IQorusTypeObject, IUseTypes } from './hooks/useQorusTypes';
// A template's type and base type, as a typed member of its row (`metadata.type`, `metadata.baseType`), else the
// row's badge where a host keeps it there: a list of templates says the type in words, never as a badge.
export { templateBaseType, templateType } from './helpers/templateType';
// A list of templates whose values say their type in words, not as a badge: for a host that draws
// its own list of a catalogue's values.
export { sayTemplateTypesInWords } from './helpers/templateItems';
// The words the surrounding form draws types in (the server's catalogue where a form fetched it): for a host that
// draws its own list of values, with `sayTemplateTypesInWords`.
export {
  useTypeLabel,
  useTypeName,
  useTypeSentenceForm,
} from './components/form/typeSentenceForm';
export type { ITemplateTypeRow } from './helpers/templateType';

// First-party tracking, consent and A/B testing (design/TRACKING.md). Also importable
// on its own, without the rest of Reqraft: `@qoretechnologies/reqraft/dist/tracking`
// (the engine, React only) and `@qoretechnologies/reqraft/dist/tracking/ui` (the A/B test UI).
export * from './tracking';
export * from './tracking/ui';
