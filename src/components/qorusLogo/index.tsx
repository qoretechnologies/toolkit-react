// Copyright 2026 Qore Technologies, s.r.o.
// The Qorus logo, one drawing for every product that shows it: the Qorus.Cloud lockup, the Qorus wordmark, or the
// symbol of either, with its images inside so a product serves no files.

import { useReqoreTheme } from '@qoretechnologies/reqore';
import { getReadableColor } from '@qoretechnologies/reqore/dist/helpers/colors';
import { HTMLAttributes, memo } from 'react';
import styled from 'styled-components';
import { htmlElementProps } from '../../helpers/domProps';
import { useReqraftLabels } from '../../helpers/reqraftLabels';
import { usePhoneViewport } from '../../hooks/usePhoneViewport';
import { QORUS_CLOUD_SYMBOL, QORUS_SYMBOL, QORUS_WORDMARK } from './assets';
import { IReqraftQorusLogoLabels } from './labels';

export { DEFAULT_QORUS_LOGO_LABELS } from './labels';
export type { IReqraftQorusLogoLabels } from './labels';

/**
 * `cloud`: the Qorus.Cloud lockup, the Q symbol with "Qorus" and a dimmed ".Cloud". `wordmark`: the Qorus wordmark,
 * the solid Q with the product's name, for an instance of one's own.
 */
export type TReqraftQorusLogoVariant = 'cloud' | 'wordmark';

export interface IReqraftQorusLogoProps extends Omit<HTMLAttributes<HTMLSpanElement>, 'children'> {
  /** `cloud` (default) or `wordmark`. */
  variant?: TReqraftQorusLogoVariant;
  /** The symbol alone, the variant's own Q: where a row has no room for the words. */
  compact?: boolean;
  /**
   * The symbol alone on a phone only, where a row of controls beside the logo leaves no room for the words (a
   * header); wider, the whole logo.
   */
  compactOnPhone?: boolean;
  /**
   * Keep ".Cloud" on a phone too, where the logo has the room for the whole name (a dialog). By default a phone
   * leaves it out, so a narrow header reads "Qorus".
   */
  keepDomain?: boolean;
  /** The logo's height in px, and the symbol's size. Default 26. */
  size?: number;
  /** The names, where they are not English. */
  labels?: Partial<IReqraftQorusLogoLabels>;
}

/** The lockup: the symbol and the words on one line, the words at a heavy weight. */
const StyledLockup = styled.span<{ $size: number; $color: string }>`
  display: inline-flex;
  align-items: center;
  gap: ${({ $size }) => Math.round($size * 0.38)}px;
  font-weight: 800;
  letter-spacing: -0.01em;
  font-size: ${({ $size }) => Math.round($size * 0.77)}px;
  line-height: 1;
  color: ${({ $color }) => $color};
  white-space: nowrap;
  vertical-align: middle;
`;

/** The product's domain after the word: lighter and dimmed, so "Qorus" still leads. */
const StyledDomain = styled.span`
  font-weight: 500;
  opacity: 0.55;
`;

/** Whether a text color is dark: then the logo sits on a light background. */
const isDarkText = (color: string): boolean => {
  const hex = color.replace('#', '');
  const full = hex.length === 3 ? hex.replace(/./g, (digit) => digit + digit) : hex.slice(0, 6);
  const [red, green, blue] = [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16));
  return (
    [red, green, blue].every(Number.isFinite) && red * 0.299 + green * 0.587 + blue * 0.114 < 128
  );
};

const StyledImage = styled.img`
  display: block;
  flex: 0 0 auto;
`;

/**
 * The Qorus logo. `cloud` draws the Qorus.Cloud lockup (the symbol, "Qorus", and a dimmed ".Cloud"); `wordmark` the
 * Qorus wordmark. `compact` draws the variant's symbol alone, and `compactOnPhone` does so on a phone only.
 *
 * On a phone the lockup leaves out ".Cloud", so a narrow header reads "Qorus"; `keepDomain` keeps it where there is
 * the room. What a phone is comes from Reqore's breakpoint (`usePhoneViewport`), never from a width of the logo's
 * own. The logo is one image to a screen reader, named for the product.
 */
export const ReqraftQorusLogo = memo(
  ({
    variant = 'cloud',
    compact,
    compactOnPhone,
    keepDomain,
    size = 26,
    labels,
    className,
    style,
    ...rest
  }: IReqraftQorusLogoProps) => {
    const theme = useReqoreTheme();
    // Reqore's phone width from the media query (`usePhoneViewport`): Reqore's `isMobile` is pinned off in tests
    const isMobile = usePhoneViewport();
    const words = { ...useReqraftLabels().qorusLogo, ...labels };
    const cloud = variant !== 'wordmark';
    const symbolOnly = !!compact || (!!compactOnPhone && !!isMobile);
    const name = cloud ? words.cloud : words.qorus;
    const elementProps = htmlElementProps(rest);
    const textColor = getReadableColor(theme, undefined, undefined, true);
    const classes = `reqraft-qorus-logo${className ? ` ${className}` : ''}`;
    const look =
      symbolOnly ? 'symbol'
      : cloud ? 'cloud'
      : 'wordmark';

    if (!cloud && !symbolOnly) {
      // the wordmark is one image, about 5.6 times as wide as it is tall
      return (
        <span
          {...elementProps}
          className={classes}
          data-qorus-logo={look}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            verticalAlign: 'middle',
            ...style,
          }}
        >
          <StyledImage
            src={QORUS_WORDMARK}
            alt={name}
            height={size}
            // the artwork's words are white: on a light background they turn dark, and the Q keeps its hue
            style={isDarkText(textColor) ? { filter: 'invert(1) hue-rotate(180deg)' } : undefined}
          />
        </span>
      );
    }

    return (
      <StyledLockup
        {...elementProps}
        className={classes}
        role='img'
        aria-label={name}
        data-qorus-logo={look}
        $size={size}
        $color={textColor}
        style={style}
      >
        <StyledImage
          src={cloud ? QORUS_CLOUD_SYMBOL : QORUS_SYMBOL}
          alt=''
          width={size}
          height={size}
          style={{ objectFit: 'contain' }}
        />
        {symbolOnly ? null : (
          <span aria-hidden>
            Qorus
            {isMobile && !keepDomain ? null : <StyledDomain>.Cloud</StyledDomain>}
          </span>
        )}
      </StyledLockup>
    );
  }
);

ReqraftQorusLogo.displayName = 'ReqraftQorusLogo';
