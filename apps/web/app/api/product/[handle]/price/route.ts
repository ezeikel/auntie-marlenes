import { NextRequest, NextResponse } from 'next/server';
import { getProductByHandle } from '@/app/actions';
import { rateLimit } from '@/lib/rate-limit';
import {
  isProductNotFoundError,
  StorefrontRequestError,
} from '@/lib/shopify-storefront';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> },
) {
  const limited = await rateLimit(request, { limit: 60, windowMs: 60_000 });
  if (limited) return limited;

  const { handle } = await params;
  const { searchParams } = new URL(request.url);
  const countryCode = searchParams.get('country') || 'GB';

  try {
    const product = await getProductByHandle({
      handle,
      countryCode,
    });

    return NextResponse.json({
      price: product.price,
      currencyCode: product.currencyCode,
      compareAtPrice: product.compareAtPrice,
    });
  } catch (error) {
    if (isProductNotFoundError(error)) {
      return NextResponse.json({ error: 'Product not found' }, { status: 404 });
    }

    console.error('Failed to fetch product price:', error);
    return NextResponse.json(
      { error: 'Failed to fetch product price' },
      { status: error instanceof StorefrontRequestError ? 502 : 500 },
    );
  }
}
