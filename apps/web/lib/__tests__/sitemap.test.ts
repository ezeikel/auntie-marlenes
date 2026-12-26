import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/server', () => ({
  after: (callback: () => unknown) => {
    void callback();
  },
}));

vi.mock('@/utils/analytics-server', () => ({
  track: vi.fn(async () => undefined),
}));

vi.mock('@/lib/sanity-blog', () => ({
  getAllPosts: vi.fn(async () => []),
}));

import { getProducts } from '@/app/actions/products';
import sitemap from '@/app/sitemap';
import { SITE_URL } from '@/lib/site';

const STATIC_PATHS = ['/', '/shop', '/sale', '/blog'];

const jsonResponse = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

const completeProduct = {
  id: 'gid://shopify/Product/1',
  handle: 'shea-butter',
  title: 'Shea Butter',
  descriptionHtml: '<p>Butter</p>',
  vendor: 'Auntie',
  productType: 'Hair Care',
  images: {
    edges: [{ node: { url: 'https://cdn.example/shea.jpg', altText: 'Shea' } }],
  },
  variants: {
    edges: [
      {
        node: {
          id: 'gid://shopify/ProductVariant/1',
          title: 'Default',
          price: { amount: '12.00', currencyCode: 'GBP' },
          compareAtPrice: null,
          availableForSale: true,
        },
      },
    ],
  },
  options: [],
  metafields: [],
};

const expectStaticSitemapEntries = (
  entries: Awaited<ReturnType<typeof sitemap>>,
) => {
  expect(Array.isArray(entries)).toBe(true);
  const urls = entries.map((entry) => entry.url);
  for (const path of STATIC_PATHS) {
    const expected = path === '/' ? SITE_URL : `${SITE_URL}${path}`;
    expect(urls).toContain(expected);
  }
  for (const entry of entries) {
    expect(entry.url).toEqual(expect.any(String));
    expect(entry.url.length).toBeGreaterThan(0);
  }
};

describe('sitemap product fetch guards', () => {
  beforeEach(() => {
    vi.stubEnv(
      'SHOPIFY_STOREFRONT_API_ENDPOINT',
      'https://shop.example/api/graphql.json',
    );
    vi.stubEnv('SHOPIFY_STOREFRONT_ACCESS_TOKEN', 'test-token');
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns an empty product list for an empty Storefront payload', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({ data: { products: { edges: [] } } }),
    );

    await expect(getProducts()).resolves.toEqual([]);
  });

  it('returns an empty product list when data or products is undefined', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({}));
    await expect(getProducts()).resolves.toEqual([]);

    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ data: null }));
    await expect(getProducts()).resolves.toEqual([]);

    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ data: {} }));
    await expect(getProducts()).resolves.toEqual([]);

    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ data: { products: null } }),
    );
    await expect(getProducts()).resolves.toEqual([]);
  });

  it('propagates Storefront HTTP, network, and JSON errors from getProducts', async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new Error('network down'));
    await expect(getProducts()).rejects.toThrow('network down');

    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse({ errors: [{ message: 'unavailable' }] }, 500),
    );
    await expect(getProducts()).rejects.toThrow(
      'Storefront products request failed with status 500',
    );

    vi.mocked(fetch).mockResolvedValueOnce(
      new Response('not-json', { status: 200 }),
    );
    await expect(getProducts()).rejects.toThrow();
  });

  it.each([
    {
      name: 'empty',
      mock: () =>
        vi
          .mocked(fetch)
          .mockResolvedValue(
            jsonResponse({ data: { products: { edges: [] } } }),
          ),
    },
    {
      name: 'undefined',
      mock: () => vi.mocked(fetch).mockResolvedValue(jsonResponse({})),
    },
    {
      name: 'error',
      mock: () =>
        vi.mocked(fetch).mockRejectedValue(new Error('storefront down')),
    },
  ])(
    'sitemap() resolves with static entries when the product fetch is $name',
    async ({ mock }) => {
      mock();

      const entries = await sitemap();
      expectStaticSitemapEntries(entries);
      expect(entries.some((entry) => entry.url.includes('/product/'))).toBe(
        false,
      );
    },
  );

  it('includes product URLs when the Storefront payload is well formed', async () => {
    vi.mocked(fetch).mockResolvedValue(
      jsonResponse({
        data: { products: { edges: [{ node: completeProduct }] } },
      }),
    );

    const entries = await sitemap();
    expectStaticSitemapEntries(entries);
    expect(entries.map((entry) => entry.url)).toContain(
      `${SITE_URL}/product/shea-butter`,
    );
  });
});
