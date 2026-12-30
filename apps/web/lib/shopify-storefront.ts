import { logger } from '@/lib/logger';

type StorefrontGraphQLError = {
  message?: string;
};

type StorefrontPayload<T> = {
  data?: T | null;
  errors?: StorefrontGraphQLError[];
};

export class StorefrontRequestError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = 'StorefrontRequestError';
    this.status = status;
  }
}

export class ProductNotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ProductNotFoundError';
  }
}

export const isProductNotFoundError = (error: unknown): boolean =>
  error instanceof ProductNotFoundError ||
  (error instanceof Error && error.name === 'ProductNotFoundError');

type StorefrontFetchOptions = {
  cache?: RequestCache;
  next?: {
    revalidate?: number | false;
    tags?: string[];
  };
};

const reportStorefrontFailure = (error: StorefrontRequestError): never => {
  logger.error(error.message, error);
  throw error;
};

const readErrorMessage = (payload: unknown): string | undefined => {
  if (!payload || typeof payload !== 'object' || !('errors' in payload)) {
    return undefined;
  }

  const errors = (payload as StorefrontPayload<unknown>).errors;
  if (!Array.isArray(errors) || errors.length === 0) {
    return undefined;
  }

  return errors
    .map((error) => error?.message)
    .filter((message): message is string => Boolean(message))
    .join('; ');
};

export const requireStorefrontField = <T>(
  value: T | null | undefined,
  field: string,
): T => {
  if (value == null) {
    return reportStorefrontFailure(
      new StorefrontRequestError(`Shopify Storefront API returned no ${field}`),
    );
  }

  return value;
};

export const storefrontFetch = async <T>(
  query: string,
  variables?: Record<string, unknown>,
  options?: StorefrontFetchOptions,
): Promise<T> => {
  const endpoint = process.env.SHOPIFY_STOREFRONT_API_ENDPOINT;
  const token = process.env.SHOPIFY_STOREFRONT_ACCESS_TOKEN;

  if (!endpoint || !token) {
    return reportStorefrontFailure(
      new StorefrontRequestError('Shopify Storefront API is not configured'),
    );
  }

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'X-Shopify-Storefront-Access-Token': token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query, variables }),
    ...options,
  });

  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return reportStorefrontFailure(
      new StorefrontRequestError(
        `Shopify Storefront API returned a non-JSON response (${response.status})`,
        response.status,
      ),
    );
  }

  if (!response.ok) {
    const detail = readErrorMessage(payload);
    return reportStorefrontFailure(
      new StorefrontRequestError(
        detail
          ? `Shopify Storefront API request failed (${response.status}): ${detail}`
          : `Shopify Storefront API request failed (${response.status})`,
        response.status,
      ),
    );
  }

  if (!payload || typeof payload !== 'object' || !('data' in payload)) {
    return reportStorefrontFailure(
      new StorefrontRequestError(
        'Shopify Storefront API returned no data',
        response.status,
      ),
    );
  }

  const data = (payload as StorefrontPayload<T>).data;
  if (data == null) {
    const detail = readErrorMessage(payload);
    return reportStorefrontFailure(
      new StorefrontRequestError(
        detail
          ? `Shopify Storefront API returned no data: ${detail}`
          : 'Shopify Storefront API returned no data',
        response.status,
      ),
    );
  }

  return data;
};
