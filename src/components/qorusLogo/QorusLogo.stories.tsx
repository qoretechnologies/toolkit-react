// Copyright 2026 Qore Technologies, s.r.o.
import { StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';

import { LightTheme, PHONE_VIEWPORT } from '../../stories/tracking';
import { withTouchScreen } from '../../stories/touchScreen';
import { StoryMeta } from '../../types';
import { ReqraftQorusLogo } from './index';

const meta = {
  component: ReqraftQorusLogo,
  title: 'Components/QorusLogo',
} as StoryMeta<typeof ReqraftQorusLogo>;

export default meta;
type Story = StoryObj<typeof meta>;

const logos = (canvasElement: HTMLElement) =>
  Array.from(canvasElement.querySelectorAll<HTMLElement>('.reqraft-qorus-logo'));

/** A logo draws the look it says, and is one image named for the product. */
const expectLogo = async (
  logo: HTMLElement,
  look: 'cloud' | 'wordmark' | 'symbol',
  name: string,
  words?: string
) => {
  await expect(logo).toHaveAttribute('data-qorus-logo', look);
  if (look === 'wordmark') {
    await expect(logo.querySelector('img')).toHaveAccessibleName(name);
  } else {
    await expect(logo).toHaveAttribute('role', 'img');
    await expect(logo).toHaveAccessibleName(name);
  }
  if (words === undefined) {
    await expect(logo.textContent).toBe('');
  } else {
    await expect(logo.textContent).toBe(words);
  }
  // every image is inside the component: nothing is fetched from the host
  for (const image of Array.from(logo.querySelectorAll('img'))) {
    await expect(image.getAttribute('src')).toMatch(/^data:image\//);
    await waitFor(() => expect((image as HTMLImageElement).naturalWidth).toBeGreaterThan(0));
  }
};

/** Every logo sits on one line, inside the canvas. */
const expectOnOneLine = async (canvasElement: HTMLElement, size: number) => {
  const edge = canvasElement.getBoundingClientRect().right;
  for (const logo of logos(canvasElement)) {
    const box = logo.getBoundingClientRect();
    await expect(box.height).toBeLessThanOrEqual(size + 2);
    await expect(box.right).toBeLessThanOrEqual(edge + 0.5);
  }
};

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
    <span style={{ fontSize: 11, opacity: 0.7 }}>{label}</span>
    <div>{children}</div>
  </div>
);

const AllLooks = () => (
  <div style={{ display: 'flex', flexDirection: 'column', gap: 20, minWidth: 0 }}>
    <Row label='Qorus.Cloud'>
      <ReqraftQorusLogo />
    </Row>
    <Row label='Qorus wordmark'>
      <ReqraftQorusLogo variant='wordmark' />
    </Row>
    <Row label='Qorus.Cloud symbol'>
      <ReqraftQorusLogo compact />
    </Row>
    <Row label='Qorus symbol'>
      <ReqraftQorusLogo variant='wordmark' compact />
    </Row>
    <Row label='Symbol on a phone only'>
      <ReqraftQorusLogo compactOnPhone />
    </Row>
    <Row label='Qorus.Cloud, 40 px'>
      <ReqraftQorusLogo size={40} />
    </Row>
    <Row label='The whole name on a phone too'>
      <ReqraftQorusLogo keepDomain />
    </Row>
  </div>
);

export const Default: Story = {
  render: () => <AllLooks />,
  parameters: {
    docs: {
      description: {
        story:
          'Renders every look of the Qorus logo on the dark theme: the Qorus.Cloud lockup (the Q symbol, "Qorus" and a dimmed ".Cloud"), the Qorus wordmark, the symbol of each alone, a logo that becomes the symbol only on a phone (here the whole lockup), the lockup at 40 px, and a lockup that keeps ".Cloud" on a phone too (here as the first). Each is one image named for the product, and its images come from inside the component.',
      },
    },
  },
  async play({ canvasElement }) {
    const [cloud, wordmark, cloudSymbol, symbol, phoneOnly, large, wholeName] =
      logos(canvasElement);
    await expectLogo(cloud, 'cloud', 'Qorus.Cloud', 'Qorus.Cloud');
    await expectLogo(wordmark, 'wordmark', 'Qorus');
    // on the dark theme the wordmark is drawn as it is
    await expect(getComputedStyle(wordmark.querySelector('img')!).filter).toBe('none');
    await expectLogo(cloudSymbol, 'symbol', 'Qorus.Cloud');
    await expectLogo(symbol, 'symbol', 'Qorus');
    await expectLogo(phoneOnly, 'cloud', 'Qorus.Cloud', 'Qorus.Cloud');
    await expectLogo(large, 'cloud', 'Qorus.Cloud', 'Qorus.Cloud');
    await expectLogo(wholeName, 'cloud', 'Qorus.Cloud', 'Qorus.Cloud');
    // the domain is dimmed, so "Qorus" leads
    const domain = Array.from(cloud.querySelectorAll('span')).find(
      (span) => span.textContent === '.Cloud'
    )!;
    await expect(Number(getComputedStyle(domain).opacity)).toBeLessThan(1);
    await expect(large.getBoundingClientRect().height).toBeGreaterThan(
      cloud.getBoundingClientRect().height
    );
    await expectOnOneLine(canvasElement, 40);
  },
};

export const OnALightTheme: Story = {
  render: () => (
    <LightTheme>
      <AllLooks />
    </LightTheme>
  ),
  parameters: {
    docs: {
      description: {
        story:
          "Renders every look of the logo on the light theme: the words of the Qorus.Cloud lockup take the dark text color that reads on it, and the wordmark's words turn dark while its Q keeps its purple.",
      },
    },
  },
  async play({ canvasElement }) {
    const [cloud, wordmark] = logos(canvasElement);
    await expectLogo(cloud, 'cloud', 'Qorus.Cloud', 'Qorus.Cloud');
    // the wordmark's white words turn dark on the light background
    await expect(getComputedStyle(wordmark.querySelector('img')!).filter).toContain('invert');
    const [red, green, blue] = getComputedStyle(cloud).color.match(/\d+/g)!.map(Number);
    await expect(red + green + blue).toBeLessThan(3 * 128);
  },
};

export const OnAPhone: Story = {
  tags: ['touch'],
  render: () => <AllLooks />,
  parameters: {
    qlip: { viewport: PHONE_VIEWPORT },
    docs: {
      description: {
        story:
          'Renders every look of the logo on a phone (390 px): the Qorus.Cloud lockup leaves out ".Cloud" and reads "Qorus", the wordmark and both symbols stay as they are, the logo that becomes the symbol on a phone shows the Q alone, and the lockup that keeps its domain still reads "Qorus.Cloud". Each still names the product.',
      },
    },
  },
  async play({ canvasElement }) {
    // the frame at a phone's width, as the capture is
    await withTouchScreen(async () => {
      // the phone width is read once the logo has mounted
      await waitFor(() => expect(logos(canvasElement)[0].textContent).toBe('Qorus'));
      const [cloud, wordmark, cloudSymbol, symbol, phoneOnly, large, wholeName] =
        logos(canvasElement);
      await expectLogo(cloud, 'cloud', 'Qorus.Cloud', 'Qorus');
      await expectLogo(wordmark, 'wordmark', 'Qorus');
      await expectLogo(cloudSymbol, 'symbol', 'Qorus.Cloud');
      await expectLogo(symbol, 'symbol', 'Qorus');
      await expectLogo(phoneOnly, 'symbol', 'Qorus.Cloud');
      await expectLogo(large, 'cloud', 'Qorus.Cloud', 'Qorus');
      // a dialog has the room for the whole name
      await expectLogo(wholeName, 'cloud', 'Qorus.Cloud', 'Qorus.Cloud');
      await expectOnOneLine(canvasElement, 40);
    });
  },
};
