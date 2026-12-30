import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from '@/components/ui/carousel';
import { cachedFeaturedProducts as getProducts } from '@/lib/cached-products';
import { getServerCountry } from '@/lib/server-location';
import ProductCard from './ProductCard';

// Cached component that fetches featured products
// Country becomes part of the cache key automatically
async function CachedProductCarousel({ country }: { country: string }) {
  let products: Awaited<ReturnType<typeof getProducts>> = [];
  try {
    products = await getProducts(country);
  } catch (error) {
    console.error('Failed to fetch featured products:', error);
    return null;
  }

  if (products.length === 0) return null;

  return (
    <section className="py-16 sm:py-24 bg-white">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8">
        <h2 className="text-3xl md:text-4xl font-playfair font-bold text-center text-cocoa">
          Featured Products
        </h2>
        <div className="mt-12">
          <Carousel
            opts={{
              align: 'start',
              loop: true,
            }}
            className="w-full"
          >
            <CarouselContent className="-ml-6">
              {products.map((product, index) => (
                <CarouselItem
                  key={index}
                  className="pl-6 basis-4/5 sm:basis-1/2 md:basis-1/3 lg:basis-1/4 xl:basis-1/5"
                >
                  <div className="h-full">
                    <ProductCard product={product} />
                  </div>
                </CarouselItem>
              ))}
            </CarouselContent>
            <CarouselPrevious className="hidden sm:flex left-4" />
            <CarouselNext className="hidden sm:flex right-4" />
          </Carousel>
        </div>
      </div>
    </section>
  );
}

// Main component that extracts country and passes to cached component
const ProductCarousel = async () => {
  const country = await getServerCountry();

  return <CachedProductCarousel country={country} />;
};

export default ProductCarousel;
