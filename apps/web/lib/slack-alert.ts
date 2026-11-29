import { type SlackEventGif, slackGifBlocks } from './slack-event-gif';

// One shared Ops sender for the web and worker. Never includes private owner data.
export const SLACK_CHANNELS = {
  alerts: 'C0CGYBJBABC',
  money: 'C0CH2F1SPAQ',
  emails: 'C0CGYJMV266',
  feedback: 'C0CH0LQ9PS5',
  daily: 'C0CGYJV1TAN',
  social: 'C0CGTFB4VHT',
  users: 'C0CGHCYRA95',
  wins: 'C0CMQMV0R8S',
  review: 'C0CMS856XC1',
  content: 'C0CL2D6041X',
} as const;
export type SlackChannel = keyof typeof SLACK_CHANNELS;
export type SlackOptions = { gif?: SlackEventGif; caption?: string };
export type SlackDelivery = {
  posted: boolean;
  reason?: string;
  ts?: string;
  gifIncluded?: boolean;
};

export function buildSlackMessage(
  title: string,
  lines: readonly string[],
  options: SlackOptions = {},
) {
  const text = [`Auntie Marlene's: ${title}`, ...lines].join('\n');
  const blocks: Record<string, unknown>[] = [];
  for (const part of text.match(/[\s\S]{1,2800}/gu) ?? [])
    blocks.push({
      type: 'section',
      text: { type: 'plain_text', text: part, emoji: false },
    });
  if (options.gif) blocks.push(...slackGifBlocks(options.gif));
  for (const part of options.caption?.match(/[\s\S]{1,2800}/gu) ?? [])
    blocks.push({
      type: 'section',
      text: { type: 'plain_text', text: part, emoji: false },
    });
  return {
    text,
    blocks,
    mrkdwn: false,
    unfurl_links: false,
    unfurl_media: false,
  };
}

/** Never throws and never retries an ambiguous network failure. */
export async function postToSlack(
  channel: SlackChannel,
  title: string,
  lines: readonly string[] = [],
  token = process.env.SLACK_BOT_TOKEN,
  options: SlackOptions = {},
): Promise<SlackDelivery> {
  if (!token?.trim()) return { posted: false, reason: 'not_configured' };
  try {
    const message = buildSlackMessage(title, lines, options);
    const send = async (blocks: typeof message.blocks) => {
      const response = await fetch('https://slack.com/api/chat.postMessage', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          channel: SLACK_CHANNELS[channel],
          ...message,
          blocks,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const data = (await response.json()) as {
        ok?: boolean;
        error?: string;
        ts?: string;
      };
      return { ...data, ok: response.ok && data.ok };
    };
    let gifIncluded = Boolean(options.gif);
    let result = await send(message.blocks);
    if (!result.ok && result.error === 'invalid_blocks' && options.gif) {
      console.warn('[slack] GIF rejected; retaining headline', {
        channel,
        event: options.gif,
      });
      gifIncluded = false;
      result = await send(
        message.blocks.filter((block) => block.type !== 'image'),
      );
    }
    if (!result.ok) {
      console.warn('[slack] Post rejected', {
        channel,
        code: result.error ?? 'http_error',
      });
      return { posted: false, reason: result.error ?? 'rejected' };
    }
    return {
      posted: true,
      ...(result.ts ? { ts: result.ts } : {}),
      ...(options.gif ? { gifIncluded } : {}),
    };
  } catch {
    console.warn('[slack] Post failed', { channel });
    return { posted: false, reason: 'request_failed' };
  }
}
