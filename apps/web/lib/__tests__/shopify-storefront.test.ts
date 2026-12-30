import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sentry = vi.hoisted(() => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
  flush: vi.fn(async () => true),
  setContext: vi.fn(),
  setUser: vi.fn(),
}));
vi.mock('@sentry/nextjs', () => sentry);

vi.mock('next/server', () => ({
  after: (callback: () => unknown) => {
    void callback();
  },
}));

vi.mock('@/utils/analytics-server', () => ({
  track: vi.fn(),
}));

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
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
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
    expect(sentry.captureException).not.toHaveBeenCalled();
  });

  it('reports a Storefront 404 to Sentry', async () => {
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
    expect(sentry.captureException).toHaveBeenCalledOnce();
    expect(sentry.captureException.mock.calls[0]?.[0]).toMatchObject({
      name: 'StorefrontRequestError',
      status: 404,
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
    expect(sentry.captureException).toHaveBeenCalledOnce();
  });

  it('throws when Storefront credentials are missing', async () => {
    delete process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;

    await expect(storefrontFetch('query { shop { name } }')).rejects.toThrow(
      'Shopify Storefront API is not configured',
    );
    expect(sentry.captureException).toHaveBeenCalledOnce();
  });
});

describe('requireStorefrontField', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('returns the field when it is present', () => {
    expect(requireStorefrontField({ id: 'cart-1' }, 'cart')).toEqual({
      id: 'cart-1',
    });
  });

  it('throws when the field is missing', () => {
    expect(() => requireStorefrontField(undefined, 'cartCreate')).toThrow(
      StorefrontRequestError,
    );
    expect(sentry.captureException).toHaveBeenCalledOnce();
  });
});

describe('ProductNotFoundError', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...originalEnv,
      SHOPIFY_STOREFRONT_API_ENDPOINT: 'https://shop.example.test/graphql',
      SHOPIFY_STOREFRONT_ACCESS_TOKEN: 'test-token',
    };
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    vi.clearAllMocks();
  });

  it('uses a stable error name', () => {
    expect(new ProductNotFoundError('missing').name).toBe(
      'ProductNotFoundError',
    );
  });

  it('does not report a missing product to Sentry', async () => {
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
    expect(sentry.captureException).not.toHaveBeenCalled();
  });
});
