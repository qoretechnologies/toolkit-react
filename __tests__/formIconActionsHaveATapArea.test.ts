// Copyright 2026 Qore Technologies, s.r.o.
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

/**
 * A form's icon-only actions are small: a row's ⋯, a help ?, a clear ×, a collapse chevron are 20-28px, drawn so on
 * purpose, and a finger misses them. Where the pointer is coarse each takes Reqore's tap area (44px each way, unseen,
 * drawn no larger): a button or a dropdown's `tapArea`, a field's `clearButtonTapArea` for its clear ×, a panel's
 * `collapseButtonProps.tapArea`, a popover button's `componentProps.tapArea`, an action given as an object (a panel's,
 * a table cell's, a menu item's) its own `tapArea`. With a mouse nothing changes.
 *
 * This test reads every form source (not the stories or tests) and fails on such an action without one: an icon
 * with no words beside it, a field with a clear, a collapse button.
 */
const root = join(__dirname, '..');
const FORM = join(root, 'src', 'components', 'form');

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      return sources(path);
    }
    return /\.tsx?$/.test(entry.name) && !/\.(stories|test|d)\.tsx?$/.test(entry.name) ?
        [path]
      : [];
  });

/** The buttons a form draws an icon-only action with. */
const ICON_BUTTONS = new Set(['ReqoreButton', 'ReqoreDropdown']);

/** Where an action given as an object cannot take a tap area yet, and why. */
const NO_TAP_AREA_YET: Record<string, string> = {
  'ReqoreTag.actions': "Reqore's tag action (`IReqoreTagAction`) has no `tapArea`",
};

/**
 * An action that must go without one for now says so, and why, in a comment inside it: in a bar that folds its
 * actions into a menu where they do not fit, Reqore's fit check takes a tap area for overflow and folds the bar.
 */
const NO_TAP_AREA_COMMENT = /\/\/ no tap area yet: \S/;

/** What an object says in words: an action that has them is no icon-only action. */
const WORDS = ['label', 'children', 'display_name', 'title'];

const attributeNames = (attributes: ts.JsxAttributes): Set<string> =>
  new Set(
    attributes.properties.flatMap((property) =>
      ts.isJsxAttribute(property) ? [property.name.getText()] : []
    )
  );

const attribute = (attributes: ts.JsxAttributes, name: string): ts.JsxAttribute | undefined =>
  attributes.properties.find(
    (property): property is ts.JsxAttribute =>
      ts.isJsxAttribute(property) && property.name.getText() === name
  );

/** The object literal an attribute is given (`{{ … }}`, or one cast or wrapped in parentheses), if any. */
const objectGiven = (
  value: ts.JsxAttribute | undefined
): ts.ObjectLiteralExpression | undefined => {
  let expression =
    value?.initializer && ts.isJsxExpression(value.initializer) ?
      value.initializer.expression
    : undefined;
  while (
    expression &&
    (ts.isParenthesizedExpression(expression) ||
      ts.isAsExpression(expression) ||
      ts.isSatisfiesExpression(expression))
  ) {
    expression = expression.expression;
  }
  return expression && ts.isObjectLiteralExpression(expression) ? expression : undefined;
};

const keysOf = (object: ts.ObjectLiteralExpression): Set<string> =>
  new Set(
    object.properties.flatMap((property) =>
      (
        (ts.isPropertyAssignment(property) || ts.isShorthandPropertyAssignment(property)) &&
        property.name
      ) ?
        [property.name.getText()]
      : []
    )
  );

/** Whether an element says something in words: a label, children given as a prop, or children of its own. */
const hasWords = (names: Set<string>, element: ts.JsxElement | ts.JsxSelfClosingElement) =>
  names.has('label') ||
  names.has('children') ||
  (ts.isJsxElement(element) &&
    element.children.some((child) => !(ts.isJsxText(child) && !child.getText().trim())));

