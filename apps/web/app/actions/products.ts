'use server';

import { print } from 'graphql';
import { after } from 'next/server';
import { TRACKING_EVENTS } from '@/constants/events';
import type { Product } from '@/lib/constants';
import {
  GET_PRODUCT_BY_HANDLE_QUERY,
  GET_PRODUCT_QUERY,
  GET_PRODUCTS_QUERY,
} from '@/lib/graphql/queries';
import {
  adaptShopifyProduct,
  adaptShopifyProducts,
} from '@/lib/shopify-adapter';
import {
  ProductNotFoundError,
  requireStorefrontField,
  storefrontFetch,
} from '@/lib/shopify-storefront';
import { track } from '@/utils/analytics-server';

type ShopifyProductNode = Parameters<typeof adaptShopifyProduct>[0];

type ProductsConnection = {
  products?: {
    edges?: Array<{ node: ShopifyProductNode }>;
  } | null;
};

const gbCache = {
  cache: 'force-cache' as RequestCache,
  next: { revalidate: 3600 },
};

const cacheForCountry = (countryCode: string) =>
  countryCode === 'GB' ? gbCache : { cache: 'no-store' as RequestCache };

const mapProductEdges = (connection: ProductsConnection): Product[] => {
  const products = requireStorefrontField(connection.products, 'products');
  const edges = products.edges ?? [];
  return adaptShopifyProducts(edges.map((edge) => edge.node));
};

export const getProduct = async ({
  productId,
  countryCode = 'GB',
}: {
  productId: string;
  countryCode?: string;
}): Promise<Product> => {
  const data = await storefrontFetch<{ product: ShopifyProductNode | null }>(
    print(GET_PRODUCT_QUERY),
    { id: productId, country: countryCode },
    { cache: 'no-store' },
  );

  if (!data.product) {
    throw new ProductNotFoundError(`Product with id "${productId}" not found`);
  }

  return adaptShopifyProduct(data.product);
};

export const getProductByHandle = async ({
  handle,
  countryCode = 'GB',
}: {
  handle: string;
  countryCode?: string;
}): Promise<Product> => {
  const data = await storefrontFetch<{
    productByHandle: ShopifyProductNode | null;
  }>(
    print(GET_PRODUCT_BY_HANDLE_QUERY),
    { handle, country: countryCode },
    cacheForCountry(countryCode),
  );

  if (!data.productByHandle) {
    throw new ProductNotFoundError(`Product with handle "${handle}" not found`);
  }

  return adaptShopifyProduct(data.productByHandle);
};

export const getProducts = async (
  countryCode: string = 'GB',
): Promise<Product[]> => {
  const data = await storefrontFetch<ProductsConnection>(
    print(GET_PRODUCTS_QUERY),
    { country: countryCode },
    cacheForCountry(countryCode),
  );

  return mapProductEdges(data);
};

export const searchProducts = async ({
  query,
  productType,
  vendor,
  sortKey,
  reverse,
  first = 20,
  onSale,
  countryCode = 'GB',
  userId,
}: {
  query?: string;
  productType?: string;
  vendor?: string;
  sortKey?: 'TITLE' | 'PRICE' | 'CREATED_AT' | 'BEST_SELLING' | 'RELEVANCE';
  reverse?: boolean;
  first?: number;
  onSale?: boolean;
  countryCode?: string;
  userId?: string | null;
}): Promise<Product[]> => {
  // Build Shopify search query string
  let searchQuery = '';

  if (query) {
    searchQuery = query;
  }

  if (productType) {
    searchQuery += searchQuery
      ? ` AND product_type:"${productType}"`
      : `product_type:"${productType}"`;
  }

  if (vendor) {
    searchQuery += searchQuery
      ? ` AND vendor:"${vendor}"`
      : `vendor:"${vendor}"`;
  }

  const variables = {
    query: searchQuery || undefined,
    sortKey,
    reverse,
    first,
    country: countryCode,
  };

  const data = await storefrontFetch<ProductsConnection>(
    print(GET_PRODUCTS_QUERY),
    variables,
    cacheForCountry(countryCode),
  );

  let adaptedProducts = mapProductEdges(data);

  // Client-side filter for onSale if needed (compareAtPrice > price)
  if (onSale) {
    adaptedProducts = adaptedProducts.filter(
      (product) =>
        product.compareAtPrice && product.compareAtPrice > product.price,
    );
  }

  // Track product search event (non-blocking)
  after(async () => {
    await track(
      TRACKING_EVENTS.PRODUCT_SEARCH,
      {
        query: query || '',
        product_type: productType,
        vendor,
        sort_key: sortKey,
        reverse,
        on_sale: onSale,
        country_code: countryCode,
        results_count: adaptedProducts.length,
        source: 'web',
      },
      userId,
    );
  });

  return adaptedProducts;
};

export const getCategories = async (): Promise<string[]> => {
  const products = await getProducts();
  const categories = new Set(products.map((p) => p.category));
  return Array.from(categories).filter(Boolean);
};

export const getProductVariantId = async ({
  productId,
  selectedOptions,
}: {
  productId: string;
  selectedOptions?: Record<string, string>;
}): Promise<string | null> => {
  const data = await storefrontFetch<{
    product: {
      variants?: {
        edges?: Array<{
          node: {
            id: string;
            selectedOptions?: Array<{ name: string; value: string }>;
          };
        }>;
      } | null;
    } | null;
  }>(print(GET_PRODUCT_QUERY), { id: productId });

  const product = data.product;
  const edges = product?.variants?.edges ?? [];

  if (!product || edges.length === 0) {
    return null;
  }

  // If no options provided, return first variant
  if (!selectedOptions) {
    return edges[0].node.id;
  }

  // Find variant matching selected options
  const variant = edges.find(({ node }) => {
    if (!node.selectedOptions) return false;

    return node.selectedOptions.every(
      (option) =>
        selectedOptions[option.name.toLowerCase()] ===
        option.value.toLowerCase(),
    );
  });

  return variant?.node.id || edges[0].node.id;
};
