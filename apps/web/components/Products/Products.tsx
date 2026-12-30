import CatalogUnavailable from '@/components/CatalogUnavailable';
import DynamicProductListing from '@/components/DynamicProductListing';
import EmptyCategory from '@/components/EmptyCategory';
import { cachedCategoryProducts as searchProducts } from '@/lib/cached-products';
import { getServerCountry, getServerUserId } from '@/lib/server-location';
import { deslugify } from '@/lib/utils/slugify';

type ProductsProps = {
  params: Promise<{ locale?: string; category: string }>;
  searchParams: Promise<{
    sort?: string;
    categories?: string;
    brands?: string;
    minPrice?: string;
    maxPrice?: string;
    inStockOnly?: string;
  }>;
};

// Cached component that fetches category products based on category, sort, and country
// All three become part of the cache key automatically
async function CachedCategoryProducts({
  categorySlug,
  sort,
  country,
  userId,
}: {
  categorySlug: string;
  sort?: string;
  country: string;
  userId?: string | null;
}) {
  // Get the category name from slug
  const categoryName = deslugify(categorySlug);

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

  // Fetch products filtered by category with user's country for pricing
  let products: Awaited<ReturnType<typeof searchProducts>> = [];
  try {
    products = await searchProducts({
      productType: categoryName,
      sortKey,
      reverse,
      first: 250,
      countryCode: country,
      userId, // Pass userId for analytics tracking
    });
  } catch (error) {
    console.error(`Failed to fetch ${categoryName} products:`, error);
    return (
      <CatalogUnavailable
        title={`${categoryName} is unavailable`}
        message="We could not load this collection from the store just now. Please try again shortly."
      />
    );
  }

  return (
    <div className="bg-white min-h-screen">
      {products.length === 0 ? (
        <EmptyCategory categoryName={categoryName} />
      ) : (
        <DynamicProductListing
          initialProducts={products}
          title={categoryName}
          breadcrumb={[
            { label: 'Home', href: '/' },
            { label: categoryName, href: `/${categorySlug}` },
          ]}
          staticCountry={country}
          category={categoryName}
          sortKey={sortKey}
          reverse={reverse}
        />
      )}
    </div>
  );
}

// Main component that extracts params and gets user country
const Products = async ({ params, searchParams }: ProductsProps) => {
  const { category: categorySlug } = await params;
  const searchParamsResolved = await searchParams;
  const country = await getServerCountry();
  const userId = await getServerUserId();

  return (
    <CachedCategoryProducts
      categorySlug={categorySlug}
      sort={searchParamsResolved.sort}
      country={country}
      userId={userId}
    />
  );
};

export default Products;
