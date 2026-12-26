import { MetadataRoute } from 'next';
import { getCategories, getProducts } from '@/app/actions/products';
import { getAllPosts } from '@/lib/sanity-blog';
import { asArray } from '@/lib/shopify-products-payload';
import { SITE_URL } from '@/lib/site';

/**
 * Regenerate hourly instead of on every request.
 *
 * This route queries every page of content it lists, and crawlers poll it around the
 * clock, so rendering per request meant one full query per hit - a serverless
 * invocation and a database wake each time, with no human involved. Hourly is far
 * fresher than any search engine will recrawl.
 */
export const revalidate = 3600;

const settledValue = <T>(result: PromiseSettledResult<T>, fallback: T): T =>
  result.status === 'fulfilled' ? result.value : fallback;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_URL;

  // Get all products and categories in parallel. HEAD /sitemap.xml runs this
  // same generator, so a missing Storefront payload must not throw.
  const [productsResult, categoriesResult, blogPostsResult] =
    await Promise.allSettled([getProducts(), getCategories(), getAllPosts()]);

  const products = asArray(settledValue(productsResult, []));
  const categories = asArray(settledValue(categoriesResult, []));
  const blogPosts = asArray(settledValue(blogPostsResult, []));

  // Static pages
  const staticPages: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/shop`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/sale`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: new Date(),
      changeFrequency: 'weekly',
      priority: 0.7,
    },
  ];

  // Product pages
  const productPages: MetadataRoute.Sitemap = products.flatMap((product) => {
    if (!product?.handle) return [];
    return [
      {
        url: `${baseUrl}/product/${product.handle}`,
        lastModified: new Date(), // Use current date since products don't have timestamps
        changeFrequency: 'weekly' as const,
        priority: 0.9,
      },
    ];
  });

  // Category pages
  const categoryPages: MetadataRoute.Sitemap = categories.flatMap(
    (category) => {
      if (!category) return [];
      return [
        {
          url: `${baseUrl}/${category.toLowerCase().replace(/\s+/g, '-')}`,
          lastModified: new Date(),
          changeFrequency: 'daily' as const,
          priority: 0.8,
        },
      ];
    },
  );

  // Blog posts
  const blogPages: MetadataRoute.Sitemap = blogPosts.flatMap((post) => {
    const slug = post?.slug?.current;
    if (!slug) return [];
    return [
      {
        url: `${baseUrl}/blog/${slug}`,
        lastModified: post.publishedAt
          ? new Date(post.publishedAt)
          : new Date(),
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      },
    ];
  });

  return [...staticPages, ...productPages, ...categoryPages, ...blogPages];
}
