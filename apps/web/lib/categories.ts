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

const PRODUCT_TYPE_TO_SLUG: Record<string, CategorySlug> = {
  'hair care': 'hair-care',
  'wigs & extensions': 'wigs-extensions',
  'wigs and extensions': 'wigs-extensions',
  'skin care': 'skin-care',
  skincare: 'skin-care',
  'body care': 'body-care',
  accessories: 'accessories',
  kids: 'kids',
  mens: 'mens',
  "men's": 'mens',
  styling: 'styling',
};

export const isKnownCategory = (slug: string): slug is CategorySlug =>
  (CATEGORY_SLUGS as readonly string[]).includes(slug);

export const categorySlugFromProductType = (
  productType?: string | null,
): CategorySlug | null => {
  if (!productType) return null;

  const normalised = productType.trim().toLowerCase();
  if (PRODUCT_TYPE_TO_SLUG[normalised]) {
    return PRODUCT_TYPE_TO_SLUG[normalised];
  }

  const slug = normalised
    .replace(/&/g, ' ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return isKnownCategory(slug) ? slug : null;
};

export const categoryHrefFromProductType = (
  productType?: string | null,
): string => {
  const slug = categorySlugFromProductType(productType);
  return slug ? `/${slug}` : '/shop';
};
