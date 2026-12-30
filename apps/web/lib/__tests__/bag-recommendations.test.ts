import { describe, expect, it } from 'vitest';
import { pickBagRecommendations } from '../bag-recommendations';
import type { Product } from '../constants';

const product = (id: string): Product => ({
  id,
  handle: id,
  name: id,
  brand: 'Brand',
  category: 'Hair Care',
  description: '',
  price: 10,
  currencyCode: 'GBP',
  image: '/placeholder.svg',
  inStock: true,
});

describe('pickBagRecommendations', () => {
  it('keeps the bag usable when there are no recommendations', () => {
    expect(
      pickBagRecommendations({
        products: [],
        cartLines: [
          {
            node: {
              merchandise: { product: { id: 'gid://shopify/Product/1' } },
            },
          },
        ],
      }),
    ).toEqual([]);
  });

  it('excludes products already in the bag', () => {
    const products = [product('a'), product('b'), product('c')];

    expect(
      pickBagRecommendations({
        products,
        cartLines: [{ node: { merchandise: { product: { id: 'b' } } } }],
        limit: 6,
      }).map((item) => item.id),
    ).toEqual(['a', 'c']);
  });
});
