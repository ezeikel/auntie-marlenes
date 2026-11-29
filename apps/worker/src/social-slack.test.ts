import { afterEach, expect, it, vi } from 'vitest';
import { publishToFacebook } from './social';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it('reports the exact confirmed Facebook caption and only a public marketing asset', async () => {
  vi.stubEnv('FACEBOOK_PAGE_ID', 'synthetic-page');
  vi.stubEnv('FACEBOOK_PAGE_ACCESS_TOKEN', 'synthetic-token');
  vi.stubEnv('SLACK_BOT_TOKEN', 'synthetic-slack');
  vi.stubEnv('R2_PUBLIC_URL', 'https://assets.example.test');
  const slack: Record<string, any>[] = [];
  const published: Record<string, any>[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, options?: RequestInit) => {
      if (String(url).includes('slack.com/api/')) {
        slack.push(JSON.parse(String(options?.body)));
        return Response.json({ ok: true, ts: '1.2' });
      }
      if (String(url).endsWith('/photos')) {
        published.push(JSON.parse(String(options?.body)));
        return Response.json({ id: 'synthetic-post' });
      }
      return Response.json({
        permalink_url: 'https://www.facebook.com/synthetic-post',
      });
    }),
  );
  const caption = 'Public product caption <!channel> & exact';
  for (const imageUrl of [
    'https://assets.example.test/content/products/public-product/post-1.jpg',
    'https://assets.example.test/private/image.jpg',
    'https://assets.example.test/content/products/public-product/post-1.jpg?signature=private',
  ]) {
    const previous = slack.length;
    const result = await publishToFacebook({
      imageUrl,
      postCaption: caption,
      reelCaption: 'Unused',
      productName: 'Public product',
    });
    expect(result[0].success).toBe(true);
    await vi.waitFor(() => expect(slack.length).toBe(previous + 1));
    const receipt = slack.at(-1)!;
    expect(published.at(-1)?.message).toBe(caption);
    expect(receipt.channel).toBe('C0CGTFB4VHT');
    expect(receipt.blocks).toContainEqual({
      type: 'section',
      text: { type: 'plain_text', text: caption, emoji: false },
    });
    const images = receipt.blocks.filter(
      (b: { type: string }) => b.type === 'image',
    );
    expect(images).toHaveLength(imageUrl.includes('private') ? 0 : 1);
    if (imageUrl.includes('private'))
      expect(JSON.stringify(receipt)).not.toContain(imageUrl);
  }
});
