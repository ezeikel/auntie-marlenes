import Link from 'next/link';
import { connection } from 'next/server';
import { getTranslations } from 'next-intl/server';
import CatalogUnavailableRetry from '@/components/catalog-unavailable-retry';

type CatalogUnavailableVariant =
  | 'catalog'
  | 'product'
  | 'bag'
  | 'search'
  | 'shop'
  | 'sale'
  | 'category';

type CatalogUnavailableProps = {
  variant?: CatalogUnavailableVariant;
  categoryName?: string;
};

const CatalogUnavailable = async ({
  variant = 'catalog',
  categoryName,
}: CatalogUnavailableProps) => {
  // Keep a degraded catalogue response from being stored as a successful ISR page.
  await connection();
  const t = await getTranslations('catalogUnavailable');

  const title =
    variant === 'product'
      ? t('productTitle')
      : variant === 'bag'
        ? t('bagTitle')
        : variant === 'search'
          ? t('searchTitle')
          : variant === 'shop'
            ? t('shopTitle')
            : variant === 'sale'
              ? t('saleTitle')
              : variant === 'category'
                ? t('categoryTitle', { category: categoryName ?? '' })
                : t('title');

  const message =
    variant === 'product'
      ? t('productMessage')
      : variant === 'bag'
        ? t('bagMessage')
        : variant === 'search'
          ? t('searchMessage')
          : variant === 'sale'
            ? t('saleMessage')
            : variant === 'category'
              ? t('categoryMessage')
              : t('message');

  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] px-4 text-center">
      <h1 className="text-3xl md:text-4xl font-playfair font-bold text-cocoa mb-4">
        {title}
      </h1>
      <p className="text-gray-600 max-w-md mb-8 leading-relaxed">{message}</p>
      <div className="flex flex-col sm:flex-row gap-3">
        <CatalogUnavailableRetry label={t('retry')} />
        <Link
          href="/shop"
          className="inline-flex items-center justify-center rounded-md border-2 border-cocoa px-6 py-3 text-sm font-bold text-cocoa hover:bg-cocoa hover:text-white transition-colors"
        >
          {t('shop')}
        </Link>
        <Link
          href="/"
          className="inline-flex items-center justify-center rounded-md border-2 border-cocoa px-6 py-3 text-sm font-bold text-cocoa hover:bg-cocoa hover:text-white transition-colors"
        >
          {t('home')}
        </Link>
      </div>
    </div>
  );
};

export default CatalogUnavailable;
