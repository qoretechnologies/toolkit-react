// Copyright 2026 Qore Technologies, s.r.o.
// <Composer> — the shared Qorus message composer, a faithful lift of qorus-ide's
// Qonsole chat input: the same gradient-bordered `StyledEffect` bar, transparent
// editor, attachment preview strip, and control row (attach + toolbar on the left,
// actions + send on the right). Everything Qonsole-specific (slash completions,
// command history, design-mode, sendCommand) is replaced by slots + props, so the
// exact same input can back the Qonsole, the helpdesk reply box, and anything else.

import {
  ReqoreButton,
  ReqoreCallout,
  ReqoreControlGroup,
  ReqoreDropdown,
  ReqoreIcon,
  ReqoreRichTextEditor,
  ReqoreSpan,
  ReqoreTextarea,
  useReqoreTheme,
} from '@qoretechnologies/reqore';
import { StyledEffect } from '@qoretechnologies/reqore/dist/components/Effect';
import type { TReqoreDropdownItems } from '@qoretechnologies/reqore/dist/components/Dropdown/list';
import type { IReqoreRichTextEditorProps } from '@qoretechnologies/reqore/dist/components/RichTextEditor';
import type { IReqoreIconName } from '@qoretechnologies/reqore/dist/types/icons';
import {
  ChangeEvent as ReactChangeEvent,
  ClipboardEvent as ReactClipboardEvent,
  ComponentProps,
  forwardRef,
  KeyboardEvent as ReactKeyboardEvent,
  ReactNode,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import styled from 'styled-components';
import { useReqraftLabels } from '../../helpers/reqraftLabels';
import { AttachmentChips } from '../supportTicket/AttachmentChips';
import {
  clipboardImages,
  EMPTY_RICH_VALUE,
  isPlainSubmitEnter,
  richValueFromString,
  richValueToString,
} from './helpers';

/** Reqore's intent / effect / theme unions, without guessing import paths. */
type TIntent = ComponentProps<typeof ReqoreButton>['intent'];
type TEffect = ComponentProps<typeof StyledEffect>['effect'];
type TCustomTheme = ComponentProps<typeof ReqoreButton>['customTheme'];
/**
 * The `items` shape ReqoreDropdown accepts. Named, not derived: `ReqoreDropdown`
 * is a generic component, and `ComponentProps` of a generic resolves to `{}`
 * under strict checking — so the derived type had no `items` at all.
 */
type TDropdownItems = TReqoreDropdownItems;

/** Which editor the composer renders. */
export type TComposerEditor = 'rich' | 'plain';

/** What `onSend` answers: `false` when the message did not go out. */
export type TComposerSendResult = boolean | void;

/** One send action. With more than one, the send button splits into a primary
 *  button (the first action) + a caret dropdown listing them all. `id` is echoed
 *  back to `onSend` so the caller knows which action fired. */
export interface IComposerSendAction {
  id?: string;
  /** button label; omit for an icon-only button (like the Qonsole send). */
  label?: string;
  icon?: IReqoreIconName;
  intent?: TIntent;
  /** per-button Reqore theme (e.g. `{ main: 'custom1' }` for the Qonsole accent). */
  customTheme?: TCustomTheme;
  /** render the button minimal (subtle, blends into the bar — the Qonsole style). */
  minimal?: boolean;
  /** What Enter says for this action while there is nothing to send yet (its button is disabled then); the
   *  composer's `emptyMessage` otherwise. */
  emptyMessage?: string;
}

/** Imperative handle for consumers that drive the editor externally (e.g. the
 *  Qonsole input inserting a completion or navigating history). */
export interface IComposerHandle {
  focus: () => void;
  clear: () => void;
  setText: (text: string) => void;
  getText: () => string;
}

export interface IComposerProps {
  /** Editor flavour. `rich` = ReqoreRichTextEditor (default), `plain` = ReqoreTextarea. */
  editor?: TComposerEditor;
  /** Initial draft text (also seeds the editor for a restored draft / a story). */
  defaultText?: string;
  /** Initial staged files (a restored draft's attachments, or a demo). */
  defaultFiles?: File[];
  placeholder?: string;
  /**
   * Submit the composed message. `text` is the plain-string body; `files` are the
   * staged attachments (raw `File`s — the caller converts to its own upload shape);
   * `action` is the chosen send action's `id` (undefined for the default button).
   *
   * Answer `false`, or reject, when the message did not go out: the composer then
   * keeps the text and the files for another try, and the rejection goes no further.
   * Telling the person what went wrong is the caller's.
   */
  onSend: (
    text: string,
    options: { files: File[]; action?: string }
  ) => TComposerSendResult | Promise<TComposerSendResult>;
  /** Single-button label / icon / intent (ignored when `sendActions` is set). */
  sendLabel?: string;
  sendIcon?: IReqoreIconName;
  sendIntent?: TIntent;
  /** Default send button: minimal (subtle, Qonsole-style). Default `true`. */
  sendMinimal?: boolean;
  /** Default send button accent (Reqore `customTheme`). Default `{ main: 'custom1' }`
   *  — the Qorus accent, which each app's theme colors (gray in a bare reqore theme). */
  sendCustomTheme?: TCustomTheme;
  /** Multiple send actions → a split send button. The first is the primary. */
  sendActions?: IComposerSendAction[];
  /** className on the split-send caret dropdown (keeps consumer test hooks, e.g.
   *  the helpdesk `ticket-send-more`). */
  sendMenuClassName?: string;
  /** the send round-trip is in flight */
  sending?: boolean;
  /** disabled → renders a muted notice with `disabledReason` instead of the composer */
  disabled?: boolean;
  disabledReason?: string;
  /** submit on plain Enter (Shift/Ctrl/Alt/Meta+Enter insert a newline). Default true. */
  submitOnEnter?: boolean;
  /** clear the editor + staged files after a send that went out. Default true. */
  clearOnSend?: boolean;
  /** allow sending with empty text (e.g. attachments only). Default false. */
  allowEmptySend?: boolean;
  /**
   * What Enter says when there is nothing to send yet ("Write a reply first"). Send is disabled
   * while there is nothing to send, as a message box's Send is; Enter in the empty field sends
   * nothing, turns the composer's edge amber, says this under it and keeps the caret in it. The
   * line goes as soon as something is written. Defaults to the `composer.writeFirst` label.
   */
  emptyMessage?: string;
  /** Extra attach-menu entries beyond "Upload files" (receives `addFiles`). With any
   *  entry the attach control becomes a dropdown; otherwise a plain button. */
  attachMenuItems?: (addFiles: (files: File[]) => void) => TDropdownItems;
  /** the attach control icon (Qonsole uses `AddLine`). */
  attachIcon?: IReqoreIconName;
  /** hide the attach control entirely. */
  hideAttach?: boolean;
  /** Slots: `toolbarStart` sits after attach on the left (e.g. the Qonsole slash
   *  dropdown), `footerActions` after it (e.g. a reference toggle), `rightActions`
   *  left of send (e.g. the Qonsole design button), `aboveInput` on top of the
   *  editor inside the bar (e.g. reference chips), and `belowInput` under the bar. */
  toolbarStart?: ReactNode;
  footerActions?: ReactNode;
  rightActions?: ReactNode;
  aboveInput?: ReactNode;
  belowInput?: ReactNode;
  /** Hooks for consumers layering behaviour on the editor (completions, history). */
  onChange?: (text: string) => void;
  onEditorKeyDown?: (e: ReactKeyboardEvent) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  /** editor sizing */
  size?: ComponentProps<typeof ReqoreTextarea>['size'];
  /** drop the composer's outer margin (for tight embeds). */
  minimal?: boolean;
  /** override the bar's gradient / effect (qorus-ide passes its `custom1` accent to
   *  match the Qonsole floating bar exactly). */
  effect?: TEffect;
}

// The Qonsole input chrome, lifted verbatim from qorus-ide's StyledInputWrapper.
// The border is 1px *transparent* — it only reserves the border-box so the
// `effect` gradient can paint the edge (that's how the Qonsole bar's accent glow
// is drawn — a gradient border, not a border-color). All color comes from
// `effect` (+ the ambient theme), so the bar takes on whatever accent the app /
// story supplies.
const StyledComposer = styled(StyledEffect)<{ $minimal?: boolean }>`
  margin: ${({ $minimal }) => ($minimal ? '0' : '2px')};
  padding: 4px;
  border: 1px solid transparent;
  border-radius: 6px;
`;

/** The line under the composer saying why a press sent nothing. */
const StyledComposerProblem = styled.div<{ $color: string }>`
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 8px 0;
  color: ${({ $color }) => $color};
`;

// Layout-neutral ref holder: `display: contents` generates no box, so it gives the
// composer a wrapper element to target paste/drop against without perturbing flow.
const StyledContentsWrapper = styled.div`
  display: contents;
`;

// The staged files' inset: 8px on the left, so they line up with the editor text; the 10px bottom gives space
// before whatever follows (references / editor).
const StyledAttachmentList = styled.div`
  padding: 8px 8px 10px;
`;

// Content shown on top of the editor (e.g. reference chips) gets the same 8px left
// inset as the attachment strip so both line up with the editor text, not the bar edge.
const StyledAboveInput = styled.div`
  padding-left: 8px;
`;

/** The Qonsole bar effect — a `custom1` gradient border over a transparent fill,
 *  exactly like qorus-ide's QonsoleInput. `custom1` resolves per app theme (Qorus
 *  purple in qorus-ide / admin-portal, gray in a bare reqore theme). Override via
 *  the `effect` prop. */
const DEFAULT_EFFECT: TEffect = {
  gradient: { direction: 'to bottom right', colors: 'custom1:darken:1:0.9' },
};

export const Composer = forwardRef<IComposerHandle, IComposerProps>(function Composer(
  {
    editor = 'rich',
    defaultText,
    defaultFiles,
    placeholder: placeholderProp,
    onSend,
    sendLabel: sendLabelProp,
    sendIcon = 'SendPlane2Line',
    sendIntent,
    sendMinimal = true,
    sendCustomTheme = { main: 'custom1' },
    sendActions,
    sendMenuClassName,
    sending,
    disabled,
    disabledReason = '',
    submitOnEnter = true,
    clearOnSend = true,
    allowEmptySend = false,
    emptyMessage,
    attachMenuItems,
    attachIcon = 'AddLine',
    hideAttach,
    toolbarStart,
    footerActions,
    rightActions,
    aboveInput,
    belowInput,
    onChange,
    onEditorKeyDown,
    onFocus,
    onBlur,
    size = 'small',
    minimal,
    effect = DEFAULT_EFFECT,
  },
  ref
) {
  const theme = useReqoreTheme();
  const words = useReqraftLabels().composer;
  const placeholder = placeholderProp ?? words.placeholder;
  const sendLabel = sendLabelProp ?? words.send;
  const [richValue, setRichValue] = useState<IReqoreRichTextEditorProps['value']>(() =>
    defaultText ? richValueFromString(defaultText) : EMPTY_RICH_VALUE
  );
  const [plainValue, setPlainValue] = useState(defaultText ?? '');
  const [files, setFiles] = useState<File[]>(() => defaultFiles ?? []);
  const fileInput = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  const getText = (): string =>
    editor === 'rich' ? richValueToString(richValue) : plainValue;
  const setText = (text: string): void => {
    if (editor === 'rich') {
      setRichValue(richValueFromString(text));
    } else {
      setPlainValue(text);
    }
  };

  useImperativeHandle(
    ref,
    (): IComposerHandle => ({
      focus: () =>
        wrapperRef.current
          ?.querySelector<HTMLElement>('[contenteditable="true"], textarea')
          ?.focus(),
      clear: () => setText(''),
      setText,
      getText,
    }),
    [editor, richValue, plainValue]
  );

  // Every send action inherits the composer's send style (the Qonsole look by
  // default) so a split-send stays visually of a piece with the single button —
  // unless the action picks its own. The accent is only defaulted when the action
  // hasn't chosen an `intent`, since in Reqore an intent owns the color and would
  // otherwise fight the `customTheme`.
  const withSendStyle = (action: IComposerSendAction): IComposerSendAction => ({
    minimal: sendMinimal,
    ...(action.intent ? undefined : { customTheme: sendCustomTheme }),
    ...action,
  });

  const actions: IComposerSendAction[] = sendActions?.length
    ? sendActions.map(withSendStyle)
    : [withSendStyle({ id: undefined, label: sendLabel, icon: sendIcon, intent: sendIntent })];
  const primary = actions[0];
  const isSplit = actions.length > 1;

  const addFiles = (incoming: File[]): void => {
    if (incoming.length) {
      setFiles((prev) => [...prev, ...incoming]);
    }
  };
  const removeFile = (index: number): void =>
    setFiles((prev) => prev.filter((_, j) => j !== index));
  // a File's name is read-only: a renamed file is a copy under the new name
  const renameFile = (index: number, name: string): void =>
    setFiles((prev) =>
      prev.map((file, j) =>
        j === index ? new File([file], name, { type: file.type, lastModified: file.lastModified }) : file
      )
    );

  const handlePaste = (event: ReactClipboardEvent): void => {
    const images = clipboardImages(event);
    if (images.length) {
      event.preventDefault();
      addFiles(images);
    }
  };

  const text = getText();
  const hasSomethingToSend = allowEmptySend || !!text.trim() || files.length > 0;
  /* Send is disabled while there is nothing to send, as a message box's Send is: an empty message is not
     something to send. Enter in the empty field says why at the field instead. */
  /** The sentence Enter with nothing to send left under the field, until something is written. */
  const [needsText, setNeedsText] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (hasSomethingToSend) {
      setNeedsText(undefined);
    }
  }, [hasSomethingToSend]);

  const focusEditor = (): void =>
    wrapperRef.current?.querySelector<HTMLElement>('[contenteditable="true"], textarea')?.focus();

  const handleSend = async (actionId?: string): Promise<void> => {
    const body = getText();
    if (sending) {
      return;
    }
    if (!hasSomethingToSend) {
      setNeedsText(
        actions.find((action) => action.id === actionId)?.emptyMessage ??
          emptyMessage ??
          words.writeFirst
      );
      focusEditor();
      return;
    }
    let sent: TComposerSendResult;
    try {
      sent = await onSend(clearOnSend ? body.trim() : body, { files, action: actionId });
    } catch {
      // Not sent: the caller says why, and the draft stays for another try.
      return;
    }
    if (sent !== false && clearOnSend) {
      setText('');
      setFiles([]);
    }
  };

  const handleKeyDown = (e: ReactKeyboardEvent): void => {
    onEditorKeyDown?.(e);
    if (submitOnEnter && isPlainSubmitEnter(e)) {
      e.preventDefault();
      void handleSend(primary.id);
    }
  };

  if (disabled) {
    /* A callout, not a message. This stands in for the composer itself — it is
       the thing the reader meets where they expected somewhere to type — and a
       ReqoreMessage draws that as a notification bar, which reads as something
       having gone wrong rather than as "this conversation is closed". */
    return (
      <ReqoreCallout intent='muted' icon='LockLine' size='small' flat rounded={false}>
        {disabledReason}
      </ReqoreCallout>
    );
  }

  const extraAttachItems = attachMenuItems ? attachMenuItems(addFiles) : [];

  // Icon-only when `label` is omitted; `customTheme`/`minimal` let a caller match
  // the Qonsole accent send (minimal, custom1-themed) or any other look.
  const sendButton = (action: IComposerSendAction) => (
    <ReqoreButton
      className='composer-send'
      icon={action.icon}
      intent={action.intent}
      customTheme={action.customTheme}
      minimal={action.minimal}
      size={size}
      loading={sending}
      disabled={!hasSomethingToSend}
      flat
      onClick={() => handleSend(action.id)}
      fixed={!isSplit}
    >
      {action.label}
    </ReqoreButton>
  );

  return (
    <StyledContentsWrapper ref={wrapperRef}>
      <StyledComposer
        as='div'
        theme={theme}
        $minimal={minimal}

        // transparent fill (like QonsoleInput) → the page shows through and only
        // the effect's gradient *border* glows; `minimal` opts into a solid fill.
        transparent={!minimal}
        // Amber once a press of Send found nothing to send: the composer's edge is its effect's
        // gradient, so the gradient turns amber, the field that needs something.
        effect={needsText ? { ...effect, gradient: { ...effect?.gradient, colors: 'warning' } } : effect}
        onPaste={handlePaste}
      >
        <input
          ref={fileInput}
          type='file'
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files) {
              addFiles(Array.from(e.target.files));
            }
            e.target.value = '';
          }}
        />
        {/* the staged files as every staged file is drawn: an image as a thumbnail card that opens the
            lightbox, any other file as a chip, each with rename and remove buttons a finger can press */}
        {files.length > 0 && (
          <StyledAttachmentList className='composer-attachments'>
            <AttachmentChips
              files={files}
              onRemove={removeFile}
              onRename={renameFile}
              disabled={sending}
            />
          </StyledAttachmentList>
        )}
        <ReqoreControlGroup vertical fluid>
          {aboveInput && <StyledAboveInput>{aboveInput}</StyledAboveInput>}
          <ReqoreControlGroup fluid verticalAlign='center' size='small'>
            {editor === 'rich' ? (
              <ReqoreRichTextEditor
                clearButtonTapArea
                value={richValue}
                panelProps={{ fluid: true }}
                onChange={(value) => {
                  setRichValue(value);
                  onChange?.(richValueToString(value));
                }}
                onKeyDown={handleKeyDown}
                onFocus={onFocus}
                onBlur={onBlur}
                placeholder={placeholder}
                disabled={sending}
                transparent
                flat
                fluid
                size={size}
                actions={{ styling: false, undo: false, redo: false }}
                onClearClick={text ? () => setText('') : undefined}
              />
            ) : (
              <ReqoreTextarea
                value={plainValue}
                scaleWithContent
                fluid
                transparent
                flat
                size={size}
                placeholder={placeholder}
                disabled={sending}
                onChange={(e: ReactChangeEvent<HTMLTextAreaElement>) => {
                  setPlainValue(e.target.value);
                  onChange?.(e.target.value);
                }}
                onKeyDown={handleKeyDown}
                onFocus={onFocus}
                onBlur={onBlur}
              />
            )}
          </ReqoreControlGroup>
          <ReqoreControlGroup fluid size='small' spaceBetween verticalAlign='center'>
            <ReqoreControlGroup stack fluid={false} size='small' verticalAlign='center'>
              {!hideAttach &&
                (extraAttachItems.length ? (
                  <ReqoreDropdown
                    tapArea
                    icon={attachIcon}
                    flat
                    transparent
                    disabled={sending}
                    tooltip={words.attach}
                    items={[
                      {
                        label: words.uploadFiles,
                        icon: 'Upload2Line',
                        onClick: () => fileInput.current?.click(),
                      },
                      ...extraAttachItems,
                    ]}
                  />
                ) : (
                  <ReqoreButton
                    tapArea
                    icon={attachIcon}
                    flat
                    transparent
                    disabled={sending}
                    tooltip={words.attachFiles}
                    onClick={() => fileInput.current?.click()}
                  />
                ))}
              {toolbarStart}
              {footerActions}
            </ReqoreControlGroup>
            <ReqoreControlGroup stack fluid={false} size='small'>
              {rightActions}
              {isSplit ? (
                <>
                  {sendButton(primary)}
                  <ReqoreDropdown
                    tapArea
                    className={sendMenuClassName}
                    icon='ArrowDownSLine'
                    intent={primary.intent}
                    customTheme={primary.customTheme}
                    minimal={primary.minimal}
                    disabled={sending || !hasSomethingToSend}
                    tooltip={words.moreSendOptions}
                    items={actions.map((action) => ({
                      label: action.label,
                      icon: action.icon,
                      intent: action.intent,
                      onClick: () => handleSend(action.id),
                    }))}
                  />
                </>
              ) : (
                sendButton(primary)
              )}
            </ReqoreControlGroup>
          </ReqoreControlGroup>
        </ReqoreControlGroup>
      </StyledComposer>
      {needsText ? (
        <StyledComposerProblem
          role='alert'
          className='reqraft-composer-problem'
          data-field-problem
          $color={theme.intents.warning}
        >
          <ReqoreIcon icon='AlertLine' size='small' color='warning' />
          <ReqoreSpan size='small' effect={{ color: theme.intents.warning }}>
            {needsText}
          </ReqoreSpan>
        </StyledComposerProblem>
      ) : null}
      {belowInput}
    </StyledContentsWrapper>
  );
});
