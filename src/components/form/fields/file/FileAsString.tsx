// Copyright 2026 Qore Technologies, s.r.o.
import {
  ReqoreButton,
  ReqoreControlGroup,
  ReqoreH4,
  ReqoreIcon,
  ReqoreInput,
  ReqoreMessage,
  ReqoreP,
  ReqorePanel,
} from '@qoretechnologies/reqore';
import { IWithReqoreSize } from '@qoretechnologies/reqore/dist/types/global';
import { filesize } from 'filesize';
import { reduce, size } from 'lodash';
import React, { ChangeEvent, memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Accept, DropzoneOptions, useDropzone } from 'react-dropzone';
import { useReqraftLabels } from '../../../../helpers/reqraftLabels';
import { useCoarsePointer } from '../../../../hooks/useCoarsePointer';
import { useReadableOpacity } from '../../../../hooks/useReadableOpacity';
import {
  FILE_AS_STRING_MAX_BYTES,
  formatFileAsStringMaxSize,
  inlineFileAsStringByteSize,
  isInlineFileAsString,
  readTextFileAsString,
} from './fileAsStringCodec';

/** Display-only bullets for a loaded sensitive key; actual secret text never enters the DOM. */
const MASKED_SECRET_DISPLAY = '••••••••••••';

export interface IReqraftFileAsStringFormFieldProps extends IWithReqoreSize {
  value?: string;
  onChange?: (value: string | undefined) => void;
  sensitive?: boolean;
  disabled?: boolean;
  readonly?: boolean;
  readOnly?: boolean;
  options?: DropzoneOptions;
  /** Maximum accepted file size in bytes (defaults to `FILE_AS_STRING_MAX_BYTES`, 5 MiB). */
  maxBytes?: number;
  'aria-label'?: string;
}

