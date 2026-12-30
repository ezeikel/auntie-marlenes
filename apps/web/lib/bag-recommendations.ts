import type { Product } from '@/lib/constants';

type CartLineEdge = {
  node?: {
    merchandise?: {
      product?: {
        id?: string;
      } | null;
    } | null;
  } | null;
};

export const pickBagRecommendations = ({
  products,
  cartLines,
  limit = 6,
}: {
  products: Product[];
  cartLines?: CartLineEdge[] | null;
  limit?: number;
}): Product[] => {
  const cartProductIds = new Set(
    (cartLines ?? [])
      .map((edge) => edge.node?.merchandise?.product?.id)
      .filter((id): id is string => Boolean(id)),
  );

  return products
    .filter((product) => !cartProductIds.has(product.id))
    .slice(0, limit);
};
