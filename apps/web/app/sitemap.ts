import { MetadataRoute } from 'next';
import { getCategories, getProducts } from '@/app/actions';
import { getAllPosts } from '@/lib/sanity-blog';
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

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = SITE_URL;

  // Get all products and categories in parallel. A Storefront failure should
  // still return the static sitemap entries instead of throwing.
  const [products, categories, blogPosts] = await Promise.all([
    getProducts().catch((error) => {
      console.error('Failed to fetch products for sitemap:', error);
      return [];
    }),
    getCategories().catch((error) => {
      console.error('Failed to fetch categories for sitemap:', error);
      return [];
    }),
    getAllPosts(),
  ]);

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
  const productPages: MetadataRoute.Sitemap = products.map((product) => ({
    url: `${baseUrl}/product/${product.handle}`,
    lastModified: new Date(), // Use current date since products don't have timestamps
    changeFrequency: 'weekly' as const,
    priority: 0.9,
  }));

  // Category pages
  const categoryPages: MetadataRoute.Sitemap = categories.map((category) => ({
    url: `${baseUrl}/${category.toLowerCase().replace(/\s+/g, '-')}`,
    lastModified: new Date(),
    changeFrequency: 'daily' as const,
    priority: 0.8,
  }));

  // Blog posts
  const blogPages: MetadataRoute.Sitemap = blogPosts.map((post) => ({
    url: `${baseUrl}/blog/${post.slug.current}`,
    lastModified: new Date(post.publishedAt),
    changeFrequency: 'monthly' as const,
    priority: 0.6,
  }));

  return [...staticPages, ...productPages, ...categoryPages, ...blogPages];
}