/** Every small action in `text` without a tap area, as `line: what`. */
const actionsWithoutATapArea = (text: string, fileName = 'source.tsx'): string[] => {
  const source = ts.createSourceFile(
    fileName,
    text,
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
  const found: string[] = [];
  const report = (node: ts.Node, what: string) => {
    const { line } = source.getLineAndCharacterOfPosition(node.getStart(source));
    found.push(`${line + 1}: ${what}`);
  };
  /** The JSX attribute an object is given in, as `Tag.attribute`, if it is given in one. */
  const givenIn = (node: ts.Node): string | undefined => {
    for (let each = node.parent; each; each = each.parent) {
      if (ts.isJsxAttribute(each)) {
        return `${each.parent.parent.tagName.getText(source)}.${each.name.getText(source)}`;
      }
      if (ts.isFunctionLike(each) || ts.isVariableDeclaration(each)) {
        return undefined;
      }
    }
    return undefined;
  };
  const visit = (node: ts.Node) => {
    // an action given as an object: an icon, what it does, and no words
    if (ts.isObjectLiteralExpression(node)) {
      const keys = keysOf(node);
      if (
        keys.has('icon') &&
        (keys.has('onClick') || keys.has('actions')) &&
        !WORDS.some((key) => keys.has(key)) &&
        !keys.has('tapArea') &&
        !NO_TAP_AREA_YET[givenIn(node) ?? ''] &&
        !NO_TAP_AREA_COMMENT.test(node.getText(source))
      ) {
        report(node, 'an icon-only action object has no tapArea');
      }
    }
    const element =
      ts.isJsxElement(node) ? node
      : ts.isJsxSelfClosingElement(node) ? node
      : undefined;
    if (element) {
      const opening = ts.isJsxElement(element) ? element.openingElement : element;
      const tag = opening.tagName.getText(source);
      const names = attributeNames(opening.attributes);
      if (
        ICON_BUTTONS.has(tag) &&
        names.has('icon') &&
        !hasWords(names, element) &&
        !names.has('tapArea')
      ) {
        report(opening, `${tag} with an icon and no words has no tapArea`);
      }
      if (names.has('onClearClick') && !names.has('clearButtonTapArea')) {
        report(opening, `${tag} with a clear has no clearButtonTapArea`);
      }
      const collapse = objectGiven(attribute(opening.attributes, 'collapseButtonProps'));
      if (collapse && !keysOf(collapse).has('tapArea')) {
        report(collapse, `${tag}'s collapseButtonProps have no tapArea`);
      }
      const popoverButton = objectGiven(attribute(opening.attributes, 'componentProps'));
      if (popoverButton) {
        const keys = keysOf(popoverButton);
        if (
          keys.has('icon') &&
          !keys.has('label') &&
          !keys.has('children') &&
          !keys.has('tapArea')
        ) {
          report(popoverButton, `${tag}'s icon-only componentProps have no tapArea`);
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);
  return found;
};

describe("a form's icon-only actions take a finger's area where the pointer is coarse", () => {
  it('finds an icon-only button, a clear, a collapse button, a popover button and an action object without one', () => {
    const sample = [
      "const a = <ReqoreButton icon='CloseLine' tooltip='Close' />;",
      "const b = <ReqoreButton icon='CloseLine' tapArea />;",
      "const c = <ReqoreButton icon='AddLine'>Add</ReqoreButton>;",
      "const d = <ReqoreDropdown icon='MoreFill' items={items} />;",
      "const e = <ReqoreDropdown icon='MoreFill' label='More' items={items} />;",
      'const f = <ReqoreInput onClearClick={clear} />;',
      'const g = <ReqoreInput onClearClick={clear} clearButtonTapArea />;',
      "const h = <ReqorePanel collapseButtonProps={{ size: 'tiny' }} />;",
      "const i = <ReqorePanel collapseButtonProps={{ size: 'tiny', tapArea: true }} />;",
      "const j = <ReqorePopover componentProps={{ icon: 'More2Fill' } as IReqoreButtonProps} />;",
      "const k = <ReqorePopover componentProps={{ icon: 'More2Fill', label: 'More' }} />;",
      "const l = <ReqorePanel actions={[{ icon: 'DeleteBinLine', onClick: remove }]} />;",
      "const m = <ReqorePanel actions={[{ icon: 'DeleteBinLine', label: 'Remove', onClick: remove }]} />;",
      "const n = { icon: 'More2Fill', actions: items };",
      "const o = { icon: 'More2Fill', tapArea: true, actions: items };",
      "const p = <ReqoreTag actions={[{ icon: 'CloseLine', onClick: remove }]} />;",
      "const q = { display_name: 'Orders', icon: 'Box3Line', onClick: pick };",
      "const r = { icon: 'CodeLine', onClick: show, // no tap area yet: its bar folds it\n};",
      "const s = { icon: 'CodeLine', onClick: show, // no tap area yet:\n};",
    ].join('\n');

    expect(actionsWithoutATapArea(sample)).toEqual([
      '1: ReqoreButton with an icon and no words has no tapArea',
      '4: ReqoreDropdown with an icon and no words has no tapArea',
      '6: ReqoreInput with a clear has no clearButtonTapArea',
      "8: ReqorePanel's collapseButtonProps have no tapArea",
      "10: ReqorePopover's icon-only componentProps have no tapArea",
      '12: an icon-only action object has no tapArea',
      '14: an icon-only action object has no tapArea',
      // a marker that gives no reason is no exemption
      '20: an icon-only action object has no tapArea',
    ]);
  });

  it('every form source gives each one its tap area', () => {
    const offenders = sources(FORM).flatMap((path) =>
      actionsWithoutATapArea(readFileSync(path, 'utf8'), path).map(
        (found) => `${relative(root, path)}:${found}`
      )
    );

    expect(offenders).toEqual([]);
  });
});
