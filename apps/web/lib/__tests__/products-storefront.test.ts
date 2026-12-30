import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({
  after: (callback: () => unknown) => {
    void callback();
  },
}));

vi.mock('@/utils/analytics-server', () => ({
  track: vi.fn(),
}));

const shopifyProduct = {
  id: 'gid://shopify/Product/1',
  handle: 'honey-mask',
  title: 'Honey Mask',
  descriptionHtml: '<p>Mask</p>',
  vendor: 'TGIN',
  productType: 'Hair Care',
  images: {
    edges: [{ node: { url: 'https://cdn.example/img.jpg', altText: 'Mask' } }],
  },
  variants: {
    edges: [
      {
        node: {
          id: 'gid://shopify/ProductVariant/1',
          title: 'Default',
          price: { amount: '12.00', currencyCode: 'GBP' },
          availableForSale: true,
          selectedOptions: [{ name: 'Title', value: 'Default' }],
        },
      },
    ],
  },
};

describe('product Storefront actions', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      SHOPIFY_STOREFRONT_API_ENDPOINT: 'https://shop.example.test/graphql',
      SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-token',
    };
    vi.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('throws ProductNotFoundError when Shopify returns a null product handle', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: { productByHandle: null } }),
      }),
    );

    const { getProductByHandle } = await import('@/app/actions/products');
    await expect(
      getProductByHandle({ handle: 'missing-product' }),
    ).rejects.toMatchObject({ name: 'ProductNotFoundError' });
  });

  it('throws StorefrontRequestError instead of reading product from a 404 body', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({
          errors: [{ message: 'Not Found', extensions: { code: 'NOT_FOUND' } }],
        }),
      }),
    );

    const { getProductVariantId } = await import('@/app/actions/products');
    await expect(
      getProductVariantId({ productId: 'gid://shopify/Product/1' }),
    ).rejects.toMatchObject({
      name: 'StorefrontRequestError',
      status: 404,
    });
  });

  it('throws StorefrontRequestError when a products query 404s', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: false,
        status: 404,
        json: async () => ({
          errors: [{ message: 'Not Found', extensions: { code: 'NOT_FOUND' } }],
        }),
      }),
    );

    const { searchProducts } = await import('@/app/actions/products');
    await expect(searchProducts({ query: 'Braids' })).rejects.toMatchObject({
      name: 'StorefrontRequestError',
      status: 404,
    });
  });

  it('returns a product when Storefront data is present', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: { productByHandle: shopifyProduct } }),
      }),
    );

    const { getProductByHandle } = await import('@/app/actions/products');
    await expect(
      getProductByHandle({ handle: 'honey-mask' }),
    ).resolves.toMatchObject({
      handle: 'honey-mask',
      name: 'Honey Mask',
    });
  });
});
