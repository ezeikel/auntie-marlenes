import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  email: vi.fn(),
  slack: vi.fn(),
  work: [] as (() => unknown)[],
}));
vi.mock('@/lib/cloudflare-email', () => ({ sendEmail: mocks.email }));
vi.mock('@/lib/slack-alert', () => ({ postToSlack: mocks.slack }));
vi.mock('@/lib/email-config', () => ({ REPLY_TO: 'owner@example.test' }));
vi.mock('@/lib/after-response', () => ({
  runAfterResponse: (work: () => unknown) => mocks.work.push(work),
}));

import { sendOperationalEmail } from '../operational-email';

beforeEach(() => {
  mocks.email.mockReset();
  mocks.slack.mockReset();
  mocks.work = [];
});
it('routine failures and suppressions reach alerts, while successful routine sends stay quiet', async () => {
  const input = {
    from: 'no-reply@example.test',
    to: 'shopper@example.test',
    subject: 'Synthetic',
    html: 'Synthetic',
    headers: { 'X-Email-Kind': 'welcome' },
  };
  for (const result of [
    { ok: false, suppressed: [] },
    { ok: true, suppressed: ['shopper@example.test'] },
  ]) {
    mocks.email.mockResolvedValueOnce(result);
    await sendOperationalEmail(input);
  }
  for (const work of mocks.work.splice(0)) await work();
  expect(mocks.slack).toHaveBeenCalledTimes(2);
  expect(mocks.slack).toHaveBeenCalledWith(
    'alerts',
    'Email not delivered · welcome',
  );
  mocks.email.mockResolvedValueOnce({ ok: true, suppressed: [] });
  await sendOperationalEmail(input);
  expect(mocks.work).toHaveLength(0);
});
