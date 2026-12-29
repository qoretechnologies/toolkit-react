import { afterEach, describe, expect, it } from 'vitest';
import { colorSeenThrough, hostColorOf, paintOf } from '../src/components/form/engine/hostColor';

/* A calm form pins its toolbar and box headers in the color it sits on. A card that is only tinted is the page
   seen through the tint, a shade lighter: read as the tint at full strength, it drew near-white bands across a
   dark form. */
describe('the color a calm form sits on', () => {
  const page: [number, number, number] = [20, 20, 20];

  it('reads a computed background as a paint, and none where nothing is painted', () => {
    expect(paintOf('rgb(1, 2, 3)')).toEqual([1, 2, 3, 1]);
    expect(paintOf('rgba(241, 240, 238, 0.05)')).toEqual([241, 240, 238, 0.05]);
    expect(paintOf('rgba(0, 0, 0, 0)')).toBeUndefined();
    expect(paintOf('transparent')).toBeUndefined();
  });

  it('is the first opaque layer, and nothing further out', () => {
    expect(
      colorSeenThrough(
        [
          [10, 20, 30, 1],
          [255, 0, 0, 1],
        ],
        page
      )
    ).toEqual([10, 20, 30]);
  });

  it('sees a tinted card through to the surface under it', () => {
    expect(
      colorSeenThrough(
        [
          [241, 240, 238, 0.05],
          [20, 20, 20, 1],
        ],
        page
      )
    ).toEqual([31, 31, 31]);
  });

  it('draws the nearest tint last', () => {
    // black at half over 100 is 50; white at half over that is 152.5
    expect(
      colorSeenThrough(
        [
          [255, 255, 255, 0.5],
          [0, 0, 0, 0.5],
          [100, 100, 100, 1],
        ],
        page
      )
    ).toEqual([153, 153, 153]);
  });

  it('sees tints with no opaque layer under them over the page', () => {
    expect(colorSeenThrough([[255, 255, 255, 0.1]], page)).toEqual([44, 44, 44]);
  });

  it('is nothing where nothing above the form paints', () => {
    expect(colorSeenThrough([], page)).toBeUndefined();
  });

  describe('read from the page', () => {
    afterEach(() => {
      document.body.innerHTML = '';
    });

    it('walks up from the form through a tinted card to the surface under it', () => {
      document.body.innerHTML =
        '<div style="background-color: rgb(20, 20, 20)"><div style="background-color: rgba(241, 240, 238, 0.05)">' +
        '<div><div id="form"></div></div></div></div>';

      expect(hostColorOf(document.getElementById('form')!, [0, 0, 0])).toEqual([31, 31, 31]);
    });
  });
});
