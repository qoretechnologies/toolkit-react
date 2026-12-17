// Copyright 2026 Qore Technologies, s.r.o.
/**
 * The one model of what a field can refer to (templates are offered as a Qog's are, as a
 * hierarchy, in one picker for a rich-text field and a DPQL field alike): its templates (`$…`) and, in a DPQL
 * field, the record's fields (`@…`), as a tree of nodes. Every list that offers them reads this model - the picker
 * browsed level by level (`TemplatePicker`), and the rows typing offers at the caret (`templateSearchItems`) - so
 * a template is found, named and drawn the same wherever it is offered.
 *
 * A node is a group (it has members: a Qog state, a record) or a template; a group whose members all go on from
 * one reference (`$data:receive_order.…`) stands for that reference (`reference`), which is what typing reaches it
 * by. A node with members may be a value as well (a record taken whole): it then has a `value` too.
 */
import { DEFAULT_REQRAFT_LABELS, reqraftLabels } from './reqraftLabels';
import type { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { templateBaseType, templateType } from './templateType';
import type { ITemplateCatalogueContext } from './templateCatalogue';
import { recordFieldOfTemplate } from './recordFieldTemplate';
import { descriptionBeyondItsName } from './fieldDescription';

/** What a node is, as its row says it: the badge a row carries and the icon it is drawn with. */
export type TTemplateNodeKind =
  | 'group'
  | 'state'
  | 'context'
  | 'config'
  | 'variable'
  | 'field'
  | 'template'
  | 'function'
  | 'keyword'
  /** One of the field's own choices (a yes / no, a fixed value): a word to pick, not a value from elsewhere. */
  | 'choice';

/** What a row says a node is, in words. A group says nothing: its members do. */
export const TEMPLATE_NODE_KIND_LABELS: Record<TTemplateNodeKind, string | undefined> = {
  group: undefined,
  // a choice is the field's own word: no tag says what it is
  choice: undefined,
  ...DEFAULT_REQRAFT_LABELS.templateTree.kinds,
};

/** What a row says a node is, in the host's words (`setReqraftLabels`). */
export const templateNodeKindLabel = (kind: TTemplateNodeKind): string | undefined =>
  kind === 'group' || kind === 'choice' ? undefined : reqraftLabels().templateTree.kinds[kind];

/** A catalogue row, as far as the tree reads it: a reqore dropdown item with a host's extras. */
export interface ITemplateCatalogueRow {
  label?: unknown;
  value?: unknown;
  badge?: unknown;
  description?: unknown;
  /** Where it comes from, as the host says (`withTemplateSources`). */
  source?: unknown;
  disabled?: boolean;
  metadata?: Record<string, unknown>;
  items?: ITemplateCatalogueRow[];
  /** Members a host gives only when they are asked for - a Qog state's data, fetched when the state is opened. */
  loadItems?: () => Promise<ITemplateCatalogueRow[]>;
}

export interface ITemplateNode {
  /** Unique in its tree: the indexes of its path. */
  id: string;
  label: string;
  /** What is written for it, where it is a value: a template (`$data:{a.b}`) or a field (`@name`). */
  value?: string;
  /**
   * The reference it stands for, without braces: a template's value (`$data:a.b`), or the reference all of a
   * group's members go on from (`$data:a`). Typing reaches a node by it. None for a group of unrelated members
   * (Context Data).
   */
  reference?: string;
  kind: TTemplateNodeKind;
  /** Its type and the base type of its values (`templateType`), for a template. */
  type?: string;
  baseType?: string;
  /** What it is, in its own words. */
  description?: string;
  /** Where it comes from, as its host says. */
  source?: string;
  /** The names of the groups it is in, outermost first. */
  trail: string[];
  /** The ids of the groups it is in, outermost first. */
  trailIds: string[];
  /**
   * Taken, it is written as text and what is in it is completed next, as typing goes on into it: a template context
   * the language server offers (`$timestamp:`), whose values only the server knows.
   */
  continues?: boolean;
  children?: ITemplateNode[];
  /** Its members, asked for when it is opened or searched into, where its host gives them only then. */
  loadChildren?: () => Promise<ITemplateNode[]>;
  /**
   * A template that stands for a hash of any keys (`$dynamic:*`): what it holds is known only when it runs, so a
   * key is written for it (`$dynamic:order.id`) rather than chosen.
   */
  writesKey?: boolean;
  /**
   * Taken whole by its row, in a control that cannot be typed into, where the only other way to write one of its
   * free keys is to ask for it: its Key action (`TemplateBrowser`).
   */
  offersKey?: boolean;
  /**
   * A group that is a value of its own - a record, a Qog state's data - and can be taken whole where the field it is
   * picked for takes one (a field of any type, a hash): its "Use". Never a scalar field's: its catalogue marks the
   * groups whose value does not fit it (`filterTemplatesByType` takes their "select whole" away).
   */
  takesWhole?: boolean;
  disabled?: boolean;
  /** The catalogue row it was read from, for a host that needs its own metadata back. */
  row?: ITemplateCatalogueRow;
  /** The context of the field's template catalogue it is (`withTemplateCatalogue`): what Qorus says of it. */
  catalogue?: ITemplateCatalogueContext;
  /**
   * Which of the tree's own groups it is, where it is one: the record's fields or the template contexts. Code finds a
   * group by this, never by its label, which is the host's word and may be in any language.
   */
  group?: TTemplateTreeGroup;
}

/** The groups a template tree adds of its own (`ITemplateNode.group`). */
export type TTemplateTreeGroup = 'recordFields' | 'templateContexts';

const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() ? value : undefined;

/** A reference as it reads without its braces: `$data:{a.b}` and `$data:a.b` are one reference. */
export const unbracedReference = (reference: string): string => reference.replace(/[{}]/g, '');

const VARIABLE_CONTEXTS = new Set(['localvar', 'globalvar', 'autovar', 'var', 'transient']);
const CONTEXT_CONTEXTS = new Set([
  'local',
  'timestamp',
  'dynamic',
  'static',
  'temp',
  'step',
  'state',
  'test',
  'env',
  'foreach',
  'for',
  'fsminput',
]);

/** What a reference is, by its context: `$data:` a Qog state's data, `$config:` a config item, `@` a field. */
export const templateNodeKindOf = (reference: string | undefined): TTemplateNodeKind => {
  if (!reference) {
    return 'template';
  }
  if (reference.startsWith('@')) {
    return 'field';
  }
  const context = /^\$([\w-]+):/.exec(reference)?.[1];
  if (!context) {
    return 'template';
  }
  if (context === 'data') {
    return 'state';
  }
  if (context === 'config') {
    return 'config';
  }
  if (context === 'record') {
    return 'field';
  }
  if (VARIABLE_CONTEXTS.has(context)) {
    return 'variable';
  }
  return CONTEXT_CONTEXTS.has(context) ? 'context' : 'template';
};

/**
 * The reference every one of `references` goes on from, ending before a `.` (`$data:a` for `$data:a.b` and
 * `$data:a.c`); none where they share no such start (`$local:x` and `$timestamp:y`).
 */
const sharedReference = (references: string[]): string | undefined => {
  if (!references.length) {
    return undefined;
  }
  let shared = references[0];
  for (const reference of references.slice(1)) {
    let i = 0;
    while (i < shared.length && i < reference.length && shared[i] === reference[i]) {
      i++;
    }
    shared = shared.slice(0, i);
  }
  /* What all of them start with, cut back to a whole step: the members of `$data:a` all start `$data:a.`, and a
     group whose members are one template stands for that template's parent. */
  const dot = shared.lastIndexOf('.');
  if (dot <= 0) {
    return undefined;
  }
  const reference = shared.slice(0, dot);
  return /^\$[\w-]+:./.test(reference) || /^@./.test(reference) ? reference : undefined;
};

const writesKey = (value: string | undefined): boolean => !!value && /:\*$/.test(value);

/** A node and its members from a catalogue row. */
const nodeOf = (
  row: ITemplateCatalogueRow,
  id: string,
  trail: string[],
  trailIds: string[],
  wholeRecords?: boolean
): ITemplateNode => {
  const value = text(row.value);
  const label = text(row.label) ?? value ?? '';
  const childTrail = [...trail, label];
  const childTrailIds = [...trailIds, id];
  const children =
    Array.isArray(row.items) ?
      row.items.map((child, index) =>
        nodeOf(child, `${id}.${index}`, childTrail, childTrailIds, wholeRecords)
      )
    : undefined;
  const memberReferences = (children ?? [])
    .map((child) => child.reference)
    .filter((reference): reference is string => !!reference);
  const reference =
    value ? unbracedReference(value)
    : children?.length ? sharedReference(memberReferences)
    : undefined;
  const isGroup = !!children?.length || !!row.loadItems;
  const node: ITemplateNode = {
    id,
    label,
    value,
    reference,
    kind:
      value ? templateNodeKindOf(value)
      : isGroup ? 'group'
      : templateNodeKindOf(reference),
    type: value ? templateType(row) : undefined,
    baseType: value ? templateBaseType(row) : undefined,
    // what it is, else its example as written (`exampleMarkdown`, a code span), else what the row says
    description:
      text(row.metadata?.description) ??
      text(row.metadata?.exampleMarkdown) ??
      text(row.description),
    source: text(row.source),
    trail,
    trailIds,
    disabled: row.disabled,
    writesKey: writesKey(value),
    row,
  };
  if (children?.length) {
    node.children = children;
  }
  if (row.loadItems) {
    const load = row.loadItems;
    node.loadChildren = async () =>
      (await load()).map((child, index) =>
        nodeOf(child, `${id}.${index}`, childTrail, childTrailIds, wholeRecords)
      );
  }
  // a group of one context's data says it is that context's: a Qog state's members are its data
  if (node.kind === 'group' && reference) {
    const membersKind = templateNodeKindOf(reference);
    if (membersKind !== 'template') {
      node.kind = membersKind;
    }
  }
  /* Taken whole: a record that is a value of its own, where its catalogue keeps its "select whole" (a type filter
     takes it away where the record's value does not fit the field) and the field takes records at all; a Qog
     state's data, written `$data:{state}`, where the field takes records (`wholeRecords`). */
  if (isGroup) {
    const keepsWhole = !('leftAction' in row) || !!(row as { leftAction?: unknown }).leftAction;
    if (value) {
      node.takesWhole = wholeRecords !== false && keepsWhole;
    } else if (wholeRecords && reference && /^\$data:[^.{}]+$/.test(reference)) {
      node.value = `$data:{${reference.slice('$data:'.length)}}`;
      node.type = 'hash';
      node.takesWhole = true;
    }
  }
  return node;
};

/** A record's field, as a DPQL session describes it (`dpql/setContext`). */
export interface ITemplateTreeField {
  display_name?: string;
  short_desc?: string;
  desc?: string;
  type?: { name?: string; fields?: Record<string, ITemplateTreeField> } | string | string[];
  /** The fields of a field that is a record of its own (`@customer.name`), as its type's or its own. */
  fields?: Record<string, ITemplateTreeField>;
}

/**
 * The English name of the group a DPQL field's record fields are listed under.
 * @deprecated The group is named in the host's words (`reqraftLabels().templateTree.recordFields`) and found by its
 * `group` ('recordFields'), never by this label.
 */
export const RECORD_FIELDS_LABEL = DEFAULT_REQRAFT_LABELS.templateTree.recordFields;

export interface ITemplateTreeOptions {
  /** The record's fields, written as `@<name>`: listed as a group of their own, beside the templates. */
  fields?: Record<string, ITemplateTreeField>;
  /**
   * Whether the field takes a record whole (a field of any type, a hash, an expression): a record and a Qog state's
   * data are offered whole ("Use") as well as opened. `false` for a scalar field: they are only opened. Not given:
   * a record is offered whole where its catalogue keeps its "select whole", and a state is not.
   */
  wholeRecords?: boolean;
  /** A lone group kept whole, for a host that adds groups of its own and opens it after (`openLoneGroup`). */
  keepLoneGroup?: boolean;
}

/** The nodes of a record's fields, each a group of its own fields where it is a record (`@customer.name`). */
const fieldNodes = (
  fields: Record<string, ITemplateTreeField>,
  parentId: string,
  trail: string[],
  prefix: string
): ITemplateNode[] =>
  Object.keys(fields).map((name, index) => {
    const field = fields[name];
    const value = prefix === '@' ? fieldReference(name) : `${prefix}.${name}`;
    /* named by its key, as it is written (`@name`) and as its chip names it ("record: name"); its display name
       and description say what it is */
    const said = [
      field?.display_name && field.display_name !== name ? field.display_name : undefined,
      descriptionBeyondItsName(field?.short_desc ?? field?.desc, field?.display_name || name),
    ].filter(Boolean);
    const id = `${parentId}.${index}`;
    const members =
      field?.fields ??
      (typeof field?.type === 'object' && !Array.isArray(field.type) ?
        field.type.fields
      : undefined);
    return {
      id,
      label: name,
      value,
      reference: value,
      kind: 'field' as const,
      type: fieldTypeName(field?.type),
      description: said.length ? said.join(': ') : undefined,
      trail,
      trailIds: [
        ...trail.map((_, at) =>
          parentId
            .split('.')
            .slice(0, at + 1)
            .join('.')
        ),
      ],
      ...(members && Object.keys(members).length ?
        { children: fieldNodes(members, id, [...trail, name], value), takesWhole: true }
      : {}),
    };
  });

const fieldTypeName = (type: ITemplateTreeField['type']): string | undefined =>
  typeof type === 'string' ? type
  : Array.isArray(type) ? type.join(' or ')
  : type?.name;

/**
 * A record field's key as DPQL writes it (`DpqlSerializer::fieldReferenceForKey`): bare where the tokenizer reads it
 * bare and it has no dot (`@name`); else quoted, its dots escaped (`AbstractDataProvider::escapeFieldPathKey`), then
 * its quotes and its backslashes but those before a dot (`DpqlSerializer::escapeFieldPath`): `@"order-id"`,
 * `@"Unit\\.Price"`.
 */
export const fieldReference = (key: string): string => {
  if (/^[\p{L}_][\p{L}\p{M}\p{N}_]*$/u.test(key)) {
    return `@${key}`;
  }
  const path = key.replace(/\\/g, '\\\\').replace(/\./g, '\\.');
  let written = '';
  for (let i = 0; i < path.length; i++) {
    const char = path[i];
    written +=
      char === '"' ? '\\"'
      : char === '\\' ?
        path[i + 1] === '.' ?
          '\\'
        : '\\\\'
      : char;
  }
  return `@"${written}"`;
};

/**
 * The tree of what a field can refer to: its templates as their catalogue nests them, and the record's fields as
 * a group of their own. A catalogue of one group is opened for the author: its members are the tree's top
 * (`templateItemsToShow`).
 */
export const templateTree = (
  templates?: IReqoreFormTemplates | { items?: unknown[] },
  { fields, wholeRecords, keepLoneGroup }: ITemplateTreeOptions = {}
): ITemplateNode[] => {
  const rows = (templates?.items ?? []) as ITemplateCatalogueRow[];
  const roots = rows
    .filter((row) => !(row as { divider?: boolean }).divider)
    .map((row, index) => nodeOf(row, String(index), [], [], wholeRecords));
  /* A field the catalogue already lists as its `$record:{…}` template is that field: listed once, where the host
     lists it and as the host writes it, with what the record says of it where the host says nothing (in
     the host's Sheet Contract Review, "Fields of the row" and Record fields held the same fields). */
  const listed =
    fields && Object.keys(fields).length ?
      recordFieldNodes(roots)
    : new Map<string, ITemplateNode>();
  const merged =
    listed.size ? roots.map((root) => withRecordFieldsSaid(root, listed, fields ?? {})) : roots;
  const unlisted = Object.fromEntries(
    Object.entries(fields ?? {}).filter(([name]) => !listed.has(name))
  );
  if (Object.keys(unlisted).length) {
    const id = String(merged.length);
    const trail = [reqraftLabels().templateTree.recordFields];
    merged.push({
      id,
      label: reqraftLabels().templateTree.recordFields,
      reference: undefined,
      kind: 'field',
      group: 'recordFields',
      description: reqraftLabels().templateTree.recordFieldsDescription,
      trail: [],
      trailIds: [],
      children: fieldNodes(unlisted, id, trail, '@'),
    });
  }
  return keepLoneGroup ? merged : openLoneGroup(merged);
};

/** The catalogue's nodes that are a record field's template (`$record:{pos}`), by the field they name. */
const recordFieldNodes = (roots: ITemplateNode[]): Map<string, ITemplateNode> => {
  const out = new Map<string, ITemplateNode>();
  for (const node of allTemplateNodes(roots)) {
    const field = node.value ? recordFieldOfTemplate(node.value) : undefined;
    if (field !== undefined && !out.has(field)) {
      out.set(field, node);
    }
  }
  return out;
};

/** `node` and its members, each record field's template given its field's type and description where it has none. */
const withRecordFieldsSaid = (
  node: ITemplateNode,
  listed: Map<string, ITemplateNode>,
  fields: Record<string, ITemplateTreeField>
): ITemplateNode => {
  const field = node.value ? recordFieldOfTemplate(node.value) : undefined;
  const said = field !== undefined && listed.get(field) === node ? fields[field] : undefined;
  const description =
    said &&
    [
      said.display_name && said.display_name !== field ? said.display_name : undefined,
      descriptionBeyondItsName(said.short_desc ?? said.desc, said.display_name || field),
    ]
      .filter(Boolean)
      .join(': ');
  return {
    ...node,
    ...(said && !node.type && fieldTypeName(said.type) ? { type: fieldTypeName(said.type) } : {}),
    ...(said && !node.description && description ? { description } : {}),
    ...(node.children ?
      { children: node.children.map((child) => withRecordFieldsSaid(child, listed, fields)) }
    : {}),
  };
};

/**
 * A lone group opened: where it is the only one, its members are what there is to choose from. Where there are
 * others - the record's fields, what the language server completes - it is kept whole, under its name (opened instead,
 * "Order data"'s templates stood loose beside Record fields), so a host that adds groups opens it
 * only once they are added (`keepLoneGroup`).
 */
export const openLoneGroup = (roots: ITemplateNode[]): ITemplateNode[] =>
  roots.length === 1 && roots[0].children?.length && !roots[0].value ?
    roots[0].children.map((child) => lift(child, roots[0].id))
  : roots;

/** A node with the group above it taken off its trail, as it is when that group is opened for the author. */
const lift = (node: ITemplateNode, liftedId: string): ITemplateNode => {
  const at = node.trailIds.indexOf(liftedId);
  const trail = at < 0 ? node.trail : node.trail.slice(at + 1);
  const trailIds = at < 0 ? node.trailIds : node.trailIds.slice(at + 1);
  return {
    ...node,
    trail,
    trailIds,
    ...(node.children ? { children: node.children.map((child) => lift(child, liftedId)) } : {}),
  };
};

/** Every node of the tree, depth first, as far as it is loaded. */
export const allTemplateNodes = (roots: ITemplateNode[]): ITemplateNode[] => {
  const out: ITemplateNode[] = [];
  const walk = (nodes: ITemplateNode[] | undefined) => {
    for (const node of nodes ?? []) {
      out.push(node);
      walk(node.children);
    }
  };
  walk(roots);
  return out;
};

/** The node with `id`, if the tree has it loaded. */
export const templateNodeById = (
  roots: ITemplateNode[],
  id: string | undefined
): ITemplateNode | undefined =>
  id === undefined ? undefined : allTemplateNodes(roots).find((node) => node.id === id);

/**
 * The node a written reference is: its value in either spelling (`$data:{a.b}`, `$data:a.b`), or one of the other
 * spellings its catalogue row answers to (`metadata.aliasValues`).
 */
export const templateNodeFor = (
  roots: ITemplateNode[],
  written: string
): ITemplateNode | undefined => {
  const reference = unbracedReference(written);
  return allTemplateNodes(roots).find(
    (node) =>
      (!!node.value && (node.value === written || node.reference === reference)) ||
      (Array.isArray(node.row?.metadata?.aliasValues) &&
        (node.row.metadata.aliasValues as unknown[]).some(
          (alias) =>
            typeof alias === 'string' &&
            (alias === written || unbracedReference(alias) === reference)
        ))
  );
};

/**
 * The nodes a reference being typed reaches (`$`, `$d`, `$data:`, `$data:receive_order.`, `@na`), as typing
 * narrows them: each node whose reference starts with what is typed, and not the members of one that does - the
 * group is offered, and opened for its members. `$d` and `$data` offer the states; `$data:` offers them too;
 * `$data:receive_order.` offers that state's data. Nothing that does not go on from what is typed is offered.
 */
export const searchTemplateReferences = (
  roots: ITemplateNode[],
  typed: string
): ITemplateNode[] => {
  const written = unbracedReference(typed).toLowerCase();
  /* `@` names a field of the record, as `$record:` does: a field the catalogue lists as a template
     (`$record:{pos}`) is reached by `@po` too. */
  const wanted = written.startsWith('@') ? [written, `$record:${written.slice(1)}`] : [written];
  const out: ITemplateNode[] = [];
  const walk = (nodes: ITemplateNode[] | undefined) => {
    for (const node of nodes ?? []) {
      const reference = node.reference?.toLowerCase();
      /* a context written whole (`$local:`) is gone into: what is in it is offered, not the context again
         (its catalogue's contexts are nodes of their own, `withTemplateCatalogue`) */
      if (node.catalogue && reference && wanted.includes(reference)) {
        walk(node.children);
        continue;
      }
      if (
        reference &&
        wanted.some((each) => reference.startsWith(each)) &&
        (node.value || node.children?.length || node.loadChildren)
      ) {
        out.push(node);
        continue;
      }
      // into a group that what is typed may go on into: one of unrelated members, or one it is typed past
      if (node.children && (!reference || wanted.some((each) => each.startsWith(reference)))) {
        walk(node.children);
      }
    }
  };
  walk(roots);
  return out;
};

/** Whether every word of `query` starts a word of `text`, or `text` holds it whole. */
const matchesWords = (text: string, query: string): boolean => {
  const haystack = text.toLowerCase();
  const words = haystack.split(/[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word) || words.some((each) => each.startsWith(word)));
};

/**
 * The nodes a search box's words find, at any depth under `within` (the tree's top when not given): a reference
 * (`$`, `@`) as typing finds it, anything else by the names of the node and the groups it is in, its value, its
 * type and its description. Its members are not listed beside a group that is found: it is opened for them.
 */
export const searchTemplateTree = (
  roots: ITemplateNode[],
  query: string,
  within?: ITemplateNode
): ITemplateNode[] => {
  const scope = within?.children ?? roots;
  const trimmed = query.trim();
  if (!trimmed) {
    return scope;
  }
  if (/^[$@]/.test(trimmed)) {
    return searchTemplateReferences(scope, trimmed);
  }
  const out: ITemplateNode[] = [];
  const walk = (nodes: ITemplateNode[] | undefined) => {
    for (const node of nodes ?? []) {
      const searched = [
        node.label,
        node.value,
        node.type,
        node.description,
        node.source,
        ...node.trail,
      ]
        .filter(Boolean)
        .join(' ');
      /* Found by all of its words, and by its own name for at least one of them: a group's members all have the
         group's name in their trail, and are found under it, not beside it. */
      const ownName = `${node.label} ${node.value ? (referenceSteps(node.value).pop() ?? '') : ''}`;
      if (
        matchesWords(searched, trimmed) &&
        trimmed.split(/\s+/).some((word) => matchesWords(ownName, word))
      ) {
        out.push(node);
        continue;
      }
      walk(node.children);
    }
  };
  walk(scope);
  return out;
};

/**
 * A reference's name as a chip says it: the outermost group, the last two steps, and "…" for the steps between
 * (`Receive order › … › address › city`); up to three steps are said whole. Its whole path is the chip's hover.
 */
export const chipPathLabel = (trail: string[], label: string): string => {
  const steps = [...trail.filter(Boolean), label];
  return steps.length <= 3 ? steps.join(' › ') : [steps[0], '…', ...steps.slice(-2)].join(' › ');
};

/** The steps a reference no catalogue lists is written in (`$data:{a.b.c}` → `a`, `b`, `c`), for its chip's name. */
export const referenceSteps = (written: string): string[] => {
  const reference = unbracedReference(written);
  const body = reference.replace(/^\$[\w-]+:/, '').replace(/^@/, '');
  return body.split('.').filter(Boolean);
};

/** The members of `node`, asking its host for them where they come only when asked; its members as loaded. */
export const loadTemplateChildren = async (node: ITemplateNode): Promise<ITemplateNode[]> => {
  if (node.children) {
    return node.children;
  }
  if (!node.loadChildren) {
    return [];
  }
  const children = await node.loadChildren();
  node.children = children;
  return children;
};

interface ICatalogueIndex {
  roots: ITemplateNode[];
  byRow: Map<ITemplateCatalogueRow, ITemplateNode>;
  byId: Map<string, ITemplateNode>;
}

/* A catalogue's tree, kept for as long as the catalogue: a form hands the same catalogue to every row it draws, and
   each chip asks for its name on every render. */
const CATALOGUE_INDEXES = new WeakMap<object, ICatalogueIndex>();

const catalogueIndex = (
  templates: IReqoreFormTemplates | { items?: unknown[] }
): ICatalogueIndex => {
  let index = CATALOGUE_INDEXES.get(templates);
  if (!index) {
    const roots = templateTree(templates);
    const nodes = allTemplateNodes(roots);
    index = {
      roots,
      byRow: new Map(nodes.filter((node) => node.row).map((node) => [node.row, node])),
      byId: new Map(nodes.map((node) => [node.id, node])),
    };
    CATALOGUE_INDEXES.set(templates, index);
  }
  return index;
};

/**
 * Where a catalogue row is, for its chip and its hover: the names of the groups it is in that are data it is part
 * of (`data`: a Qog state, a record - what a chip says before its name), and of every group it is in (`all`: with
 * the groups that only gather templates, such as Context Data - what its hover says).
 */
export const catalogueRowTrail = (
  templates: IReqoreFormTemplates | { items?: unknown[] } | undefined,
  row: unknown
): { data: string[]; all: string[] } => {
  if (!templates || !row || typeof row !== 'object') {
    return { data: [], all: [] };
  }
  const index = catalogueIndex(templates);
  const node = index.byRow.get(row as ITemplateCatalogueRow);
  if (!node) {
    return { data: [], all: [] };
  }
  const ancestors = node.trailIds.map((id) => index.byId.get(id)).filter(Boolean);
  return {
    data: ancestors.filter((ancestor) => !!ancestor.reference).map((ancestor) => ancestor.label),
    all: node.trail,
  };
};

/**
 * Where a template's value comes from, which its color says (`getTemplateTagStyle`), the same on its chip, its row's
 * badge and its hover: `info` is any other value, an app's or a step's output, whose chip is the plain one.
 */
export type TTemplateIntent = 'success' | 'custom1' | 'info';

/**
 * What each color a template is drawn in means, as its hover says it, so a reader need not
 * guess what the colors mean: green is the data of the event that starts the Qog, purple a value Qorus gives, the
 * plain chip any other template (which its hover does not need to say).
 */
export const TEMPLATE_INTENT_MEANINGS: Record<TTemplateIntent, string> =
  DEFAULT_REQRAFT_LABELS.templateTree.intentMeanings;

/** The color a catalogue row's template is drawn in: its own metadata's, else its first member's. */
export const templateRowIntent = (
  metadata: Record<string, unknown> | undefined
): TTemplateIntent =>
  metadata?.isEventTrigger ? 'success'
  : metadata?.builtIn ? 'custom1'
  : 'info';

/** The color a node is drawn in: its row's, or for a group, that of the first of its members that has one. */
export const templateNodeIntent = (node: ITemplateNode): TTemplateIntent => {
  const metadata = node.row?.metadata;
  if (metadata && (metadata.isEventTrigger || metadata.builtIn || node.value)) {
    return templateRowIntent(metadata);
  }
  const member = node.children?.find((child) => child.row?.metadata);
  return member ? templateNodeIntent(member) : templateRowIntent(metadata);
};

/* A catalogue's tree with each Qog state's data a value of its own (`$data:{state}`), kept for as long as the
   catalogue, for the name of a state taken whole. */
const WHOLE_STATE_TREES = new WeakMap<object, ITemplateNode[]>();

/**
 * The group a reference stands for whole, where no row of the catalogue is it: a Qog state's data taken whole
 * (`$data:{receive_order}`) is named by its state ("Receive order"), its whole path its hover's.
 */
export const catalogueGroupFor = (
  templates: IReqoreFormTemplates | { items?: unknown[] } | undefined,
  written: string
): { label: string; path: string; row?: ITemplateCatalogueRow } | undefined => {
  if (!templates) {
    return undefined;
  }
  let roots = WHOLE_STATE_TREES.get(templates);
  if (!roots) {
    roots = templateTree(templates, { wholeRecords: true });
    WHOLE_STATE_TREES.set(templates, roots);
  }
  const node = templateNodeFor(roots, written);
  return node && (node.children?.length || node.loadChildren) ?
      { label: node.label, path: [...node.trail, node.label].join(' › '), row: node.row }
    : undefined;
};

/**
 * Whether a reference names nothing the field is given (a half-typed reference was left
 * standing as if it were one): a reference into a context whose templates the catalogue lists, every one, which
 * none of them is. A context the catalogue lists nothing of, or one whose keys are written freely (`$dynamic:*`),
 * or a part of the catalogue not loaded yet, says nothing either way.
 */
export const referenceNamesNothing = (roots: ITemplateNode[], written: string): boolean => {
  const reference = unbracedReference(written);
  const context = /^(\$[\w-]+:)./.exec(reference)?.[1];
  if (!context || context === '$record:') {
    return false;
  }
  const nodes = allTemplateNodes(roots);
  const inContext = nodes.filter(
    (node) =>
      node.reference?.startsWith(context) ||
      (typeof node.value === 'string' && node.value.startsWith(context))
  );
  // keys written freely: a template of any keys, or a context of the catalogue that says it holds them
  if (
    !inContext.length ||
    inContext.some((node) => node.writesKey || node.catalogue?.free_form_keys)
  ) {
    return false;
  }
  if (templateNodeFor(roots, written)) {
    return false;
  }
  // inside a group whose members are not loaded yet: not known to be nothing
  return !inContext.some(
    (node) =>
      !!node.loadChildren &&
      !node.children?.length &&
      !!node.reference &&
      reference.startsWith(`${unbracedReference(node.reference)}.`)
  );
};

/** What a diagnostic says of a reference that names nothing here. */
export const referenceNamesNothingMessage = (written: string): string =>
  reqraftLabels().templateTree.referenceNamesNothing(written);

/** The context a reference is in, with its `$` and `:` (`$data:` of `$data:receive_order.event_type`). */
export const templateContextOf = (reference: string | undefined): string | undefined =>
  reference ? /^(\$[\w-]+:)/.exec(unbracedReference(reference))?.[1] : undefined;

/**
 * The template contexts of the tree a `$` and what follows it start (a `$` lists the contexts): each
 * context its nodes are in (`$data:`, `$local:`, ...), as a node of its own whose members are its first nodes, in
 * the order the tree lists them. Taking one writes it and goes on to what is in it.
 */
/**
 * The template contexts Qorus reads as a hash, `*` the whole of it (UserApi `expandOneVariable()`: the contexts read
 * with `getHashDotValue()`, which gives the whole hash for `*`, and those with a `"*"` case of their own; an argument
 * `*` is read by `_priv_get_template_arg()`: `\*|\w+[\w.]*`). A context of these is a container: used whole as
 * `$<context>:*` where the field takes a record.
 */
export const WHOLE_TEMPLATE_CONTEXTS = new Set([
  'autovar',
  'config',
  'data',
  'dynamic',
  'env',
  'for',
  'foreach',
  'fsminput',
  'globalvar',
  'local',
  'localvar',
  'record',
  'static',
  'transient',
  'var',
  'xconfig',
]);

/** The whole of a context, as Qorus writes it: `$data:*`. */
export const wholeContextValue = (context: string) => `${context}*`;

export const templateContextsOf = (
  roots: ITemplateNode[],
  partial = '',
  wholeRecords?: boolean
): ITemplateNode[] => {
  const wanted = partial.toLowerCase();
  /* the field's catalogue says which contexts it can use, and what each is (`withTemplateCatalogue`): those, as
     it lists them - none guessed from the field's own templates */
  const catalogued = roots
    .find((node) => node.id === 'contexts')
    ?.children?.filter((node) => node.catalogue);
  if (catalogued?.length) {
    return catalogued.filter((node) => node.catalogue!.name.toLowerCase().startsWith(wanted));
  }
  const contexts = new Map<string, ITemplateNode[]>();
  const nodes = allTemplateNodes(roots);
  const byId = new Map(nodes.map((node) => [node.id, node]));
  for (const node of nodes) {
    const context = templateContextOf(node.reference);
    if (!context || context === '$record:' || !context.slice(1).toLowerCase().startsWith(wanted))
      continue;
    const members = contexts.get(context) ?? [];
    // its first nodes: none whose group is in the same context already
    const group =
      node.trailIds.length ? byId.get(node.trailIds[node.trailIds.length - 1]) : undefined;
    if (!group || templateContextOf(group.reference) !== context) members.push(node);
    contexts.set(context, members);
  }
  return Array.from(contexts.entries()).map(([context, members]) => {
    const groups = Array.from(new Set(members.map((member) => member.trail[0] ?? member.label)));
    // used whole where the field takes a record and Qorus reads the context whole (`WHOLE_TEMPLATE_CONTEXTS`)
    const whole = wholeRecords !== false && WHOLE_TEMPLATE_CONTEXTS.has(context.slice(1, -1));
    return {
      id: `context:${context}`,
      label: context,
      reference: context,
      kind: 'context' as const,
      description: groups.join(' · '),
      trail: [],
      trailIds: [],
      children: members,
      ...(whole ? { value: wholeContextValue(context), takesWhole: true } : {}),
    };
  });
};

/** An LSP completion item, as far as the picker reads one. */
interface IServerCompletion {
  label: string;
  kind?: number;
  insertText?: string;
  textEdit?: { newText?: string };
  detail?: string;
  documentation?: string | { value?: string };
}

const serverGroups = (): Array<{
  id: string;
  label: string;
  kind: TTemplateNodeKind;
  description: string;
}> => {
  const words = reqraftLabels().templateTree;
  return [
    {
      id: 'contexts',
      label: words.templateContexts,
      kind: 'context',
      description: words.serverContextsDescription,
    },
    {
      id: 'functions',
      label: words.functions,
      kind: 'function',
      description: words.functionsDescription,
    },
    {
      id: 'keywords',
      label: words.valuesAndKeywords,
      kind: 'keyword',
      description: words.valuesAndKeywordsDescription,
    },
  ];
};

/**
 * The template picker's roots: the field's own (`templateTree`) and what the language server completes where a
 * value can be written (every completion there is, in the picker too: the picker and typing offer the same
 * set). The record's fields the server knows join the
 * field's Record fields group (once each); the server's template contexts (each written and gone on from), its
 * functions and its values and keywords are groups of their own.
 */
/** `node` and its members under another group: ids of their own (`prefix.`), its trail that group's. */
const rehomed = (
  node: ITemplateNode,
  prefix: string,
  trail: string[],
  trailIds: string[]
): ITemplateNode => ({
  ...node,
  id: `${prefix}.${node.id}`,
  trail,
  trailIds,
  ...(node.children ?
    {
      children: node.children.map((child) =>
        rehomed(child, prefix, [...trail, node.label], [...trailIds, `${prefix}.${node.id}`])
      ),
    }
  : {}),
});

/**
 * The English name of the picker's group of template contexts.
 * @deprecated The group is named in the host's words (`reqraftLabels().templateTree.templateContexts`) and found by
 * its `group` ('templateContexts'), never by this label.
 */
export const TEMPLATE_CONTEXTS_LABEL = DEFAULT_REQRAFT_LABELS.templateTree.templateContexts;

/**
 * The picker's roots with the template contexts of the field's own templates as a group of their own (every
 * container that can be used has Use, and the picker offers what typing offers): each
 * context - `$local:`, `$data:`, `$dynamic:` - a container of what is in it, used whole as `$<context>:*` where the
 * value takes a record. Where there is more than one context; one alone is the field's group already.
 */
export const withTemplateContexts = (
  roots: ITemplateNode[],
  wholeRecords?: boolean
): ITemplateNode[] => {
  const contexts = templateContextsOf(roots, '', wholeRecords);
  /* only where it adds something: a context to take whole (the value takes a record) - for a value that takes no
     record, the same templates again, regrouped */
  if (
    contexts.length < 2 ||
    !contexts.some((context) => context.takesWhole) ||
    roots.some((node) => node.id === 'contexts')
  ) {
    return roots;
  }
  const id = 'contexts';
  const groupLabel = reqraftLabels().templateTree.templateContexts;
  return [
    ...roots,
    {
      id,
      label: groupLabel,
      kind: 'context',
      group: 'templateContexts',
      description: reqraftLabels().templateTree.templateContextsDescription,
      trail: [],
      trailIds: [],
      children: contexts.map((context) => ({
        ...context,
        id: `${id}.${context.id}`,
        trail: [groupLabel],
        trailIds: [id],
        children: (context.children ?? []).map((member) =>
          rehomed(
            member,
            `${id}.${context.id}`,
            [groupLabel, context.label],
            [id, `${id}.${context.id}`]
          )
        ),
      })),
    },
  ];
};

export const withServerCompletions = (
  roots: ITemplateNode[],
  items: IServerCompletion[] | undefined,
  wholeRecords?: boolean
): ITemplateNode[] => {
  if (!items?.length) return withTemplateContexts(roots, wholeRecords);
  const written = (item: IServerCompletion) =>
    item.textEdit?.newText ?? item.insertText ?? item.label;
  const describe = (item: IServerCompletion) =>
    typeof item.documentation === 'string' ?
      item.documentation
    : (item.documentation?.value ?? item.detail);
  const known = new Set(
    allTemplateNodes(roots).flatMap(
      (node) => [node.value, node.reference].filter(Boolean) as string[]
    )
  );
  // a record field the field's catalogue lists as its template (`$record:{pos}`) is known as `@pos` too
  for (const field of Array.from(recordFieldNodes(roots).keys())) {
    known.add(fieldReference(field));
  }
  const fields = items.filter(
    (item) => item.kind === 5 && /^@/.test(written(item)) && !known.has(written(item))
  );
  const contexts = items.filter((item) => /^\$[\w-]+:$/.test(written(item)));
  const functions = items.filter((item) => item.kind === 3 || item.kind === 2);
  const keywords = items.filter(
    (item) =>
      (item.kind === 14 || item.kind === 12 || item.kind === 24) && !/^[$@]/.test(written(item))
  );
  let out = roots;
  const words = reqraftLabels().templateTree;
  if (fields.length) {
    // found by what it is, not by its label: the host may word it in any language
    const fieldGroup = roots.find((node) => node.group === 'recordFields');
    const id = fieldGroup?.id ?? 'server.fields';
    const trail = [fieldGroup?.label ?? words.recordFields];
    const extra: ITemplateNode[] = fields.map((item, index) => ({
      id: `${id}.server.${index}`,
      label: item.label.replace(/^@/, ''),
      value: written(item),
      reference: written(item),
      kind: 'field',
      type: item.detail,
      description: describe(item),
      trail,
      trailIds: [id],
    }));
    out =
      fieldGroup ?
        out.map((node) =>
          node === fieldGroup ? { ...node, children: [...(node.children ?? []), ...extra] } : node
        )
      : [
          ...out,
          {
            id,
            label: words.recordFields,
            kind: 'field',
            group: 'recordFields',
            description: words.recordFieldsDescription,
            trail: [],
            trailIds: [],
            children: extra,
          },
        ];
  }
  /* The template contexts, one group: the field's own (with what is in them) and those only the server offers -
     each a container, gone on into, used whole as the server says (`data`: the contract a Qorus agent is
     building) or as Qorus reads it (`WHOLE_TEMPLATE_CONTEXTS`). */
  out = withTemplateContexts(out, wholeRecords);
  const ownContexts = new Set(templateContextsOf(roots).map((node) => node.reference));
  const serverOnly = contexts.filter((item) => !ownContexts.has(written(item)));
  if (serverOnly.length || ownContexts.size === 1) {
    const id = 'contexts';
    const group = out.find((node) => node.id === id);
    const groupLabel = group?.label ?? words.templateContexts;
    const fromServer = serverOnly.map((item, index): ITemplateNode => {
      const context = written(item);
      const said = ((item as { data?: { use_whole?: boolean } }).data ?? {}) as {
        use_whole?: boolean;
      };
      const whole =
        wholeRecords !== false &&
        (said.use_whole ?? WHOLE_TEMPLATE_CONTEXTS.has(context.slice(1, -1)));
      return {
        id: `${id}.server.${index}`,
        label: context,
        reference: context,
        kind: 'context',
        description: describe(item),
        trail: [groupLabel],
        trailIds: [id],
        continues: true,
        ...(whole ? { value: wholeContextValue(context), takesWhole: true } : {}),
      };
    });
    // a lone context of the field's own joins the group, with what is in it
    const lone =
      !group && ownContexts.size === 1 ?
        templateContextsOf(roots, '', wholeRecords).map((context) => ({
          ...context,
          id: `${id}.${context.id}`,
          trail: [groupLabel],
          trailIds: [id],
          children: (context.children ?? []).map((member) =>
            rehomed(
              member,
              `${id}.${context.id}`,
              [groupLabel, context.label],
              [id, `${id}.${context.id}`]
            )
          ),
        }))
      : [];
    const members = [...(group?.children ?? []), ...lone, ...fromServer].sort((a, b) =>
      a.label.localeCompare(b.label)
    );
    out =
      group ?
        out.map((node) => (node === group ? { ...node, children: members } : node))
      : [
          ...out,
          {
            id,
            label: groupLabel,
            kind: 'context',
            group: 'templateContexts',
            description: words.templateContextsDescription,
            trail: [],
            trailIds: [],
            children: members,
          },
        ];
  }
  const byGroup: Record<string, IServerCompletion[]> = { contexts: [], functions, keywords };
  for (const group of serverGroups()) {
    const members = byGroup[group.id];
    if (!members.length) continue;
    const id = `server.${group.id}`;
    out = [
      ...out,
      {
        id,
        label: group.label,
        kind: group.kind,
        description: group.description,
        trail: [],
        trailIds: [],
        children: members.map((item, index) => ({
          id: `${id}.${index}`,
          label: item.label,
          value: written(item),
          kind: group.kind,
          description: describe(item),
          trail: [group.label],
          trailIds: [id],
          ...(group.id === 'contexts' ? { continues: true, reference: written(item) } : {}),
        })),
      },
    ];
  }
  return out;
};
