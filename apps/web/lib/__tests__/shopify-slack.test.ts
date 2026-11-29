import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ claim: vi.fn(), send: vi.fn() }));
vi.mock('@/lib/prisma', () => ({
  db: { shopifyPaidSlackReceipt: { create: mocks.claim } },
}));
vi.mock('@/lib/slack-alert', () => ({ postToSlack: mocks.send }));

import { notifyPaidOrder } from '../shopify-slack';

beforeEach(() => {
  vi.stubEnv('SLACK_BOT_TOKEN', 'synthetic');
  mocks.claim.mockReset().mockResolvedValue({});
  mocks.send.mockReset();
});
afterEach(() => vi.unstubAllEnvs());
const order = { id: '123', test: false, total_price: '25.00', currency: 'GBP' };
it('requires explicit production, valid amount/currency/id before claiming', async () => {
  for (const input of [
    { ...order, test: true },
    { ...order, test: undefined },
    { ...order, currency: '<!channel>' },
    { ...order, total_price: '-2' },
    { ...order, id: 'bad' },
  ])
    await notifyPaidOrder(input);
  expect(mocks.claim).not.toHaveBeenCalled();
  expect(mocks.send).not.toHaveBeenCalled();
});
it('notifies only a newly claimed production order, without customer details', async () => {
  await notifyPaidOrder({
    ...order,
    email: 'private@example.test',
  } as typeof order);
  expect(mocks.claim).toHaveBeenCalledWith({ data: { orderId: '123' } });
  expect(mocks.send).toHaveBeenCalledWith(
    'wins',
    'Shopify order paid · GBP 25.00',
    [],
    undefined,
    { gif: 'purchase' },
  );
  mocks.claim.mockRejectedValueOnce({ code: 'P2002' });
  await notifyPaidOrder(order);
  expect(mocks.send).toHaveBeenCalledTimes(1);
});
it('does not celebrate an unclaimed database failure', async () => {
  mocks.claim.mockRejectedValueOnce(new Error('database unavailable'));
  await notifyPaidOrder(order);
  expect(mocks.send).not.toHaveBeenCalled();
});
