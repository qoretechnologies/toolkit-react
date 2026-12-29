import { typesInASentence } from '../../../../helpers/qorusTypeCatalogue';
import {
  ReqoreControlGroup,
  ReqoreErrorBoundary,
  ReqoreMessage,
  ReqoreP,
  ReqorePanel,
  ReqorePanelSkeleton,
  ReqoreSpinner,
  ReqoreTag,
  ReqoreVerticalSpacer,
  useReqoreTheme,
} from '@qoretechnologies/reqore';
import {
  TReqoreEffectColor,
  TReqoreHexColor,
} from '@qoretechnologies/reqore/dist/components/Effect';
import { IReqorePanelAction } from '@qoretechnologies/reqore/dist/components/Panel';
import { IReqoreMenuItemProps } from '@qoretechnologies/reqore/dist/components/Menu/item';
import { IReqoreIconName } from '@qoretechnologies/reqore/dist/types/icons';
import { IReqoreFormTemplates } from '@qoretechnologies/reqore/dist/components/Textarea';
import { TQorusType } from '@qoretechnologies/ts-toolkit';
import { clone, cloneDeep, get, isArray, set, size, unset } from 'lodash';
import { darken, rgba } from 'polished';
import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import styled from 'styled-components';
import { moveItem } from '../../../../helpers/common';
import {
  areQorusTypesCompatible,
  expressionFitsReturnType,
  getArgumentType,
  conditionBaseType,
  conditionByTruthinessText,
  conditionErrorText,
  expressionTypeMismatchText,
  expressionTypeSource,
  IExpressionOperand,
  operandLabel,
  conditionPartCards,
  conditionPartVerdict,
  conditionVerdict,
  IConditionPart,
  isConditionType,
  isTextOrDateType,
} from '../../../../helpers/expressions';
import { addMissingExpressionArgs } from '../argumentPresence';
import { fieldPathOf, fieldPathTemplate } from '../fieldPath';
import { isUntypedOptionType } from '../../../../helpers/optionUiTypes';
import { findTemplate } from '../../../../helpers/templates';
import { templateChipLabel } from '../../../../helpers/templateText';
import { validateField, validateFieldWithResult } from '../../../../helpers/validations';
import { reqraftLabels, useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { IQorusTypeObject, useQorusTypes } from '../../../../hooks/useQorusTypes';
import { useReqraftStorage } from '../../../../hooks/useStorage/useStorage';
import { usePhoneViewport } from '../../../../hooks/usePhoneViewport';
import { useCoarsePointer } from '../../../../hooks/useCoarsePointer';
import { useTemplates } from '../../../../hooks/useTemplates';
import { AutoFormField as auto } from '../../fields/auto/AutoFormField';
import { SelectFormField as Select } from '../../fields/select/Select';
import { ReadOnlyTemplateTag } from '../../fields/template/ReadOnlyTemplateTag';
import {
  ITemplateMenuActions,
  TCustomTemplateItems,
  TemplateField,
} from '../../fields/template/TemplateField';
import {
  ExpressionDefaultValue,
  IExpression,
  IExpressionSchema,
  IExpressionSchemaArg,
  isOfferedForPicking,
  TExpressionReorder,
  TExpressionReorderSurface,
} from '../types';
import {
  calmNoteIntent,
  getCalmAttentionColours,
  getCalmIntentText,
  useIsCalmForm,
} from '../../engine/formAppearance';
import {
  getCachedExpressionType,
  registerTemplateTypes,
  unregisterTemplateTypes,
  useExpressionType,
} from '../useExpressionType';
import { useExpressions } from '../useExpressions';
import { ExpressionArgumentDetail } from './argumentDetail';
import { ExpressionBuilderAddArgumentSlot } from './argumentSlot';
import { ExpressionBuilderArgumentWrapper } from './argumentWrapper';
import { isExpressionReturnTypeMatching } from './returnTypeMatch';
import { isEmptyGroupPart } from './emptyGroupPart';
import { argumentTemplatesFilter } from '../argumentTemplates';
import { typeOfSavedValue } from '../argumentTypes';

import { ConfirmMismatchedTypesModal } from './confirmMismatchedTypesModal';
import { ConfirmUnsupportedTypeModal } from './confirmUnsupportedTypeModal';
import { RowLabelledContext } from '../../engine/rowLabelled';
import { ExpressionItem } from './item';
import { ExpressionMoveToPositionStrip } from './moveToPositionStrip';
import { ExpressionRenderTemplate } from './renderTemplate';
import { useDestructiveButtonProps } from '../../../../hooks/useDestructiveButtonProps';
import { toSentenceCase } from '../../../../helpers/sentenceCase';

/** The type a value saved without one is drawn as (`typeOfSavedValue`); nothing for an expression, a typed value or
 *  no value. */
const savedValueType = (arg: IExpression | undefined, schema: IExpressionSchemaArg): string | undefined =>
  arg && !arg.is_expression && !arg.type && arg.value !== undefined && arg.value !== null ?
    typeOfSavedValue(arg.value, schema)
  : undefined;

const noopUseRegisterHintView = (...args: unknown[]): void => {
  void args;
};

export interface IExpressionBuilderProps {
  localTemplates?: IReqoreFormTemplates;
  value?: IExpression;
  isChild?: boolean;
  level?: number;
  type?: string;
  path?: string;
  index?: number;
  returnType?: TQorusType | TQorusType[];
  /**
   * The base data type of the place's type, which Qorus gives with every field (`base_type`): what a place of a
   * type the type catalogue does not list takes (`qorusTypeEntry`).
   */
  returnBaseType?: string;
  group?: '&&' | '||';
  onChange?: (value: IExpression, remove?: boolean) => void;
  onValueChange?: (value: IExpression, path: string, remove?: boolean) => void;
  /** Operand reordering for varargs expressions — see `TExpressionReorder`. Default `true`. */
  reorder?: TExpressionReorder;
  readOnly?: boolean;
  id?: string;
  expressions?: IExpressionSchema[];
  expressionsUrl?: string;
  serverHandled?: boolean;
  /**
   * The expression is a condition: what it gives is read as true or false by its value, true unless it is
   * zero or empty (a Qog transition's condition, an if state's, a while or for block's, a sheet contract's
   * row rule). A value of type `bool` is not one: the Qorus server checks it as a bool, and an int does not
   * fit it.
   */
  condition?: boolean;
  /**
   * What the server says of each part of the condition's `&&`, `||` and `!` (`dpql/parse` with `condition: true`),
   * in its walk order: each is drawn on its part's card. Given to the builder at the top; it hands
   * each card its own (`conditionPartCards`).
   */
  conditionParts?: IConditionPart[];
  /** Each part's verdict, by the path of the card it is drawn on: what the top builder hands its cards. */
  conditionPartCards?: Record<string, IConditionPart>;
  /**
   * What the server says of the whole condition (NOT_A_CONDITION or CONDITION_BY_TRUTHINESS), in its words: drawn
   * under the condition's card in place of the builder's own fallback, as the Text view and the part cards draw
   * the server's words. Given to the top builder only; it is about the whole.
   */
  conditionMessage?: string;
  /**
   * SEAM (reqraft): the host's per-`ui_type` editors, forwarded to the operand
   * fields below.
   *
   * Without them an operand whose type is one of the CONSUMER's own ui_types
   * falls through `AutoFormField`'s switch to the literal "Unknown type!" tag.
   * That is what an assertion's `Value` did the moment it was turned into an
   * expression: the field is `test-reference`, an IDE ui_type whose editor the
   * IDE registers through `componentOverrides`, and the builder rendered its
   * operands without them.
   */
  componentOverrides?: Record<string, React.FC<any>>;
  size?: string;
  /**
   * SEAM (reqraft): extra hover actions prepended to each expression card —
   * where the IDE renders its `AiAssistanceAction` (AI-assist button). The
   * button itself depends on IDE-only AI infrastructure, so reqraft exposes
   * the slot and the consumer (the IDE) injects it.
   *
   * Pass a factory to get the per-card context the IDE's AI button needs
   * (`selectedExpression` — the catalogue schema of the function chosen in
   * that card — and the card's `value`), mirroring how the IDE builds
   * `AiAssistanceAction({ context: selectedExpression, ... })` inline.
   */
  extraActions?:
    | IReqorePanelAction[]
    | ((context: {
        selectedExpression?: IExpressionSchema;
        value?: IExpression;
      }) => IReqorePanelAction[]);
}

const StyledExpressionItemLabel = styled.div`
  position: absolute;
  text-orientation: upright;
  writing-mode: vertical-rl;
  top: calc(50%);
  transform: translateY(-50%);
  white-space: nowrap;
  height: calc(100% - 24px);
  // Centered flex
  display: flex;
  align-items: center;
  justify-content: center;
  border-right: 1px solid ${() => rgba('#fff', 0.3)};
`;

export interface IExpressionProps extends IExpressionBuilderProps {}

/**
 * A note under an expression: what is wrong with it, or what it still lacks. In the calm look a line of words in its
 * meaning's color, as a word that reads (`getCalmIntentText`), the way the calm form's messages are drawn - never a
 * tinted chip with a glyph; what it only still lacks is said in the quiet text color. In the classic look the chip
 * it always was.
 */
const ExpressionNote = ({
  intent,
  icon,
  label,
  className,
  verdict,
}: {
  intent: 'danger' | 'warning' | 'pending';
  icon: IReqoreIconName;
  label: string;
  className?: string;
  verdict?: string;
}) => {
  const calm = useIsCalmForm();
  const theme = useReqoreTheme();
  if (calm) {
    return (
      <ReqoreP
        size='small'
        className={className}
        data-verdict={verdict}
        effect={{
          color: (intent === 'pending' ?
            getCalmAttentionColours(theme).pending
          : getCalmIntentText(theme, intent)) as TReqoreEffectColor,
        }}
      >
        {label}
      </ReqoreP>
    );
  }
  return (
    <ReqoreTag
      minimal
      className={className}
      data-verdict={verdict}
      icon={icon}
      intent={intent === 'pending' ? 'warning' : intent}
      size='tiny'
      wrap
      label={label}
    />
  );
};

export const Expression = ({
  localTemplates,
  value = ExpressionDefaultValue,
  isChild,
  index,
  type,
  level,
  path,
  onValueChange,
  group,
  returnType,
  returnBaseType,
  readOnly,
  id,
  expressionsUrl,
  serverHandled,
  extraActions,
  componentOverrides,
  condition: isCondition,
  conditionPartCards: partCards,
  conditionMessage,
  ...props
}: IExpressionProps) => {
  const words = useReqraftLabels().expressions;
  // a destructive control's look, the same wherever reqraft draws one (`useDestructiveButtonProps`)
  const destructive = useDestructiveButtonProps();
  const calm = useIsCalmForm();
  const coarsePointer = useCoarsePointer();
  const types = useQorusTypes();
  const [showSummary, setShowSummary] = useState(false);
  const [confirmDialogData, setConfirmDialogData] = useState<
    | {
        isOpen: boolean;
        acceptedTypes: string[];
        children?: React.ReactNode;
        onConfirm: () => void;
        onCancel?: () => void;
        confirmText?: string;
        cancelText?: string;
      }
    | undefined
  >(undefined);
  const [doNotShowTypeConfirmation] = useReqraftStorage<boolean>(
    'doNotShowTypeExpressionConfirmation',
    false,
    true
  );

  const [firstArgument, ...rest] = value.value?.args || [];

  const _expressions = useExpressions({
    allow: true,
    expressionsUrl,
    // SEAM (reqraft): the catalogue is provided whole (by ExpressionField /
    // stories), so it overrides the fetch rather than merging as "extras".
    // When undefined, useExpressions fetches the live catalogue.
    override: props.expressions,
  });
  const expressions = useMemo(
    () => ({
      ..._expressions,
      value: _expressions.expressions || [],
    }),
    [_expressions]
  );

  const selectedExpression = useMemo(
    () => expressions.value?.find((exp) => exp.name === value.value?.exp),
    [JSON.stringify(value), JSON.stringify(expressions.value)]
  );

  // SEAM (reqraft): resolve the consumer-injected hover actions. A factory
  // gets this card's context — exactly what the IDE's `AiAssistanceAction`
  // captured when it was built inline here.
  const resolvedExtraActions = useMemo<IReqorePanelAction[]>(
    () =>
      typeof extraActions === 'function' ?
        extraActions({ selectedExpression, value })
      : (extraActions ?? []),
    [extraActions, selectedExpression, JSON.stringify(value)]
  );

  // The type the expression gives is the server's, the same as everywhere else in Qorus;
  // it is not known, and nothing is judged by it, until the server gives it.
  // `ui_type` is compared with the types this place takes, which are UI types; what the expression gives is
  // named, and judged as a condition, by the type's own name, as the Text view names it (`inferred_type`:
  // "a whole number", where the UI type of every number is `number`).
  // the types of the templates this builder offers go with every question of an expression's type
  const templateList = useId();
  useMemo(
    () => registerTemplateTypes(localTemplates, templateList),
    [localTemplates, templateList]
  );
  useEffect(() => () => unregisterTemplateTypes(templateList), [templateList]);
  const serverType = useExpressionType(value.value);
  const expressionReturnType = serverType?.ui_type;
  const expressionGivesType = serverType?.inferred_type;
  // Each operand as the reader knows it - a template by its label, a value quoted, an operation by its name - with the
  // type it gives: a nested operation's is the server's, a value's the type it is entered as. A mismatch names the
  // operand its type comes from.
  const operands = useMemo<IExpressionOperand[]>(
    () =>
      (value.value?.args ?? []).map((arg: IExpression) => {
        if (arg?.is_expression) {
          const operation = expressions.value?.find((exp) => exp.name === arg.value?.exp);
          return {
            label:
              operation?.display_name ?
                `"${calm ? toSentenceCase(operation.display_name) : operation.display_name}"`
              : undefined,
            type: getCachedExpressionType(arg.value)?.inferred_type,
            isOperation: true,
          };
        }
        return {
          label: operandLabel(
            arg?.value,
            findTemplate(localTemplates, arg?.value)?.label?.toString(),
            arg?.type
          ),
          type: arg?.type,
        };
      }),
    [JSON.stringify(value), JSON.stringify(expressions.value), localTemplates, serverType, calm]
  );
  // An empty card gives nothing, which is known without asking: it does not fit a place that takes something.
  const typeNotKnownYet = !!value.value?.exp && !serverType;
  // the type(s) this place takes, named inside a sentence: their sentence forms; none where no type is known
  const expectedReturnTypeText = typesInASentence(
    isArray(returnType) ? returnType : [returnType],
    (type) => types.getTypeSentenceForm(type, returnBaseType)
  );

  // Server Handler expressions is either defined by the option
  // then it's always the first level
  // Or if the first argument is a field (data_role: 'record') or the first selected expression is
  // a server expression
  const isFirstArgumentField =
    findTemplate(localTemplates, firstArgument?.value)?.metadata?.dataRole === 'record';
  const isExpressionServerHandled =
    selectedExpression?.from_server ||
    (selectedExpression?.from_both && isFirstArgumentField) ||
    (level === 0 && serverHandled);
  const serverExpression = isFirstArgumentField || isExpressionServerHandled;
  const qorusExpression = selectedExpression && !serverExpression;
  const serverAndQorusExpression = selectedExpression?.from_both;

  const updateType = useCallback(
    (val: string, conformsCurrentType?: boolean) => {
      if (conformsCurrentType) {
        onValueChange(
          {
            ...value,
            value: {
              ...value.value,
              args: [
                {
                  ...value.value.args[0],
                  type: val,
                },
                ...value.value.args.slice(1),
              ],
            },
          },
          path
        );

        return;
      }

      onValueChange(
        {
          value: {
            args: [
              {
                type: val,
              },
            ],
          },
        },
        path
      );
    },
    [onValueChange, JSON.stringify(value), path]
  );

  const addMissingArgs = useCallback(
    (expression: string, args: IExpression[] = []): IExpression[] =>
      addMissingExpressionArgs(expressions.value as never, expression, args as never) as never,
    [JSON.stringify(expressions.value)]
  );

  const updateExp = useCallback(
    (val: string) => {
      // We need to get the new expression data and its arguments to see if we need to reset any of the arguments
      const newExpression = expressions.value?.find((exp) => exp.name === val);
      const newArgs = [];

      newExpression.args.forEach((arg, index) => {
        const argumentType = getArgumentType(expressions.value, value.value?.args[index], arg);

        if (argumentType) {
          // We need to check if the first argument type conforms to the new expression first argument type
          // 1) If it matches directly (matches `ui_type` on the argument), we are good
          // 2) If it matches inside `types_accepted` of the server type (ui_type of the arg),
          // we are also good, but we need to let the user know that transformation may occur
          // 3) If the type does not match, we need to reset the first argument type and value
          const exactMatch = types.getExactMatches(arg.ui_type);
          const acceptedTypes = types.getAcceptedTypes(arg.ui_type);

          // If the types match exactly
          if (exactMatch.includes(argumentType) || exactMatch.includes('any')) {
            // All good, do nothing
            newArgs.push(value.value.args[index]);
          } else if (acceptedTypes.includes(argumentType) || acceptedTypes.includes('any')) {
            // If the types is accepted but not exact, we need to show a confirmation dialog, but we will still
            // add the argument and then later in the confirmation we will decide to keep it or not
            newArgs.push({
              ...value.value.args[index],
              types_mismatch: true,
            });
          } else {
            // Type does not conform, we need to reset the argument
            newArgs.push({});
          }
        } else {
          // If there is no type set, we can just add the argument as is
          newArgs.push(value.value.args[index]);
        }
      });

      onValueChange(
        {
          ...value,
          value: {
            ...value.value,
            exp: val,
            args: addMissingArgs(val, newArgs),
          },
        },
        path
      );
    },
    [addMissingArgs, onValueChange, JSON.stringify(value), path, types.value]
  );

  const wrapExpression = useCallback(
    (expression: string) => {
      onValueChange(
        {
          value: {
            exp: expression,
            args: addMissingArgs(expression, [value]),
          },
          is_expression: true,
        },
        path
      );
    },
    [onValueChange, JSON.stringify(value), path, addMissingArgs]
  );

  const unwrapExpression = useCallback(() => {
    onValueChange(value.value.args[0], path);
  }, [onValueChange, JSON.stringify(value), path]);

  const updateExpToAndOr = useCallback(
    (val: '&&' | '||') => {
      onValueChange(
        {
          value: {
            exp: val,
            args: [value, ExpressionDefaultValue],
          },
          is_expression: true,
        },
        path
      );
    },
    [onValueChange, JSON.stringify(value), path]
  );

  const removeVarArg = useCallback(
    (index: number) => {
      // Every operand after the removed one moves up a slot; remount the
      // fields for the same reason `moveVarArg` does.
      setArgsGeneration((generation) => generation + 1);
      const args = value.value.args.filter((_, i) => i !== index);

      onValueChange(
        {
          ...value,
          value: {
            ...value.value,
            args,
          },
        },
        path
      );
    },
    [onValueChange, JSON.stringify(value), path]
  );

  const reorderSurfaces = useMemo((): TExpressionReorderSurface[] => {
    const reorder = props.reorder ?? true;

    if (reorder === false) {
      return [];
    }

    return reorder === true ? ['dragHandle', 'overflowMenu'] : reorder;
  }, [props.reorder]);
  // Bumped on every move and folded into the operand keys: the operands are
  // keyed by slot, and a slot's TemplateField keeps template / text-mode
  // state that only resyncs one way — remounting hands every slot a field
  // seeded from the operand that now lives there.
  const [argsGeneration, setArgsGeneration] = useState(0);
  const dragArg = useRef<number | null>(null);
  const [dragOverArg, setDragOverArg] = useState<number | null>(null);

  const moveVarArg = useCallback(
    (from: number, to: number) => {
      setArgsGeneration((generation) => generation + 1);
      onValueChange(
        {
          ...value,
          value: {
            ...value.value,
            args: moveItem(value.value.args, from, to),
          },
        },
        path
      );
    },
    [onValueChange, JSON.stringify(value), path]
  );

  const handleArgDragStart = useCallback((index: number) => {
    dragArg.current = index;
  }, []);
  const handleArgDragOver = useCallback((index: number) => {
    setDragOverArg((current) => (current === index ? current : index));
  }, []);
  const handleArgDragEnd = useCallback(() => {
    dragArg.current = null;
    setDragOverArg(null);
  }, []);
  const handleArgDrop = useCallback(
    (index: number) => {
      const from = dragArg.current;

      if (from !== null && from !== index) {
        moveVarArg(from, index);
      }

      handleArgDragEnd();
    },
    [moveVarArg, handleArgDragEnd]
  );

  const updateMultipleArgs = useCallback(
    (args: IExpression[]) => {
      onValueChange(
        {
          ...value,
          value: {
            ...value.value,
            args: addMissingArgs(value.value.exp, args),
          },
        },
        path
      );
    },
    [onValueChange, JSON.stringify(value), path, addMissingArgs]
  );

  const updateArg = useCallback(
    (val: any, index: number = 0, type?: string, isFunction?: boolean) => {
      const args = clone(value.value.args);
      const newVal = clone(val);

      if (newVal?.exp) {
        newVal.args = addMissingArgs(newVal.exp, newVal.args);
      }

      /* `required` is NOT written here. It is a schema key — it describes the
         catalogue's declaration of the argument, not the author's value, and
         nothing reads it back off a stored argument (validation takes it from
         the schema). Persisting it made a cleared argument indistinguishable
         from real data: the value dropped out as `undefined`, `required: true`
         stayed, and what was saved to the draft was `{type, required}` — an
         argument DEFINITION sitting where its value should be. */
      args[index] = {
        ...args[index],
        value: newVal,
        type: !isFunction ? type || args[index]?.type : undefined,
        is_expression: isFunction,
      };

      onValueChange(
        {
          ...value,
          value: {
            ...value.value,
            args,
          },
        },
        path
      );
    },
    [addMissingArgs, onValueChange, JSON.stringify(value), path]
  );

  const handleRemoveClick = useCallback(() => {
    onValueChange?.(undefined, path, true);
  }, [onValueChange, path]);

  const firstArgSchema = selectedExpression?.args[0];
  /* An empty untyped operand is of the type the catalogue declares for it, as the other operands are:
     falling back to the builder's own type gave the first value of a condition (the builder's `bool`)
     or of an untyped builder (`context`) a type it is not, which rendered as "Unknown type!" once an
     untyped operand was written as text. */
  const firstParamType =
    firstArgument?.is_expression ?
      firstArgSchema?.ui_type
    : firstArgument?.type ||
      (isUntypedOptionType(firstArgSchema?.ui_type) ? firstArgSchema?.ui_type : undefined) ||
      type ||
      'context';
  let restOfArgs = selectedExpression?.args.slice(1);
  const argCount = size(value.value?.args);
  const canReorderArgs =
    !!selectedExpression?.varargs && argCount > 1 && !readOnly && size(reorderSurfaces) > 0;
  const argReorderSurfaces = canReorderArgs ? reorderSurfaces : undefined;
  const isDragOverArg = (index: number) =>
    dragOverArg === index && dragArg.current !== null && dragArg.current !== index;

  // The `⋮` menu's "Move argument" section, one per operand. The wording is
  // axis-free on purpose — the operands wrap into a column on narrow screens.
  const argMenuActions = useMemo((): ITemplateMenuActions[] | undefined => {
    if (!canReorderArgs || !reorderSurfaces.includes('overflowMenu')) {
      return undefined;
    }

    const moves: [string, string, IReqoreIconName, (index: number) => number][] = [
      ['before', words.moveBefore, 'ArrowGoBackLine', (index) => index - 1],
      ['after', words.moveAfter, 'ArrowGoForwardLine', (index) => index + 1],
      ['start', words.moveToStart, 'SkipBackLine', () => 0],
      ['end', words.moveToEnd, 'SkipForwardLine', () => argCount - 1],
    ];

    return Array.from({ length: argCount }, (_, index) => ({
      label: words.moveArgument,
      // the sign of the handle beside the argument: both move it
      icon: 'Draggable',
      items: [
        ...moves.map(([key, label, icon, target]) => {
          const to = target(index);

          return {
            label,
            icon,
            className: `expression-arg-move-${key}`,
            disabled: to === index || to < 0 || to >= argCount,
            onClick: () => moveVarArg(index, to),
          };
        }),
        // Any position in one pick — what a ten-part concat needs.
        {
          isCustom: true as const,
          content: (closePopover) => (
            <ExpressionMoveToPositionStrip
              index={index}
              count={argCount}
              onMoveTo={(to) => {
                moveVarArg(index, to);
                closePopover?.();
              }}
            />
          ),
        },
      ],
    }));
  }, [canReorderArgs, reorderSurfaces, argCount, moveVarArg, words]);

  if (selectedExpression?.varargs) {
    restOfArgs = [
      ...restOfArgs,
      ...rest.map(() => ({
        ...selectedExpression.args[0],
      })),
    ];
  }

  /* The expression as a condition: a Qog if state's, a while or for block's, a transition's
     condition is read by the server as true unless its value is zero or empty (Fsm.qc calls .toBool()). What
     it gives is said as every condition editor says it: a number or a list is accepted with a warning under
     it, text, a date or a time is refused. Only where the host says it is a condition: a value of type bool
     is checked as a bool, and an int does not fit it. */
  const condition = level === 0 && isCondition ? conditionVerdict(expressionGivesType) : undefined;
  /* A part of the condition's AND, OR or NOT (this card's own, or the one a NOT reads): read as true or false
     by its value as the whole condition is, and judged by the server by the same rule. Its verdict
     is the server's, drawn here; nothing on this side checks a part as a bool. */
  const part = partCards?.[path ?? ''];
  const partVerdict = conditionPartVerdict(part);
  /* A bool place that takes any result but text, a date or a time: the condition itself, and a bool place a
     catalogue still declares (a part of an AND or an OR is typed by its operator's arguments, which take any
     value on a Qorus that reads them as conditions). */
  const takesCondition =
    level === 0 ? !!isCondition : isConditionType(returnType as string | string[] | undefined);
  /* A condition the server says gives text, a date or a time is refused, whatever this place declares: a
     condition field need not declare `bool`, and a mismatch was then never drawn - the refusal was shown only
     because the type worked out here happened to be a number's (a warning, in the server's words). */
  /* A part whose operation is not chosen yet gives nothing yet, and nothing is said of what it gives: it was told
     "This expression gives nothing, which cannot be used here" - a type it never claimed - beside the Text
     view's "Fill in each …". What it lacks is said instead (`noOperationYetText`). */
  const noOperationYet = !value?.value?.exp;
  /** What the place takes, said with what it lacks: only a type that is a type (not untyped, not `auto`). */
  const takesText =
    (
      (isArray(returnType) ? returnType : [returnType]).some(
        (type) => !!type && !isUntypedOptionType(type) && String(type) !== 'auto'
      )
    ) ?
      expectedReturnTypeText
    : undefined;
  /** The whole expression has nothing chosen yet: its card says so, once (`noOperationYetText`). */
  const nothingChosenYet =
    !selectedExpression && !serverExpression && !firstArgument?.value && level === 0;
  const isReturnTypeMatching = isExpressionReturnTypeMatching({
    returnType,
    returnBaseType,
    expressionReturnType,
    noOperationYet,
    typeNotKnownYet,
    condition,
    takesCondition,
    types: types.value,
  });

  const defaultItems = useMemo(
    () =>
      expressions.value
        // an operation drawn only inside the construct that makes it is never offered (`internal`)
        .filter(isOfferedForPicking)
        // a condition (a field or an operand that must be true or false) offers the operations whose
        // result decides it - any but text, a date or a time, which are compared explicitly; a group's members
        // are its own business, and the operation already chosen
        // stays, so a stored mismatch can be seen and fixed
        .filter(
          (exp) =>
            isChild ||
            exp.name === value?.value?.exp ||
            !takesCondition ||
            expressionFitsReturnType(returnType as string | string[] | undefined, exp)
        )
        .map((exp) => ({
          name: exp.name,
          value: exp.name,
          // calm: the catalog's Title Case name in sentence case, as an operand's is (`toSentenceCase`)
          display_name: calm ? toSentenceCase(exp.display_name) : exp.display_name,
          short_desc: exp.short_desc,
          desc: exp.desc,
          badge: exp.symbol,
          from_server: exp.from_server,
          from_both: exp.from_both,
          groups: exp.groups,
        }))
        .filter((exp) =>
          serverExpression ? exp.from_server || exp.from_both
          : firstArgument?.value && !isFirstArgumentField ? !exp.from_server
          : true
        ),
    [
      JSON.stringify(expressions.value),
      serverExpression,
      level,
      isChild,
      returnType,
      value?.value?.exp,
      calm,
    ]
  );

  // SEAM (reqraft): reqraft's `SelectFormField` calls `onChange(value)` with
  // the value directly (the IDE's Select used `(name, value)`).
  const handleOperatorChange = useCallback(
    (value: unknown) => {
      updateExp(value as string);
    },
    [updateExp]
  );

  // The panel whose slot was clicked, kept until the operand it adds has
  // rendered: the new field then takes focus, so adding a value and typing
  // it is one gesture. The slot sits inside this builder's own panel, and a
  // nested builder's operands come before it in DOM order, so the last
  // operand of the panel is the one just added.
  const focusNewArgIn = useRef<HTMLElement | null>(null);

  const handleAddArgumentClick = useCallback(
    (event?: React.MouseEvent<HTMLElement>) => {
      focusNewArgIn.current = event?.currentTarget?.closest<HTMLElement>('.expression') ?? null;
      updateArg(undefined, size(value.value.args), undefined, false);
    },
    [updateArg, JSON.stringify(value)]
  );

  useEffect(() => {
    const panel = focusNewArgIn.current;

    if (!panel) {
      return;
    }

    focusNewArgIn.current = null;
    const operands = panel.querySelectorAll<HTMLElement>('.expression-arg');
    const added = operands[operands.length - 1];

    if (!added) {
      return;
    }

    /* A typed operand mounts a text field, and the caret goes there. An untyped one has nothing to type into:
       its first control is its template picker, a list that opens when it is focused, and since reqore 0.78
       one focused as it mounts opens at once. Adding a value is not asking for that list,
       so the operand itself takes the focus, and its picker opens when the user goes to it. */
    (added.querySelector<HTMLElement>('textarea, input') ?? added).focus();
  }, [argCount]);

  const canAddArg = !!selectedExpression?.varargs && !readOnly;

  // On a phone the operand row has no room for a remove button beside the
  // field, the grip and the `⋮`; it wrapped onto a line of its own. The
  // operand already has an always-visible menu, so the action goes there,
  // as the last row. Same media query as the slot, for the same reason.
  const phone = usePhoneViewport();
  // Any operand can go, the first included (the next one becomes first),
  // down to the catalogue's minimum — one for most, so the last operand
  // left is the one that cannot be removed.
  const canRemoveArgs =
    !!selectedExpression?.varargs &&
    argCount > Math.max(1, selectedExpression.min_args ?? 1) &&
    !readOnly;
  const removeArgInline = canRemoveArgs && !phone;
  const handleRemoveFirstArg = useCallback(() => removeVarArg(0), [removeVarArg]);
  const argRemoveMenuItems = useMemo((): IReqoreMenuItemProps[][] | undefined => {
    if (!canRemoveArgs || !phone) {
      return undefined;
    }

    const label = words.removeOperand(selectedExpression.args[0]?.display_name);

    return Array.from({ length: argCount }, (_, index) => [
      {
        label,
        icon: 'DeleteBinLine',
        intent: 'danger',
        className: 'expression-remove-arg',
        onClick: () => removeVarArg(index),
      },
    ]);
  }, [
    canRemoveArgs,
    phone,
    argCount,
    removeVarArg,
    JSON.stringify(selectedExpression?.args[0]),
    words,
  ]);
  const isSlotDropTarget = canReorderArgs && reorderSurfaces.includes('dragHandle');
  // The slot is indexed one past the last operand, so its drag-over state
  // never lights an operand and vice versa.
  const handleSlotDragOver = useCallback(
    () => handleArgDragOver(argCount),
    [handleArgDragOver, argCount]
  );
  const handleSlotDrop = useCallback(() => handleArgDrop(argCount - 1), [handleArgDrop, argCount]);

  const handleWrapExpressionClick = useCallback(
    (value: unknown) => {
      wrapExpression(value as string);
    },
    [wrapExpression]
  );

  const handleUpdateExpToAnd = useCallback(() => {
    updateExpToAndOr('&&');
  }, [updateExpToAndOr]);

  const handleUpdateExpToOr = useCallback(() => {
    updateExpToAndOr('||');
  }, [updateExpToAndOr]);

  const handleUpdateTypeChange = useCallback(
    (value) => {
      updateType(value === 'context' ? undefined : value, true);
    },
    [updateType]
  );

  const handleFirstParamChange = useCallback(
    (_name, value, type, isFunction) => {
      if (isFunction || (type !== 'any' && type !== 'auto')) {
        updateArg(value, 0, isFunction ? undefined : type, isFunction);
      }
    },
    [updateArg]
  );

  const buildCustomTemplateItems = useCallback(
    (
      arg: IExpressionSchemaArg,
      onClick: (type: IQorusTypeObject, removeTemplate: () => void) => void
    ) => {
      // If the argument has allowed values or element allowed values, do not allow type changing
      if (arg?.allowed_values || arg?.element_allowed_values) {
        return [];
      }
      // For every type in the types we need to check if it matches a type in the args accepted types
      // We need to sort these types at the top, and but the rest at the bottom with a warning intent
      const serverAcceptedTypes = types.getAcceptedTypes(arg?.ui_type);
      const acceptedTypes = types.compactValue?.filter(
        (type) =>
          !arg || serverAcceptedTypes.includes(type.name) || serverAcceptedTypes.includes('any')
      );

      const otherTypes = types.compactValue?.filter(
        (type) =>
          arg && !serverAcceptedTypes.includes(type.name) && !serverAcceptedTypes.includes('any')
      );

      let result: TCustomTemplateItems = [];

      if (size(acceptedTypes)) {
        result = acceptedTypes?.map((type) => ({
          label: type.display_name,
          description: type.short_desc,
          minimal: true,
          onClick: (_e, removeTemplate) => {
            removeTemplate?.();
            onClick?.(type, removeTemplate);
          },
        }));
      }

      if (size(otherTypes)) {
        result = [
          ...result,
          {
            isDivider: true,
            line: true,
          },
          ...(otherTypes?.map((type) => ({
            label: type.display_name,
            description: type.short_desc,
            minimal: true,
            intent: 'warning',
            onClick: (_e, removeTemplate) => {
              if (doNotShowTypeConfirmation) {
                removeTemplate?.();
                onClick?.(type, removeTemplate);
                return;
              }

              setConfirmDialogData({
                isOpen: true,
                acceptedTypes: serverAcceptedTypes,
                onConfirm: () => {
                  removeTemplate?.();
                  onClick?.(type, removeTemplate);
                },
              });
            },
          })) as TCustomTemplateItems),
        ];
      }

      return result;
    },
    [types?.compactValue]
  );

  const hasArgumentsWithTypeMismatch = useMemo(() => {
    return value.value?.args?.some((arg) => arg?.types_mismatch);
  }, [JSON.stringify(value)]);

  // The type hook is seeded with the complete built-in catalogue and refreshes
  // it in the background.  Do not hide an otherwise usable expression behind
  // a skeleton while that optional refresh is in flight.
  if (expressions.loading || (types.loading && !size(types.value))) {
    return <ReqorePanelSkeleton size='small' />;
  }

  const validationData = validateFieldWithResult('expression', value, {
    expressions: expressions.value,
  });

  return (
    <ExpressionItem
      index={index}
      as={ReqorePanel}
      intent={
        // calm: a neutral card - what is wrong is said in words under it, not by a red frame
        calm ? undefined
        : validationData.isValid && !!returnType && isReturnTypeMatching ? 'muted'
        : 'danger'
      }
      description={isExpressionServerHandled ? words.runsOutsideQorus : ''}
      flat
      readOnly={readOnly}
      minimal
      size='small'
      isChild={isChild}
      className='expression'
      customTheme={{
        main: `main:darken:${level}` as TReqoreEffectColor,
      }}
      id={id}
      label={
        <Select
          size='tiny'
          className='expression-operator-selector'
          value={value?.value?.exp}
          icon='Functions'
          placeholder={words.selectOperation}
          fluid={false}
          // shrinks with a narrow panel, its name shortened, rather than holding the panel open
          fixed={false}
          style={{ minWidth: 0, maxWidth: '100%' }}
          flat
          // The operation catalogue is long and every entry carries a description,
          // so it belongs in the searchable collection modal rather than an inline
          // dropdown. `SelectFormField` defaults `forceDropdown` to `true`, which
          // would otherwise collapse this picker into the dropdown presentation.
          forceDropdown={false}
          minimal
          items={defaultItems}
          onChange={handleOperatorChange}
          showDescription='tooltip'
          disabled={readOnly}
          id='expression-builder-select-function'
        />
      }
      style={{
        marginLeft: isChild ? 10 : undefined,
        // indented, it is as wide as what is left of the group's width: at its full width the indent
        // pushed it - and the actions floating above it on hover - past the group and a narrow screen
        maxWidth: isChild ? 'calc(100% - 10px)' : undefined,
        minWidth: 0,
        // calm: the solid hairline every calm section has; the dashed frame was decoration
        borderStyle: calm ? undefined : 'dashed',
        flexShrink: 1,
      }}
      contentStyle={{
        overflowX: 'hidden',
      }}
      // with a mouse, the actions float above the panel while it is hovered; a finger cannot hover, and a
      // tap left them floating over what is above - the Visual / Text switch, where a tap meant for
      // Text hit "Remove this expression" - so on a touch device they stay in the panel's own bar
      floatingActions={!coarsePointer}
      actions={[
        // SEAM (reqraft): the IDE renders `AiAssistanceAction` first here;
        // consumers inject it (or anything else) via `extraActions`.
        ...resolvedExtraActions,
        // "Add value" is not up here: it is the slot after the last operand
        // (`ExpressionBuilderAddArgumentSlot`), where the value will appear.
        {
          as: Select,
          show: readOnly ? false : 'hover',
          props: {
            className: 'expression-wrap',
            id: 'expression-builder-wrap',
            placeholder: words.wrap,
            icon: 'Functions',
            showRightIcon: false,
            fluid: false,
            transparent: false,
            fixed: true,
            minimal: false,
            // Same catalogue as the operation selector above — keep the collection
            // modal rather than the `forceDropdown` default's inline dropdown.
            forceDropdown: false,
            items: defaultItems,
            hideItemCount: true,
            onChange: handleWrapExpressionClick,
            showDescription: 'tooltip',
            tooltip: words.wrapTooltip,
            size: 'tiny',
          },
        },
        {
          className: 'expression-unwrap',
          label: words.unwrap,
          textAlign: 'center',
          icon: 'CloseLine',
          tooltip: words.unwrapTooltip,
          fixed: true,
          onClick: unwrapExpression,
          show: value.value?.args?.[0]?.is_expression === true && !readOnly ? 'hover' : false,
        },
        {
          className: 'expression-explain',
          label: showSummary ? words.hideExplanation : words.explain,
          show: level === 0,
          onClick: () => setShowSummary(!showSummary),
          icon: 'InformationLine',
          tooltip: showSummary ? words.hideExplanationTooltip : words.explainTooltip,
          fixed: true,
        },
        {
          className: 'expression-group-remove',
          ...destructive,
          textAlign: 'center',
          icon: 'DeleteBinLine',
          tooltip: words.removeExpressionTooltip,
          fixed: true,
          minimal: true,
          show: readOnly ? false : 'hover',
          onClick: handleRemoveClick,
        },
      ]}
      bottomActions={[
        {
          /* a yes/no place, or a part of an AND or an OR, which another AND or OR can stand for (a part
             takes any value) */
          show:
            !!selectedExpression &&
            (!!group || areQorusTypesCompatible('bool', returnType, types.value)) &&
            !readOnly,
          group: [
            {
              flat: true,
              className: 'expression-and',
              // sentence case in the calm look, capitals in the classic one
              label: words.joinWithAnd,
              labelEffect: calm ? undefined : { uppercase: true },
              tooltip: words.joinWithAndTooltip,
              textAlign: 'center',
              icon: 'AddLine',
              fixed: true,
              compact: true,
              size: 'tiny',
              show: (!group || group === '||') && !readOnly,
              onClick: handleUpdateExpToAnd,
            },
            {
              flat: true,
              className: 'expression-or',
              label: words.joinWithOr,
              labelEffect: calm ? undefined : { uppercase: true },
              tooltip: words.joinWithOrTooltip,
              textAlign: 'center',
              icon: 'AddLine',
              show: (!group || group === '&&') && !readOnly,
              fixed: true,
              compact: true,
              size: 'tiny',
              onClick: handleUpdateExpToOr,
            },
          ],
        },
      ]}
    >
      {hasArgumentsWithTypeMismatch && (
        <ConfirmMismatchedTypesModal
          args={value.value?.args}
          expression={selectedExpression}
          onSubmit={updateMultipleArgs}
          expressions={expressions.value}
        />
      )}
      {confirmDialogData?.isOpen && (
        <ConfirmUnsupportedTypeModal
          acceptedTypes={confirmDialogData.acceptedTypes}
          onClose={() => {
            setConfirmDialogData(undefined);
          }}
          maxSize='550px'
          bottomActions={[
            {
              label: confirmDialogData?.cancelText || words.cancel,
              onClick: () => {
                confirmDialogData?.onCancel?.();
                setConfirmDialogData(undefined);
              },
              icon: 'CloseFill',
              minimal: true,
            },
            {
              label: confirmDialogData?.confirmText || words.confirm,
              intent: 'warning',
              icon: 'CheckFill',
              minimal: true,
              position: 'right',
              onClick: () => {
                confirmDialogData.onConfirm?.();
                setConfirmDialogData(undefined);
              },
            },
          ]}
        >
          {confirmDialogData.children}
        </ConfirmUnsupportedTypeModal>
      )}
      {showSummary && (
        <ExpressionRenderTemplate
          exp={value}
          expressions={expressions.value}
          templates={localTemplates}
        />
      )}
      {/* One sentence for an expression with nothing chosen yet: what it lacks and what its place takes. It
          was said twice, here and under the card. */}
      {nothingChosenYet ?
        <ReqoreMessage
          size='small'
          opaque={false}
          intent={calmNoteIntent('info', calm)}
          className='expression-no-operation-yet'
        >
          {words.noOperationYet(false, takesText)}
        </ReqoreMessage>
      : <ReqoreControlGroup
          // On a phone every operand is a full-width row, so the group spans
          // the panel; on desktop it hugs its content and wraps.
          fluid={phone}
          style={{ maxWidth: '100%' }}
          wrap
          verticalAlign='flex-start'
          size='normal'
          gapSize='big'
        >
          {firstArgSchema?.label_before && (
            <ExpressionArgumentDetail label={firstArgSchema.label_before} />
          )}
          <ExpressionBuilderArgumentWrapper
            expressions={expressions.value}
            arg={firstArgument}
            schema={firstArgSchema}
            onTypeChange={handleUpdateTypeChange}
            onRemoveArgClick={handleRemoveFirstArg}
            hasMultipleArgs={removeArgInline}
            fluid={phone}
            readOnly={readOnly}
            reorder={argReorderSurfaces}
            argIndex={0}
            argCount={argCount}
            dragOver={isDragOverArg(0)}
            onMoveArg={moveVarArg}
            onArgDragStart={handleArgDragStart}
            onArgDragOver={handleArgDragOver}
            onArgDrop={handleArgDrop}
            onArgDragEnd={handleArgDragEnd}
          >
            <TemplateField
              component={auto}
              componentOverrides={componentOverrides}
              // an operand's text is as wide as what it holds, and gives way to its row
              textWidth='content'
              // SEAM (reqraft): an operand that becomes an expression mounts
              // its own builder through this TemplateField — hand the host's
              // actions on, or nesting silently drops them (the group
              // recursion below already forwards them).
              extraActions={extraActions}
              minimal
              label={
                serverAndQorusExpression ? words.selectTemplateOrField
                : serverExpression ?
                  words.selectField
                : qorusExpression ?
                  words.selectTemplate
                : words.selectTemplateOrField
              }
              allowFunctions={
                !serverExpression &&
                !!selectedExpression &&
                !firstArgSchema?.allowed_values &&
                !firstArgSchema?.element_allowed_values
              }
              level={level + 1}
              key={`${argsGeneration}-${firstParamType}${selectedExpression?.name}`}
              type={firstParamType}
              defaultType={
                firstArgument?.allowed_values || firstArgument?.element_allowed_values ?
                  firstArgument?.type.base_type
                : firstParamType
              }
              // an argument of a type the catalogue does not list takes what its base type takes
              returnType={
                types.getAcceptedTypes(firstArgSchema?.ui_type, firstArgSchema?.base_type) as any
              }
              value={firstArgument?.value}
              isFunction={firstArgument?.is_expression}
              onChange={handleFirstParamChange as any}
              templates={localTemplates}
              allowTemplates
              filterTemplatesByType={false}
              allowCustomValues={
                !!firstArgument?.allowed_values ||
                !!firstArgument?.element_allowed_values ||
                // an untyped operand is written as text from the start, as a typed one is once
                // it has a type: a template chosen into it is a chip, with text around it
                ((!!firstArgument?.type || isUntypedOptionType(firstArgSchema?.ui_type)) &&
                  !serverExpression)
              }
              filterTemplatesFunc={(templates) => {
                // PORT NOTE: `?.` on `items` added — with no templates at all
                // (FormEngine with templates off) the IDE original crashes on
                // `{}.items.filter`.
                const filteredTemplates = templates?.items?.filter((item) => {
                  return serverExpression ? item.metadata?.dataRole === 'record' : true;
                });

                const kept = { ...templates, items: filteredTemplates };
                // and of those, the ones its type takes; a template the value holds keeps its name regardless
                return argumentTemplatesFilter(firstArgSchema)?.(kept) ?? kept;
              }}
              fluid={phone}
              fixed={!phone}
              disableManagement
              disabled={readOnly}
              allowed_values={firstArgSchema?.allowed_values}
              element_allowed_values={firstArgSchema?.element_allowed_values}
              menuItems={
                isExpressionServerHandled ? undefined : (
                  buildCustomTemplateItems(firstArgSchema, (type, removeTemplate) => {
                    removeTemplate?.();
                    updateArg(
                      undefined,
                      0,
                      type.name === 'context' ? undefined : (type.name as string)
                    );
                  })
                )
              }
              menuActions={argMenuActions?.[0]}
              menuTrailingItems={argRemoveMenuItems?.[0]}
              reorder={props.reorder}
              expressions={props.expressions as any}
              expressions_url={expressionsUrl}
            />
          </ExpressionBuilderArgumentWrapper>
          {firstArgSchema?.label_after && (
            <ExpressionArgumentDetail label={firstArgSchema.label_after} />
          )}
          {selectedExpression ?
            restOfArgs?.map((arg, index) => (
              <React.Fragment key={`${argsGeneration}-${index}-${arg.ui_type}-${arg.display_name}`}>
                {arg?.label_before && <ExpressionArgumentDetail label={arg.label_before} />}
                <ExpressionBuilderArgumentWrapper
                  readOnly={readOnly}
                  expressions={expressions.value}
                  arg={{
                    ...rest[index],
                    type: getArgumentType(expressions.value, rest[index], arg),
                  }}
                  schema={arg}
                  onTypeChange={(value) => {
                    updateArg(
                      undefined,
                      index + 1,
                      value === 'context' ? undefined : (value as string)
                    );
                  }}
                  onRemoveArgClick={() => {
                    removeVarArg(index + 1);
                  }}
                  hasMultipleArgs={removeArgInline}
                  fluid={phone}
                  reorder={argReorderSurfaces}
                  argIndex={index + 1}
                  argCount={argCount}
                  dragOver={isDragOverArg(index + 1)}
                  onMoveArg={moveVarArg}
                  onArgDragStart={handleArgDragStart}
                  onArgDragOver={handleArgDragOver}
                  onArgDrop={handleArgDrop}
                  onArgDragEnd={handleArgDragEnd}
                >
                  <TemplateField
                    minimal
                    component={auto}
                    componentOverrides={componentOverrides}
                    textWidth='content'
                    // SEAM (reqraft): same as the first operand above.
                    extraActions={extraActions}
                    level={level + 1}
                    allowFunctions={!arg?.allowed_values && !arg?.element_allowed_values}
                    isFunction={rest[index]?.is_expression}
                    key={`${argsGeneration}-${index}-${arg.ui_type}-${arg.display_name}-${level + 1}`}
                    // An empty argument has no value to take a type from; fall
                    // back to the type the catalogue declares for it, as the
                    // first-argument mount already does. Without this an
                    // empty bool argument rendered as an untyped `auto` field
                    // — a type picker under a label that already said
                    // "true or false" — and an empty `any` argument never
                    // qualified for the template-selector default, because
                    // that rule reads `type`, and `type` was undefined.
                    type={rest[index]?.type ?? savedValueType(rest[index], arg) ?? arg.ui_type}
                    defaultType={
                      arg.allowed_values || arg.element_allowed_values ?
                        arg.ui_type
                      : (rest[index]?.type ?? savedValueType(rest[index], arg) ?? arg.ui_type)
                    }
                    // an argument of a type the catalogue does not list takes what its base type takes
                    returnType={types.getAcceptedTypes(arg.ui_type, arg.base_type) as any}
                    canBeNull={false}
                    value={rest[index]?.value}
                    templates={localTemplates}
                    // it offers the templates its type takes (a soft argument every scalar Qorus converts); a
                    // template the value already holds keeps its name from the whole catalogue
                    filterTemplatesFunc={argumentTemplatesFilter(arg)}
                    allowTemplates={!arg?.allowed_values && !arg?.element_allowed_values}
                    filterTemplatesByType={false}
                    allowCustomValues={
                      !!arg.allowed_values ||
                      !!arg.element_allowed_values ||
                      !!rest[index]?.type ||
                      !!arg.default_value ||
                      // an untyped operand is written as text from the start (see the first operand)
                      isUntypedOptionType(arg.ui_type)
                    }
                    onChange={
                      ((_name, value, type, isFunction) => {
                        updateArg(value, index + 1, isFunction ? undefined : type, isFunction);
                      }) as any
                    }
                    fluid={phone}
                    fixed={!phone}
                    disableManagement
                    disabled={readOnly}
                    menuItems={buildCustomTemplateItems(arg, (type, removeTemplate) => {
                      removeTemplate?.();
                      updateArg(
                        undefined,
                        index + 1,
                        type.name === 'context' ? undefined : (type.name as string)
                      );
                    })}
                    menuActions={argMenuActions?.[index + 1]}
                    menuTrailingItems={argRemoveMenuItems?.[index + 1]}
                    reorder={props.reorder}
                    expressions={props.expressions as any}
                    expressions_url={expressionsUrl}
                    allowed_values={arg?.allowed_values}
                    element_allowed_values={arg?.element_allowed_values}
                    ui_element_type={(arg as any)?.ui_element_type}
                  />
                </ExpressionBuilderArgumentWrapper>
                {arg?.label_after && <ExpressionArgumentDetail label={arg.label_after} />}
              </React.Fragment>
            ))
          : null}
          {canAddArg && (
            <ExpressionBuilderAddArgumentSlot
              argumentName={selectedExpression.args[0]?.display_name}
              disabled={!validateField('expression', value, { expressions: expressions.value })}
              droppable={isSlotDropTarget}
              dragOver={isDragOverArg(argCount)}
              onClick={handleAddArgumentClick}
              onDragOver={handleSlotDragOver}
              onDrop={handleSlotDrop}
            />
          )}
        </ReqoreControlGroup>
      }
      {partVerdict && (
        <>
          <ReqoreVerticalSpacer height={5} />
          <ExpressionNote
            className='expression-condition-part-verdict'
            verdict={partVerdict}
            icon={partVerdict === 'error' ? 'ErrorWarningLine' : 'AlertLine'}
            intent={partVerdict === 'error' ? 'danger' : 'warning'}
            label={
              part?.message ??
              (partVerdict === 'error' ?
                conditionErrorText(
                  types.getTypeSentenceForm(conditionBaseType(part!.type)),
                  part!.type
                )
              : conditionByTruthinessText(part!.type))
            }
          />
        </>
      )}
      {condition === 'warning' && (
        <>
          <ReqoreVerticalSpacer height={5} />
          <ExpressionNote
            className='expression-condition-verdict'
            icon='AlertLine'
            intent='warning'
            // the server's words for the whole condition, where it said any; the same rule's own otherwise
            label={conditionMessage ?? conditionByTruthinessText(expressionGivesType)}
          />
        </>
      )}
      {!isReturnTypeMatching && (
        <>
          <ReqoreVerticalSpacer height={5} />
          {takesCondition && !!expressionGivesType && isTextOrDateType(expressionGivesType) ?
            // a condition that gives text, a date or a time: say how to make it one
            <ExpressionNote
              className='expression-condition-verdict'
              icon='ErrorWarningLine'
              intent='danger'
              label={
                (level === 0 ? conditionMessage : undefined) ??
                conditionErrorText(
                  types.getTypeSentenceForm(conditionBaseType(expressionGivesType)),
                  expressionGivesType
                )
              }
            />
          : <ExpressionNote
              icon='ErrorWarningLine'
              intent='danger'
              label={expressionTypeMismatchText(
                expressionGivesType ? types.getTypeSentenceForm(expressionGivesType) : undefined,
                expectedReturnTypeText,
                expressionTypeSource(
                  expressionGivesType,
                  operands,
                  (type) => types.getTypeSentenceForm(type),
                  selectedExpression
                )
              )}
            />
          }
        </>
      )}
      {/* calm: an operand not filled in yet says so itself, in the calm form's words (`missingOperand`) */}
      {selectedExpression && !validationData.isValid && !(calm && validationData.missingOperand) ?
        <>
          <ReqoreVerticalSpacer height={5} />
          <ExpressionNote
            icon='ErrorWarningLine'
            intent='danger'
            label={validationData.reason || words.couldNotCheck}
          />
        </>
      : null}
      {noOperationYet &&
      !readOnly &&
      !nothingChosenYet &&
      // a part of an AND or an OR is said to check nothing only when it is empty: a value alone is a part
      (!group || isEmptyGroupPart({ group, readOnly, hasOperation: false, firstValue: firstArgument?.value })) ?
        <>
          <ReqoreVerticalSpacer height={5} />
          <ExpressionNote
            className='expression-no-operation-yet'
            icon='ErrorWarningLine'
            // calm: what is still to choose is the next step, said quietly - not a warning
            intent='pending'
            label={words.noOperationYet(isChild || level > 0, takesText)}
          />
        </>
      : null}
    </ExpressionItem>
  );
};

/**
 * What an expression, or a part of one, whose operation is not chosen yet says: what it lacks, as the Text view's
 * holes do, and what its place takes where that is a type. `takes` names the type inside the sentence.
 */
export const noOperationYetText = (part: boolean, takes: string | undefined): string =>
  reqraftLabels().expressions.noOperationYet(part, takes);

const ExpressionBuilderBody = ({
  localTemplates,
  value = ExpressionDefaultValue,
  isChild,
  level = 0,
  index = 0,
  path,
  type,
  returnType,
  returnBaseType,
  group,
  onChange,
  onValueChange,
  readOnly,
  expressions,
  expressionsUrl,
  serverHandled,
  extraActions,
  componentOverrides,
  reorder,
  condition,
  conditionParts,
  conditionPartCards: givenPartCards,
  conditionMessage,
}: IExpressionBuilderProps) => {
  const words = useReqraftLabels().expressions;
  const templates = useTemplates(!isChild, localTemplates);
  /* The top builder places what the server says of each part of the condition on that part's card; a nested
     one is handed the placement. */
  const partCards = useMemo(
    () =>
      givenPartCards ??
      (condition && conditionParts ? conditionPartCards(value, conditionParts) : undefined),
    [givenPartCards, condition, conditionParts, JSON.stringify(value)]
  );
  /* A builder nested in a group does not resolve templates again: its parent hands it the resolved ones.
     `useTemplates` gives a nested builder none, and they were what it handed on, so every comparison in
     an AND/OR group had no templates - its field pickers had nothing to offer and were drawn disabled,
     and the operands read as read-only. */
  const resolvedTemplates = isChild ? localTemplates : templates.value;
  const theme = useReqoreTheme();
  const [showSummary, setShowSummary] = useState(false);
  const _expressions = useExpressions({
    allow: true,
    expressionsUrl,
    // SEAM (reqraft): the catalogue is provided whole; override the fetch
    // (and thread it through the group recursion above) so offline stories /
    // CI are deterministic.
    override: expressions,
  });

  noopUseRegisterHintView('expression_builder', level === 0 && index === 0);

  const handleChange = useCallback(
    (newValue: IExpression, newPath: string, remove?: boolean) => {
      if (onChange) {
        if (!newPath) {
          onChange(newValue, remove);
          return;
        }

        const clonedValue = cloneDeep(value);

        if (remove) {
          unset(clonedValue, newPath);
          const pathArray = newPath.split('.');

          pathArray.pop();

          const parentPath = pathArray.join('.');
          let parent = get(clonedValue, parentPath);

          parent = parent.filter((item: any) => item);

          if (size(parent) === 1) {
            pathArray.pop();

            const grandParentPath = pathArray.join('.');

            if (grandParentPath === '') {
              onChange(parent[0].value, remove);
              return;
            }

            set(clonedValue, grandParentPath, parent[0].value);
          } else {
            set(clonedValue, parentPath, parent);
          }
        } else {
          set(clonedValue, newPath, newValue);
        }

        onChange(clonedValue, remove && !newPath);
      } else if (onValueChange) {
        onValueChange(newValue, newPath, remove);
      }
    },
    [JSON.stringify(value), onChange, onValueChange]
  );

  if (templates.loading) {
    return (
      <ReqoreSpinner type={5} size='normal'>
        {words.loading}
      </ReqoreSpinner>
    );
  }

  if (
    value.is_expression &&
    value.value &&
    (value.value?.exp === '&&' || value.value?.exp === '||')
  ) {
    return (
      <ReqoreErrorBoundary>
        <ExpressionItem
          index={index}
          as={ReqorePanel}
          isChild={isChild}
          isAndOr
          minimal
          readOnly={readOnly}
          size='small'
          flat
          customTheme={{
            main: darken(`0.0${level * 25}`, theme.main) as TReqoreHexColor,
          }}
          label={
            isChild ?
              value.value.exp === '||' ?
                words.anyOfConditions
              : words.allOfConditions
            : words.ifConditions
          }
          style={{
            marginLeft: isChild ? 10 : 0,
            // a nested group too: its indent is taken out of its width, not added past it
            maxWidth: isChild ? 'calc(100% - 10px)' : undefined,
            minWidth: 0,
          }}
          actions={[
            {
              icon: 'AddCircleLine',
              show: !readOnly,
              onClick: () => {
                handleChange(
                  ExpressionDefaultValue,
                  `${path ? `${path}.` : ''}value.args.${size(value.value.args)}`
                );
              },
              tooltip: words.addCondition,
            },
            {
              className: 'expression-explain',
              label: showSummary ? words.hideExplanation : words.explain,
              show: level === 0,
              onClick: () => setShowSummary(!showSummary),
              icon: 'InformationLine',
              tooltip: showSummary ? words.hideExplanationTooltip : words.explainTooltip,
              fixed: true,
            },
          ]}
        >
          <ReqoreControlGroup vertical fluid size='normal' style={{ position: 'relative' }} wrap>
            {showSummary && (
              <ExpressionRenderTemplate
                exp={value}
                expressions={_expressions.expressions}
                templates={localTemplates}
              />
            )}
            <StyledExpressionItemLabel
              as={ReqoreP}
              color='transparent'
              className='expression-operator'
            ></StyledExpressionItemLabel>
            {value.value.args?.map((arg, index) => (
              <React.Fragment key={index}>
                <ExpressionBuilder
                  value={arg}
                  localTemplates={resolvedTemplates}
                  isChild
                  path={`${path ? `${path}.` : ''}value.args.${index}`}
                  level={level + 1}
                  index={index}
                  type={type}
                  onValueChange={handleChange}
                  /* what its operator takes, as the catalogue declares it: any value, on a Qorus that reads
                     each part of an AND or an OR as a condition */
                  returnType={
                    (_expressions.expressions?.find((exp) => exp.name === value.value.exp)
                      ?.args?.[0]?.ui_type ?? 'any') as any
                  }
                  conditionPartCards={partCards}
                  group={value.value.exp}
                  readOnly={readOnly}
                  expressions={expressions}
                  expressionsUrl={expressionsUrl}
                  serverHandled={serverHandled}
                  extraActions={extraActions}
                  reorder={reorder}
                />
                {index < size(value.value.args) - 1 && (
                  <ExpressionArgumentDetail
                    // small in the calm look; `ExpressionArgumentDetail` draws it in capitals in the classic one
                    label={value.value.exp === '||' ? words.joinedByOr : words.joinedByAnd}
                    align='left'
                    style={{
                      marginLeft: 10,
                    }}
                  />
                )}
              </React.Fragment>
            ))}
          </ReqoreControlGroup>
        </ExpressionItem>
      </ReqoreErrorBoundary>
    );
  }

  /* A field path written with accessors - `orders[*].id`, `prices{*}` - is drawn as the path, the chip a record
     field is, not as the accessor operations it is made of: their operands misread (the `@value` of a hash
     wildcard is the item's value, not a record field), and an operation with a source and a body is not what
     was written. It is edited on the Expression tab; here it can be removed, as any operand
     can, with its field's controls. */
  const fieldPath = fieldPathOf(value);
  if (fieldPath !== undefined) {
    return (
      <span className='expression-field-path' data-path={fieldPath}>
        <ReadOnlyTemplateTag
          value={fieldPathTemplate(fieldPath)}
          templates={resolvedTemplates}
          label={templateChipLabel(resolvedTemplates, fieldPathTemplate(fieldPath))}
        />
      </span>
    );
  }

  return (
    <ReqoreErrorBoundary>
      <Expression
        localTemplates={resolvedTemplates}
        value={value}
        isChild={isChild}
        type={type}
        returnType={returnType}
        returnBaseType={returnBaseType}
        level={level}
        path={path}
        index={index}
        onValueChange={handleChange}
        group={group}
        readOnly={readOnly}
        expressions={expressions}
        expressionsUrl={expressionsUrl}
        id={level === 0 && index === 0 ? 'expression-builder' : undefined}
        serverHandled={serverHandled}
        extraActions={extraActions}
        componentOverrides={componentOverrides}
        reorder={reorder}
        condition={condition}
        conditionPartCards={partCards}
        conditionMessage={conditionMessage}
      />
    </ReqoreErrorBoundary>
  );
};

/**
 * The builder, scoped as an editor of its own: what it draws (an operand's choices, headed by
 * their own instruction) is not the form row's field, so the row's label does not name it
 * (`RowLabelledContext`).
 */
export const ExpressionBuilder = (props: IExpressionBuilderProps) => (
  <RowLabelledContext.Provider value={false}>
    <ExpressionBuilderBody {...props} />
  </RowLabelledContext.Provider>
);
