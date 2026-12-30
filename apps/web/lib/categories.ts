export const CATEGORY_SLUGS = [
  'hair-care',
  'wigs-extensions',
  'skin-care',
  'body-care',
  'accessories',
  'kids',
  'mens',
  'styling',
] as const;

export type CategorySlug = (typeof CATEGORY_SLUGS)[number];

export const isKnownCategory = (slug: string): slug is CategorySlug =>
  (CATEGORY_SLUGS as readonly string[]).includes(slug);
