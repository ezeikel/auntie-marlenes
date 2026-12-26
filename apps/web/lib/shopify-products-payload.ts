type ProductEdgeLike = {
  node?: unknown;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isAdaptableShopifyProduct = (
  value: unknown,
): value is Record<string, unknown> => {
  if (!isRecord(value)) return false;
  const images = value.images;
  const variants = value.variants;
  return (
    isRecord(images) &&
    Array.isArray(images.edges) &&
    isRecord(variants) &&
    Array.isArray(variants.edges)
  );
};

/**
 * Read Storefront `products.edges[].node` from an unknown JSON payload.
 * Missing, null, or malformed `data` / `products` / `edges` become [].
 */
export const shopifyProductNodesFromPayload = (payload: unknown): unknown[] => {
  if (!isRecord(payload)) return [];

  const data = payload.data;
  if (!isRecord(data)) return [];

  const products = data.products;
  if (!isRecord(products)) return [];

  const edges = products.edges;
  if (!Array.isArray(edges)) return [];

  return edges
    .map((edge) =>
      isRecord(edge) ? (edge as ProductEdgeLike).node : undefined,
    )
    .filter(isAdaptableShopifyProduct);
};

export const asArray = <T>(value: T[] | null | undefined): T[] =>
  Array.isArray(value) ? value : [];
