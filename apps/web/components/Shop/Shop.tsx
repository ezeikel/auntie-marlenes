import { after } from 'next/server';
import CatalogUnavailable from '@/components/CatalogUnavailable';
import DynamicProductListing from '@/components/DynamicProductListing';
import { TRACKING_EVENTS } from '@/constants/events';
import { cachedShopProducts as searchProducts } from '@/lib/cached-products';
import { getServerCountry, getServerUserId } from '@/lib/server-location';
import { track } from '@/utils/analytics-server';

type ShopProps = {
  searchParams: Promise<{
    sort?: string;
    categories?: string;
    brands?: string;
    minPrice?: string;
    maxPrice?: string;
  }>;
};

// Cached component that fetches products based on sort and country
// Both sort and country become part of the cache key automatically
async function CachedProductList({
  sort,
  country,
  userId,
}: {
  sort?: string;
  country: string;
  userId?: string | null;
}) {
  // Map sort parameter to Shopify sortKey
  let sortKey:
    | 'TITLE'
    | 'PRICE'
    | 'CREATED_AT'
    | 'BEST_SELLING'
    | 'RELEVANCE'
    | undefined;
  let reverse = false;

  switch (sort) {
    case 'price-low':
      sortKey = 'PRICE';
      reverse = false;
      break;
    case 'price-high':
      sortKey = 'PRICE';
      reverse = true;
      break;
    case 'newest':
      sortKey = 'CREATED_AT';
      reverse = true;
      break;
    default:
      sortKey = 'BEST_SELLING';
  }

  // Fetch all products from Shopify with user's country for pricing
  let products: Awaited<ReturnType<typeof searchProducts>> = [];
  try {
    products = await searchProducts({
      sortKey,
      reverse,
      first: 250, // Shopify max per request — no pagination needed at current scale
      countryCode: country,
      userId, // Pass userId for analytics tracking
    });
  } catch (error) {
    console.error('Failed to fetch shop products:', error);
    return (
      <CatalogUnavailable
        title="Shop unavailable"
        message="We could not load products from the store just now. Please try again shortly."
      />
    );
  }

  return (
    <DynamicProductListing
      initialProducts={products}
      title="Shop All Products"
      breadcrumb={[
        { label: 'Home', href: '/' },
        { label: 'Shop', href: '/shop' },
      ]}
      staticCountry={country}
      sortKey={sortKey}
      reverse={reverse}
    />
  );
}

// Main component that extracts searchParams and gets user country
const Shop = async ({ searchParams }: ShopProps) => {
  // Extract searchParams, country, and userId outside the cached scope
  const params = await searchParams;
  const country = await getServerCountry();
  const userId = await getServerUserId();

  // Track collection view (non-blocking, outside cache scope)
  after(async () => {
    await track(
      TRACKING_EVENTS.COLLECTION_VIEWED,
      {
        collection_handle: 'shop',
        collection_title: 'Shop All Products',
        source: 'shop',
      },
      userId,
    );
  });

  return (
    <div className="bg-white min-h-screen">
      <CachedProductList sort={params.sort} country={country} userId={userId} />
    </div>
  );
};

export default Shop;
