import Link from 'next/link';

type CatalogUnavailableProps = {
  title?: string;
  message?: string;
};

const CatalogUnavailable = ({
  title = 'Products are unavailable',
  message = 'We could not load products from the store just now. Please try again shortly.',
}: CatalogUnavailableProps) => {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <h1 className="text-3xl md:text-4xl font-playfair font-bold text-cocoa mb-4">
        {title}
      </h1>
      <p className="text-gray-600 max-w-md mb-8 leading-relaxed">{message}</p>
      <div className="flex flex-col sm:flex-row gap-3">
        <Link
          href="/shop"
          className="inline-flex items-center justify-center rounded-md bg-sage-green px-6 py-3 text-sm font-bold text-white hover:bg-sage-green/90 transition-colors"
        >
          Shop All Products
        </Link>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-md border-2 border-cocoa px-6 py-3 text-sm font-bold text-cocoa hover:bg-cocoa hover:text-white transition-colors"
        >
          Back to Homepage
        </Link>
      </div>
    </div>
  );
};

export default CatalogUnavailable;
