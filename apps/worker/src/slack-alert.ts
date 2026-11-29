import { type SlackEventGif, slackGifBlocks } from './slack-event-gif.js';

// Chewy Bytes Ops bot. Keep channel IDs aligned with the fleet-slack playbook.
export const SLACK_CHANNELS = {
  alerts: 'C0CGYBJBABC',
  social: 'C0CGTFB4VHT',
} as const;

type SlackChannel = keyof typeof SLACK_CHANNELS;

/** Reports operational events without exposing user data or failing the caller. */
export async function postToSlack(
  channel: SlackChannel,
  title: string,
  lines: readonly string[] = [],
  content?: {
    image?: { url: string; alt: string };
    caption?: string;
    gif?: SlackEventGif;
    links: readonly { url: string; label: string }[];
  },
): Promise<{
  posted: boolean;
  ts?: string;
  gifIncluded?: boolean;
  reason?: string;
}> {
  const token = process.env.SLACK_BOT_TOKEN;
  if (!token) return { posted: false, reason: 'not_configured' };
  try {
    const text = [`Auntie Marlene's: ${title}`, ...lines].join('\n');
    const payload = {
      channel: SLACK_CHANNELS[channel],
      text: [text, ...(content?.links.map(({ url }) => url) ?? [])].join('\n'),
      mrkdwn: false,
      unfurl_links: false,
      unfurl_media: false,
    };
    const blocks = content
      ? [
          ...Array.from(text.matchAll(/[\s\S]{1,2800}/gu), ([part]) => ({
            type: 'section',
            text: { type: 'plain_text', text: part, emoji: false },
          })),
          ...Array.from(
            (content.caption ?? '').matchAll(/[\s\S]{1,2800}/gu),
            ([part]) => ({
              type: 'section',
              text: { type: 'plain_text', text: part, emoji: false },
            }),
          ),
          ...(content.gif ? slackGifBlocks(content.gif) : []),
          ...(content.image
            ? [
                {
                  type: 'image',
                  image_url: content.image.url,
                  alt_text: content.image.alt,
                },
              ]
            : []),
          ...content.links
            .filter(({ url }) => !/[<|>\s]/u.test(url))
            .map(({ url, label }) => ({
              type: 'context',
              elements: [
                {
                  type: 'mrkdwn',
                  text: `<${url.replaceAll('&', '&amp;')}|${label}>`,
                },
              ],
            })),
        ]
      : undefined;
    const post = (withPreview: boolean) =>
      fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...payload,
          blocks: withPreview
            ? blocks
            : blocks?.filter((block) => block.type !== 'image'),
        }),
        signal: AbortSignal.timeout(10_000),
      });
    let gifIncluded = Boolean(content?.gif);
    let response = await post(Boolean(blocks));
    let result = (await response.json()) as {
      ok?: boolean;
      error?: string;
      ts?: string;
    };
    if (
      blocks &&
      response.ok &&
      !result.ok &&
      result.error === 'invalid_blocks'
    ) {
      gifIncluded = false;
      console.warn('[slack] Image rejected; retaining literal caption');
      response = await post(false);
      result = (await response.json()) as typeof result;
    }
    if (!response.ok || !result.ok) {
      console.warn('[slack] Post rejected', {
        channel,
        code: result.error ?? response.status,
      });
      return { posted: false, reason: result.error ?? 'rejected' };
    }
    console.info('[slack] Posted', { channel });
    return { posted: true, ts: result.ts, gifIncluded };
  } catch {
    console.warn('[slack] Post failed', { channel });
    return { posted: false, reason: 'network_error' };
  }
}
