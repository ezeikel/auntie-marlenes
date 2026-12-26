import { describe, expect, it } from 'vitest';
import {
  asArray,
  shopifyProductNodesFromPayload,
} from '../shopify-products-payload';

describe('shopifyProductNodesFromPayload', () => {
  it('returns nodes from a well-formed Storefront payload', () => {
    const node = {
      id: '1',
      images: { edges: [] },
      variants: { edges: [] },
    };
    expect(
      shopifyProductNodesFromPayload({
        data: { products: { edges: [{ node }] } },
      }),
    ).toEqual([node]);
  });

  it('returns an empty list for empty, undefined, or malformed payloads', () => {
    expect(shopifyProductNodesFromPayload(undefined)).toEqual([]);
    expect(shopifyProductNodesFromPayload(null)).toEqual([]);
    expect(shopifyProductNodesFromPayload({})).toEqual([]);
    expect(shopifyProductNodesFromPayload({ data: null })).toEqual([]);
    expect(shopifyProductNodesFromPayload({ data: {} })).toEqual([]);
    expect(
      shopifyProductNodesFromPayload({ data: { products: null } }),
    ).toEqual([]);
    expect(
      shopifyProductNodesFromPayload({ data: { products: { edges: [] } } }),
    ).toEqual([]);
    expect(
      shopifyProductNodesFromPayload({
        data: { products: { edges: [{ node: { id: 'missing-fields' } }] } },
      }),
    ).toEqual([]);
  });
});

describe('asArray', () => {
  it('returns the original array or an empty fallback', () => {
    expect(asArray(['a'])).toEqual(['a']);
    expect(asArray(undefined)).toEqual([]);
    expect(asArray(null)).toEqual([]);
  });
});