export const ReqraftFileAsStringFormField = memo(
  ({
    value,
    onChange,
    sensitive,
    disabled,
    readonly,
    readOnly,
    options = {},
    maxBytes: maxBytesProp,
    size: fieldSize,
    'aria-label': ariaLabel,
  }: IReqraftFileAsStringFormFieldProps) => {
    const fieldWords = useReqraftLabels().fields;
    const isTouch = useCoarsePointer();
    const hintOpacity = useReadableOpacity(0.6);
    const isReadOnly = !!(readonly || readOnly);
    const isDisabled = !!(disabled || isReadOnly);
    const maxBytes = maxBytesProp ?? options.maxSize ?? FILE_AS_STRING_MAX_BYTES;
    const maxSizeLabel = useMemo(() => formatFileAsStringMaxSize(maxBytes), [maxBytes]);

    const hasValue = typeof value === 'string' && value.length > 0;
    const isInline = isInlineFileAsString(value);

    const [chosenFile, setChosenFile] = useState<{ name: string; size: number } | undefined>(
      undefined
    );
    const [rejectionError, setRejectionError] = useState<string | undefined>(undefined);
    const [pathDraft, setPathDraft] = useState<string>(() =>
      !sensitive && hasValue && !isInline ? value : ''
    );
    const [typingSensitivePath, setTypingSensitivePath] = useState<boolean>(false);

    useEffect(() => {
      if (!hasValue || !isInline) {
        setChosenFile(undefined);
      }
      if (sensitive) {
        // Never copy a loaded sensitive value into local text-input state; only
        // allow typing while the user is actively entering a new path.
        if (!hasValue || isInline) {
          setPathDraft('');
          setTypingSensitivePath(false);
        } else if (!typingSensitivePath) {
          setPathDraft('');
        }
        return;
      }
      setTypingSensitivePath(false);
      if (!hasValue) {
        setPathDraft('');
      } else if (!isInline) {
        setPathDraft(value);
      }
    }, [value, sensitive, hasValue, isInline, typingSensitivePath]);

    const extensions = useMemo(() => {
      if (!options.accept) {
        return [];
      }
      return reduce<Accept, string[]>(
        options.accept,
        (acc, ext) => [...acc, ...ext],
        []
      );
    }, [options.accept]);

    const extensionsText = useMemo(() => extensions.join(', '), [extensions]);

    const handleFiles = useCallback(
      async (files: File[]) => {
        const [file] = files;
        if (!file) {
          return;
        }
        const result = await readTextFileAsString(file, maxBytes);
        if ('reason' in result) {
          if (result.reason === 'too-large') {
            setRejectionError(fieldWords.fileAsStringTooLarge(result.name, maxSizeLabel));
          } else if (result.reason === 'empty') {
            setRejectionError(fieldWords.fileAsStringEmpty(result.name));
          } else {
            setRejectionError(fieldWords.fileAsStringNotText(result.name));
          }
          return;
        }
        setRejectionError(undefined);
        setChosenFile(sensitive ? undefined : { name: result.name, size: result.size });
        setPathDraft('');
        setTypingSensitivePath(false);
        onChange?.(result.value);
      },
      [maxBytes, maxSizeLabel, fieldWords, sensitive, onChange]
    );

    /* Let `handleFiles` validate size and text content itself so every refusal
       produces our explicit message (instead of being silently dropped by dropzone). */
    const { getRootProps, getInputProps } = useDropzone({
      ...options,
      maxSize: undefined,
      accept: undefined,
      disabled: isDisabled,
      maxFiles: 1,
      multiple: false,
      onDrop: (acceptedFiles, fileRejections) => {
        const picked = acceptedFiles[0] ?? fileRejections[0]?.file;
        if (picked) {
          void handleFiles([picked]);
        }
      },
    });

    const handlePathChange = useCallback(
      (event: ChangeEvent<HTMLInputElement>) => {
        const next = event.target.value;
        setRejectionError(undefined);
        setChosenFile(undefined);
        setPathDraft(next);
        if (sensitive) {
          setTypingSensitivePath(next.length > 0);
        }
        onChange?.(next === '' ? undefined : next);
      },
      [onChange, sensitive]
    );

    const handlePathBlur = useCallback(() => {
      if (sensitive && pathDraft.length > 0) {
        setTypingSensitivePath(false);
        setPathDraft('');
      }
    }, [sensitive, pathDraft]);

    const handleClear = useCallback(() => {
      setRejectionError(undefined);
      setChosenFile(undefined);
      setPathDraft('');
      setTypingSensitivePath(false);
      onChange?.(undefined);
    }, [onChange]);

    const contentStyle: React.CSSProperties = useMemo(
      () => ({
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
      }),
      []
    );

    const errorMessage = rejectionError ? (
      <ReqoreMessage intent='danger' size='small' flat opaque={false}>
        {rejectionError}
      </ReqoreMessage>
    ) : null;

    // 1. Sensitive private key already loaded or stored: masked like a password,
    //    never shown again in the form (no reveal toggle, no key material in DOM).
    if (sensitive && hasValue && !typingSensitivePath) {
      return (
        <ReqoreControlGroup vertical fluid gapSize='small'>
          <input {...getInputProps()} />
          <ReqoreControlGroup fluid wrap gapSize='small' style={{ maxWidth: '100%' }}>
            <ReqoreInput
              fluid
              type='password'
              autoComplete='new-password'
              readOnly
              disabled={disabled}
              icon='LockLine'
              size={fieldSize}
              value={MASKED_SECRET_DISPLAY}
              aria-label={ariaLabel}
              style={{ flex: '1 1 180px', minWidth: 0 }}
            />
            {!isDisabled ? (
              <ReqoreButton
                fixed
                icon='FileUploadLine'
                label={fieldWords.replaceFile}
                size={fieldSize}
                {...getRootProps()}
              />
            ) : null}
            {!isDisabled ? (
              <ReqoreButton
                fixed
                minimal
                icon='CloseLine'
                tooltip={fieldWords.remove}
                size={fieldSize}
                onClick={handleClear}
              />
            ) : null}
          </ReqoreControlGroup>
          {errorMessage}
        </ReqoreControlGroup>
      );
    }

    // 2. Non-sensitive inline file chosen (`data://... `): existing File field look.
    if (!sensitive && hasValue && isInline) {
      const byteSize = chosenFile?.size ?? inlineFileAsStringByteSize(value);
      return (
        <ReqoreControlGroup vertical fluid gapSize='small'>
          <input {...getInputProps()} />
          <ReqoreControlGroup fluid wrap gapSize='small' style={{ maxWidth: '100%' }}>
            <ReqoreButton
              fluid
              minimal
              intent='info'
              icon='FileLine'
              rightIcon='FileUploadLine'
              label={chosenFile?.name || fieldWords.uploadedFile}
              badge={String(filesize(byteSize))}
              description={fieldWords.uploadDifferentFile(
                size(extensions) > 0 ? extensionsText : fieldWords.textFileKind
              )}
              size={fieldSize}
              disabled={isDisabled}
              style={{ flex: '1 1 200px', minWidth: 0 }}
              {...getRootProps()}
            />
            {!isDisabled ? (
              <ReqoreButton
                fixed
                minimal
                icon='CloseLine'
                tooltip={fieldWords.remove}
                size={fieldSize}
                onClick={handleClear}
              />
            ) : null}
          </ReqoreControlGroup>
          {errorMessage}
        </ReqoreControlGroup>
      );
    }

    // 3. Non-sensitive stored path or address: stays visible and editable, with upload beside it.
    if (!sensitive && hasValue && !isInline) {
      return (
        <ReqoreControlGroup vertical fluid gapSize='small'>
          <input {...getInputProps()} />
          <ReqoreControlGroup fluid wrap gapSize='small' style={{ maxWidth: '100%' }}>
            <ReqoreInput
              fluid
              type='text'
              value={pathDraft}
              onChange={handlePathChange}
              onClearClick={isDisabled ? undefined : handleClear}
              readOnly={isReadOnly}
              disabled={disabled}
              size={fieldSize}
              placeholder={fieldWords.filePathOrAddressPlaceholder}
              aria-label={ariaLabel}
              style={{ flex: '1 1 200px', minWidth: 0 }}
            />
            {!isDisabled ? (
              <ReqoreButton
                fixed
                icon='FileUploadLine'
                label={fieldWords.uploadAFile}
                size={fieldSize}
                {...getRootProps()}
              />
            ) : null}
          </ReqoreControlGroup>
          {errorMessage}
        </ReqoreControlGroup>
      );
    }

    // 4. Empty (regular or sensitive): drop zone + path/address input below it.
    return (
      <ReqoreControlGroup vertical fluid gapSize='small'>
        <ReqorePanel
          contentStyle={contentStyle}
          {...getRootProps()}
          size='huge'
          disabled={isDisabled}
        >
          <input {...getInputProps()} />
          <ReqoreControlGroup vertical horizontalAlign='center'>
            <ReqoreH4 size='small'>
              <ReqoreIcon icon={sensitive ? 'LockLine' : 'FileAddLine'} size='small' />{' '}
              {isTouch ? fieldWords.chooseTextFile : fieldWords.clickOrDropTextFile}
            </ReqoreH4>
            <ReqoreP size='small' effect={{ opacity: hintOpacity }}>
              {extensionsText ?
                `${extensionsText} · ${fieldWords.maxFileSizeHint(maxSizeLabel)}`
              : fieldWords.maxFileSizeHint(maxSizeLabel)}
            </ReqoreP>
          </ReqoreControlGroup>
        </ReqorePanel>
        <ReqoreInput
          fluid
          type={sensitive ? 'password' : 'text'}
          autoComplete={sensitive ? 'new-password' : undefined}
          value={pathDraft}
          onChange={handlePathChange}
          onBlur={handlePathBlur}
          onClearClick={isDisabled || !pathDraft ? undefined : handleClear}
          readOnly={isReadOnly}
          disabled={disabled}
          size={fieldSize}
          placeholder={
            sensitive ?
              fieldWords.secretFilePathOrAddressPlaceholder
            : fieldWords.filePathOrAddressPlaceholder
          }
          aria-label={ariaLabel}
        />
        {errorMessage}
      </ReqoreControlGroup>
    );
  }
);
