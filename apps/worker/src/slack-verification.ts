import { createHmac, timingSafeEqual } from 'node:crypto';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { postToSlack, SLACK_CHANNELS } from './slack-alert.js';

export function createSlackVerificationRoutes(send = postToSlack) {
  const routes = new Hono();
  routes.use(
    '*',
    bodyLimit({
      maxSize: 4096,
      onError: (c) => c.json({ error: 'Invalid verification' }, 400),
    }),
  );
  routes.post('/verify', async (c) => {
    const secret = process.env.WORKER_SECRET;
    const timestamp = c.req.header('x-slack-verification-timestamp') ?? '';
    const signature = c.req.header('x-slack-verification-signature') ?? '';
    if (
      !secret ||
      !/^\d{10,13}$/.test(timestamp) ||
      Math.abs(Date.now() - Number(timestamp)) > 60_000 ||
      !/^[a-f0-9]{64}$/.test(signature)
    )
      return c.json({ error: 'Unauthorized' }, 401);
    const raw = await c.req.text();
    const expected = createHmac('sha256', secret)
      .update(`${timestamp}\nPOST\n/ops/slack/verify\n${raw}`)
      .digest();
    if (!timingSafeEqual(expected, Buffer.from(signature, 'hex')))
      return c.json({ error: 'Unauthorized' }, 401);
    let input: { event?: unknown; verificationId?: unknown } | null;
    try {
      input = JSON.parse(raw);
    } catch {
      return c.json({ error: 'Invalid verification' }, 400);
    }
    if (
      input?.event !== 'social_receipt' ||
      typeof input.verificationId !== 'string' ||
      !/^slack-rollout-[a-z0-9-]{1,64}$/.test(input.verificationId)
    )
      return c.json({ error: 'Invalid verification' }, 400);
    const result = await send(
      'social',
      'VERIFICATION ONLY: social_receipt',
      [
        input.verificationId,
        'Worker transport check; no public post was created.',
      ],
      {
        links: [],
        caption:
          'VERIFICATION ONLY caption: <!channel> is plain text. No public post was created.',
      },
    );
    return c.json(
      { ...result, channel: SLACK_CHANNELS.social },
      result.posted ? 200 : 502,
    );
  });
  return routes;
}
