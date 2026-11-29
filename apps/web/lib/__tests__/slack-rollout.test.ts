import { createHmac } from 'node:crypto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/ops/slack/verify/route';
import { buildSlackMessage, postToSlack } from '../slack-alert';

beforeEach(() => {
  vi.stubEnv('SLACK_BOT_TOKEN', 'synthetic');
  vi.stubEnv('CRON_SECRET', 'operator');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it('keeps captions literal, GIF credited and unfurls disabled', () => {
  const p = buildSlackMessage('New account', [], {
    gif: 'install',
    caption: '<!channel> & caption',
  });
  expect(p).toMatchObject({
    mrkdwn: false,
    unfurl_links: false,
    unfurl_media: false,
  });
  expect(p.blocks).toContainEqual({
    type: 'section',
    text: { type: 'plain_text', text: '<!channel> & caption', emoji: false },
  });
  expect(JSON.stringify(p.blocks)).toContain('Jt5kX3vh7JKeVGpidQ/200w.gif');
});
it('makes explicit GIF fallback observable and retains headline', async () => {
  const fetcher = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ ok: false, error: 'invalid_blocks' }),
    )
    .mockResolvedValueOnce(Response.json({ ok: true, ts: '1.2' }));
  vi.stubGlobal('fetch', fetcher);
  expect(
    await postToSlack('wins', 'New account', [], undefined, { gif: 'install' }),
  ).toMatchObject({ posted: true, gifIncluded: false });
  const fallback = JSON.parse(fetcher.mock.calls[1][1].body);
  expect(
    fallback.blocks.some((b: { type: string }) => b.type === 'image'),
  ).toBe(false);
  expect(fallback.text).toContain('New account');
});
it('rejects unauthenticated and arbitrary/billing templates without Slack calls', async () => {
  const fetcher = vi.fn();
  vi.stubGlobal('fetch', fetcher);
  expect(
    (
      await POST(
        new Request('https://example.test', { method: 'POST', body: '{}' }),
      )
    ).status,
  ).toBe(401);
  for (const event of ['trial_started', 'cancelled', 'arbitrary'])
    expect(
      (
        await POST(
          new Request('https://example.test', {
            method: 'POST',
            headers: { authorization: 'Bearer operator' },
            body: JSON.stringify({
              event,
              verificationId: 'slack-rollout-test',
            }),
          }),
        )
      ).status,
    ).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});
it('signs exact fixed worker bytes without transmitting its secret or bearer', async () => {
  vi.stubEnv('CONTENT_WORKER_SECRET', 'worker-secret');
  vi.stubEnv('CONTENT_WORKER_URL', 'http://worker.example.test:3020');
  const fetcher = vi
    .fn()
    .mockResolvedValue(
      Response.json({ posted: true, channel: 'C0CGTFB4VHT', ts: '1.2' }),
    );
  vi.stubGlobal('fetch', fetcher);
  const response = await POST(
    new Request('https://example.test', {
      method: 'POST',
      headers: { authorization: 'Bearer operator' },
      body: JSON.stringify({
        event: 'social_receipt',
        verificationId: 'slack-rollout-test',
        caption: 'ignored',
      }),
    }),
  );
  expect(response.status).toBe(200);
  const [url, options] = fetcher.mock.calls[0];
  expect(String(url)).toBe('http://worker.example.test:3020/ops/slack/verify');
  expect(options.body).toBe(
    JSON.stringify({
      event: 'social_receipt',
      verificationId: 'slack-rollout-test',
    }),
  );
  expect(options.headers['x-slack-verification-signature']).toBe(
    createHmac('sha256', 'worker-secret')
      .update(
        `${options.headers['x-slack-verification-timestamp']}\nPOST\n/ops/slack/verify\n${options.body}`,
      )
      .digest('hex'),
  );
  expect(options.redirect).toBe('manual');
  expect(JSON.stringify(options)).not.toContain('worker-secret');
  expect(options.headers.Authorization).toBeUndefined();
});
