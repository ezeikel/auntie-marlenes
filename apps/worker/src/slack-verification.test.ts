import { createHmac } from 'node:crypto';
import { Hono } from 'hono';
import { afterEach, expect, it, vi } from 'vitest';
import { postToSlack } from './slack-alert';
import { createSlackVerificationRoutes } from './slack-verification';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
const signed = (body: string, time = Date.now()) => {
  const timestamp = String(time);
  return {
    method: 'POST',
    headers: {
      'x-slack-verification-timestamp': timestamp,
      'x-slack-verification-signature': createHmac('sha256', 'synthetic')
        .update(`${timestamp}\nPOST\n/ops/slack/verify\n${body}`)
        .digest('hex'),
    },
    body,
  };
};
it('requires configured secret, correct signature, fresh timestamp and fixed payload', async () => {
  const send = vi.fn();
  const app = new Hono().route(
    '/ops/slack',
    createSlackVerificationRoutes(send),
  );
  expect((await app.request('/ops/slack/verify', signed('{}'))).status).toBe(
    401,
  );
  vi.stubEnv('WORKER_SECRET', 'synthetic');
  expect(
    (await app.request('/ops/slack/verify', { method: 'POST', body: '{}' }))
      .status,
  ).toBe(401);
  expect(
    (await app.request('/ops/slack/verify', signed('{}', Date.now() - 120000)))
      .status,
  ).toBe(401);
  expect((await app.request('/ops/slack/verify', signed('{}'))).status).toBe(
    400,
  );
  expect(
    (await app.request('/ops/slack/verify', signed('x'.repeat(5000)))).status,
  ).toBe(400);
  expect(send).not.toHaveBeenCalled();
});
it('sends only fixed worker caption, with no generation or public publishing', async () => {
  vi.stubEnv('WORKER_SECRET', 'synthetic');
  const send = vi.fn().mockResolvedValue({ posted: true, ts: '1.2' });
  const app = new Hono().route(
    '/ops/slack',
    createSlackVerificationRoutes(send),
  );
  const response = await app.request(
    '/ops/slack/verify',
    signed(
      JSON.stringify({
        event: 'social_receipt',
        verificationId: 'slack-rollout-test',
        caption: 'ignored',
      }),
    ),
  );
  expect(response.status).toBe(200);
  expect(send).toHaveBeenCalledWith(
    'social',
    'VERIFICATION ONLY: social_receipt',
    [
      'slack-rollout-test',
      'Worker transport check; no public post was created.',
    ],
    {
      links: [],
      caption:
        'VERIFICATION ONLY caption: <!channel> is plain text. No public post was created.',
    },
  );
});
it('retains exact caption and emoji:false when Slack rejects the image preview', async () => {
  vi.stubEnv('SLACK_BOT_TOKEN', 'synthetic');
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ok: false, error: 'invalid_blocks' }),
    )
    .mockResolvedValueOnce(Response.json({ ok: true, ts: '1.2' }));
  vi.stubGlobal('fetch', fetcher);
  expect(
    await postToSlack('social', 'Published instagram post', [], {
      links: [],
      caption: '<!channel> & exact',
      image: {
        url: 'https://assets.example.test/image.jpg',
        alt: 'Published image',
      },
    }),
  ).toMatchObject({ posted: true });
  const body = JSON.parse(fetcher.mock.calls[1][1].body);
  expect(body.blocks).toContainEqual({
    type: 'section',
    text: { type: 'plain_text', text: '<!channel> & exact', emoji: false },
  });
  expect(body.blocks.some((b: { type: string }) => b.type === 'image')).toBe(
    false,
  );
  expect(body.unfurl_media).toBe(false);
});
