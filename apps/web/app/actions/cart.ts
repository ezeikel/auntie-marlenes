'use server';

import { print } from 'graphql';
import { revalidateTag } from 'next/cache';
import { cookies } from 'next/headers';
import { after } from 'next/server';
import { auth } from '@/auth';
import { TRACKING_EVENTS } from '@/constants/events';
import {
  ADD_PRODUCTS_TO_CART_MUTATION,
  CART_BUYER_IDENTITY_UPDATE_MUTATION,
  CART_LINE_REMOVE_MUTATION,
  CART_LINES_UPDATE_MUTATION,
  CREATE_CART_MUTATION,
  GET_CART_QUERY,
} from '@/lib/graphql/queries';
import {
  requireStorefrontField,
  storefrontFetch,
} from '@/lib/shopify-storefront';
import { track } from '@/utils/analytics-server';

type CartUserError = {
  field?: string[] | null;
  message?: string;
};

type CartPayload = {
  id: string;
  checkoutUrl?: string;
  buyerIdentity?: {
    email?: string | null;
    countryCode?: string | null;
  } | null;
  lines?: {
    edges?: Array<{
      node: {
        id?: string;
        quantity?: number;
        merchandise?: {
          id?: string;
          product?: { title?: string; id?: string };
          price?: { amount?: string; currencyCode?: string };
        };
      };
    }>;
  };
  cost?: {
    subtotalAmount?: { amount?: string; currencyCode?: string };
    totalAmount?: { amount?: string; currencyCode?: string };
  };
};

export const getCartId = async () => {
  const cookieStore = await cookies();
  return cookieStore.get('cartId')?.value;
};

export const getCart = async ({
  cartId: providedCartId,
}: {
  cartId?: string;
} = {}) => {
  // Use provided cartId (from API call) or fall back to cookie (web app)
  const cartId = providedCartId || (await getCartId());

  if (!cartId) {
    return null;
  }

  const data = await storefrontFetch<{ cart: CartPayload | null }>(
    print(GET_CART_QUERY),
    { id: cartId },
    { next: { tags: ['cart'] } },
  );

  return data.cart ?? null;
};

export const createCart = async ({
  productVariantId,
  countryCode = 'GB',
}: {
  productVariantId: string;
  countryCode?: string;
}) => {
  // Get user session to pre-fill buyer identity
  const session = await auth();

  // Build cart input with buyer identity if user is logged in
  const cartInput: {
    lines: Array<{ merchandiseId: string; quantity: number }>;
    buyerIdentity?: { email: string; countryCode: string };
  } = {
    lines: [{ merchandiseId: productVariantId, quantity: 1 }],
  };

  if (session?.user?.email) {
    cartInput.buyerIdentity = {
      email: session.user.email,
      countryCode: countryCode,
    };
  }

  const data = await storefrontFetch<{
    cartCreate: { cart: CartPayload | null } | null;
  }>(print(CREATE_CART_MUTATION), { input: cartInput });

  const cart = requireStorefrontField(
    requireStorefrontField(data.cartCreate, 'cartCreate').cart,
    'cart',
  );

  // TODO: only set for session
  // set cart id in cookie
  const cookieStore = await cookies();
  cookieStore.set('cartId', cart.id, {
    maxAge: 60 * 60 * 24 * 14, // 14 days (matches Shopify cart lifetime)
    path: '/',
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
  });

  // update cache - immediate invalidation (no profile for instant expiration)
  revalidateTag('cart', 'max');

  // Track cart creation event (non-blocking)
  after(async () => {
    await track(TRACKING_EVENTS.CART_CREATED, {
      cart_id: cart.id,
      product_variant_id: productVariantId,
      country_code: countryCode,
      source: 'web',
    });

    // Also track the product add with revenue data
    const firstLine = cart.lines?.edges?.[0]?.node;
    const merchandise = firstLine?.merchandise;
    if (merchandise) {
      await track(TRACKING_EVENTS.PRODUCT_ADDED_TO_CART, {
        cart_id: cart.id,
        product_variant_id: productVariantId,
        source: 'web',
        product_name: merchandise.product?.title,
        product_price: parseFloat(merchandise.price?.amount || '') || undefined,
        currency: merchandise.price?.currencyCode,
      });
    }
  });

  return cart;
};

export const updateCartBuyerIdentity = async ({
  cartId,
  email,
  countryCode = 'GB',
}: {
  cartId: string;
  email: string;
  countryCode?: string;
}) => {
  const data = await storefrontFetch<{
    cartBuyerIdentityUpdate: {
      cart: CartPayload | null;
      userErrors?: CartUserError[];
    } | null;
  }>(print(CART_BUYER_IDENTITY_UPDATE_MUTATION), {
    cartId,
    buyerIdentity: {
      email,
      countryCode,
    },
  });

  const payload = requireStorefrontField(
    data.cartBuyerIdentityUpdate,
    'cartBuyerIdentityUpdate',
  );

  if (payload.userErrors && payload.userErrors.length > 0) {
    console.error('Failed to update buyer identity:', payload.userErrors);
    throw new Error('Failed to update buyer identity');
  }

  revalidateTag('cart', 'max');

  return payload.cart;
};

/**
 * Update cart buyer country code from client-side (used by LocationContext)
 * Automatically uses the current cart from cookies
 */
