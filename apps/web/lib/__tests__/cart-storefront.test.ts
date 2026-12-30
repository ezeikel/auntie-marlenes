import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sentry = vi.hoisted(() => ({
  captureException: vi.fn(),
  captureMessage: vi.fn(),
  flush: vi.fn(async () => true),
  setContext: vi.fn(),
  setUser: vi.fn(),
}));
vi.mock('@sentry/nextjs', () => sentry);

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => undefined,
    set: vi.fn(),
  }),
}));

vi.mock('next/cache', () => ({
  revalidateTag: vi.fn(),
}));

vi.mock('next/server', () => ({
  after: (callback: () => unknown) => {
    void callback();
  },
}));

vi.mock('@/auth', () => ({
  auth: async () => null,
}));

vi.mock('@/utils/analytics-server', () => ({
  track: vi.fn(),
}));

describe('cart Storefront actions', () => {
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

  it('throws StorefrontRequestError when a cart lookup 404s', async () => {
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

    const { getCart } = await import('@/app/actions/cart');
    await expect(
      getCart({ cartId: 'gid://shopify/Cart/1' }),
    ).rejects.toMatchObject({
      name: 'StorefrontRequestError',
      status: 404,
    });
    expect(sentry.captureException).toHaveBeenCalledOnce();
  });

  it('returns the cart when Storefront data is present', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          data: { cart: { id: 'gid://shopify/Cart/1', lines: { edges: [] } } },
        }),
      }),
    );

    const { getCart } = await import('@/app/actions/cart');
    await expect(
      getCart({ cartId: 'gid://shopify/Cart/1' }),
    ).resolves.toMatchObject({ id: 'gid://shopify/Cart/1' });
    expect(sentry.captureException).not.toHaveBeenCalled();
  });
});
