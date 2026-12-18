import type { IFormEngineLabels } from '../../../helpers/reqraftLabels';

/** How many names a folded status section's line gives before it counts the rest. */
export const FOLDED_NAMES_SHOWN = 5;

/**
 * What a folded status section says it holds, on the line in its card's place: its fields' names in the form's
 * order - every one where there are `FOLDED_NAMES_SHOWN` or fewer, else one fewer than that and how many more there
 * are - in the host's words (`foldedHolds`), so the line stays one line.
 */
export const foldedHolds = (
  names: string[],
  words: Pick<IFormEngineLabels, 'foldedHolds'>
): string =>
  names.length <= FOLDED_NAMES_SHOWN ?
    words.foldedHolds(names, 0)
  : words.foldedHolds(
      names.slice(0, FOLDED_NAMES_SHOWN - 1),
      names.length - (FOLDED_NAMES_SHOWN - 1)
    );
