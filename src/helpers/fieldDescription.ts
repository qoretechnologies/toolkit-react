/**
 * Does a field's long description say more than its one-line summary?
 *
 * The Qorus server copies a field's plain-text `short_desc` into its markdown
 * `desc` whenever the field declares no `desc` of its own
 * (`QorusMapManager::getUiFieldInfo()`), so a `desc` alone does not mean there
 * is anything more to read. Offering help on every field meant most help opened
 * a dialog repeating the line already under the field, which teaches people the
 * affordance is worth nothing. qorus-ide answers the same question the same way
 * (`getFieldLongDescription` in its `helpers/descriptions.ts`).
 */

/** Whitespace-, case- and trailing-full-stop-insensitive. */
const comparisonKey = (value: string): string =>
  value
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.\s]+$/, '')
    .toLowerCase();

/** Enough of markdown removed that `**Webhooks**` reads as the word it styles. */
const plainText = (markdown: string): string =>
  markdown
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/!?\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/(\*\*|__|\*|_)(.+?)\1/g, '$2');

export const fieldHasLongDescription = (field?: {
  desc?: unknown;
  short_desc?: unknown;
}): boolean => {
  const long = typeof field?.desc === 'string' ? field.desc.trim() : '';
  if (!long) {
    return false;
  }
  const short = typeof field?.short_desc === 'string' ? field.short_desc.trim() : '';
  return !short || comparisonKey(short) !== comparisonKey(plainText(long));
};

/**
 * Does a description only repeat its name?
 *
 * A server often describes a field, a choice or a type with its own name: a step's connection field is called
 * "Connection to Shopify" and described as "Connection to Shopify". Drawn under the name, on its hover or in its
 * help, those words make the reader read the name twice and look for a difference that is not there. The
 * comparison is the one above: case, spacing, a trailing full stop and markdown do not count. Anything that is not
 * text (no description, a drawn one) is not a repeat.
 */
export const repeatsItsName = (description: unknown, name: unknown): boolean =>
  typeof description === 'string' &&
  typeof name === 'string' &&
  !!description.trim() &&
  !!name.trim() &&
  comparisonKey(plainText(description)) === comparisonKey(plainText(name));

/** The description, or nothing where it only repeats the name (see {@link repeatsItsName}). */
export const descriptionBeyondItsName = <T>(description: T, name: unknown): T | undefined =>
  repeatsItsName(description, name) ? undefined : description;
