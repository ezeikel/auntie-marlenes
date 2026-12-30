import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ProductNotFoundError,
  requireStorefrontField,
  StorefrontRequestError,
  storefrontFetch,
} from '../shopify-storefront';

describe('storefrontFetch', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      SHOPIFY_STOREFRONT_API_ENDPOINT: 'https://shop.example.test/graphql',
      SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-token',
    };
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns GraphQL data from a successful response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ data: { product: { id: '1' } } }),
      }),
    );

    await expect(
      storefrontFetch<{ product: { id: string } }>('query { product }'),
    ).resolves.toEqual({ product: { id: '1' } });
  });

  it('throws a StorefrontRequestError when Shopify returns 404 without data', async () => {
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

    await expect(storefrontFetch('query { product }')).rejects.toMatchObject({
      name: 'StorefrontRequestError',
      status: 404,
      message: 'Shopify Storefront API request failed (404): Not Found',
    });
  });

  it('throws when a 200 response has no data object', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ errors: [{ message: 'boom' }] }),
      }),
    );

    await expect(storefrontFetch('query { products }')).rejects.toBeInstanceOf(
      StorefrontRequestError,
    );
  });

  it('throws when Storefront credentials are missing', async () => {
    delete process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;

    await expect(storefrontFetch('query { shop { name } }')).rejects.toThrow(
      'Shopify Storefront API is not configured',
    );
  });
});

describe('requireStorefrontField', () => {
  it('returns the field when it is present', () => {
    expect(requireStorefrontField({ id: 'cart-1' }, 'cart')).toEqual({
      id: 'cart-1',
    });
  });

  it('throws when the field is missing', () => {
    expect(() => requireStorefrontField(undefined, 'cartCreate')).toThrow(
      StorefrontRequestError,
    );
  });
});

describe('ProductNotFoundError', () => {
  it('uses a stable error name', () => {
    expect(new ProductNotFoundError('missing').name).toBe(
      'ProductNotFoundError',
    );
  });
});