export const updateCartCountryCode = async (countryCode: string) => {
  const cartId = await getCartId();

  if (!cartId) {
    // No cart exists yet, nothing to update
    return null;
  }

  const session = await auth();
  const email = session?.user?.email;

  const data = await storefrontFetch<{
    cartBuyerIdentityUpdate: {
      cart: CartPayload | null;
      userErrors?: CartUserError[];
    } | null;
  }>(print(CART_BUYER_IDENTITY_UPDATE_MUTATION), {
    cartId,
    buyerIdentity: {
      email: email || undefined,
      countryCode,
    },
  });

  const payload = requireStorefrontField(
    data.cartBuyerIdentityUpdate,
    'cartBuyerIdentityUpdate',
  );

  if (payload.userErrors && payload.userErrors.length > 0) {
    console.error('Failed to update cart country code:', payload.userErrors);
    throw new Error('Failed to update cart country code');
  }

  revalidateTag('cart', 'max');

  return payload.cart;
};

export const addProductsToCart = async ({
  cartId,
  productVariantId,
}: {
  cartId: string;
  productVariantId: string;
}) => {
  const data = await storefrontFetch<{
    cartLinesAdd: {
      cart: CartPayload | null;
      userErrors?: CartUserError[];
    } | null;
  }>(print(ADD_PRODUCTS_TO_CART_MUTATION), {
    cartId,
    lines: [{ merchandiseId: productVariantId, quantity: 1 }],
  });

  const payload = requireStorefrontField(data.cartLinesAdd, 'cartLinesAdd');
  const userErrors = payload.userErrors ?? [];

  if (userErrors.length > 0) {
    // Handle any errors
    console.error(userErrors);
    throw new Error('Failed to add product to cart');
  }

  const updatedCart = requireStorefrontField(payload.cart, 'cart');

  // If user is logged in, ensure buyer identity is set on the cart
  const session = await auth();
  if (session?.user?.email && !updatedCart.buyerIdentity?.email) {
    // Use existing country code from cart if available, otherwise default to GB
    const existingCountry = updatedCart.buyerIdentity?.countryCode || 'GB';
    await updateCartBuyerIdentity({
      cartId,
      email: session.user.email,
      countryCode: existingCountry,
    });
  }

  // update cache - immediate invalidation (no profile for instant expiration)
  revalidateTag('cart', 'max');

  // Track product added to cart event with revenue data (non-blocking)
  after(async () => {
    // Find the line item that was just added
    const addedLine = updatedCart.lines?.edges?.find(
      (edge) => edge.node.merchandise?.id === productVariantId,
    )?.node;
    const merchandise = addedLine?.merchandise;

    await track(TRACKING_EVENTS.PRODUCT_ADDED_TO_CART, {
      cart_id: cartId,
      product_variant_id: productVariantId,
      source: 'web',
      product_name: merchandise?.product?.title,
      product_price: merchandise
        ? parseFloat(merchandise.price?.amount || '') || undefined
        : undefined,
      currency: merchandise?.price?.currencyCode,
    });
  });

  return updatedCart;
};

export const removeProductFromCart = async ({
  cartId,
  lineIds,
}: {
  cartId: string;
  lineIds: string[];
}) => {
  const data = await storefrontFetch<{
    cartLinesRemove: {
      cart: CartPayload | null;
      userErrors?: CartUserError[];
    } | null;
  }>(print(CART_LINE_REMOVE_MUTATION), { cartId, lineIds });

  if (!data.cartLinesRemove) {
    console.error('[removeProductFromCart] Invalid response structure:', data);
    throw new Error('Invalid response from Shopify API');
  }

  const { cart: updatedCart, userErrors } = data.cartLinesRemove;

  if (userErrors && userErrors.length > 0) {
    // handle any errors
    console.error('[removeProductFromCart] User errors:', userErrors);
    throw new Error(
      userErrors[0]?.message || 'Failed to remove product from cart',
    );
  }

  // update cache - immediate invalidation (no profile for instant expiration)
  revalidateTag('cart', 'max');

  // Track product removed from cart event (non-blocking)
  after(async () => {
    await track(TRACKING_EVENTS.PRODUCT_REMOVED_FROM_CART, {
      cart_id: cartId,
      line_ids: lineIds,
      source: 'web',
    });
  });

  return updatedCart;
};

export const updateCartLineQuantity = async ({
  cartId,
  lineId,
  quantity,
}: {
  cartId: string;
  lineId: string;
  quantity: number;
}) => {
  const data = await storefrontFetch<{
    cartLinesUpdate: {
      cart: CartPayload | null;
      userErrors?: CartUserError[];
    } | null;
  }>(print(CART_LINES_UPDATE_MUTATION), {
    cartId,
    lines: [{ id: lineId, quantity }],
  });

  const payload = requireStorefrontField(
    data.cartLinesUpdate,
    'cartLinesUpdate',
  );

  if (payload.userErrors && payload.userErrors.length > 0) {
    console.error('Failed to update quantity:', payload.userErrors);
    throw new Error('Failed to update cart line quantity');
  }

  revalidateTag('cart', 'max');

  // Track cart quantity updated event (non-blocking)
  after(async () => {
    await track(TRACKING_EVENTS.CART_QUANTITY_UPDATED, {
      cart_id: cartId,
      line_id: lineId,
      quantity,
      source: 'web',
    });
  });

  return payload.cart;
};
