import { db } from '@/lib/prisma';
import { postToSlack } from '@/lib/slack-alert';

export async function notifyPaidOrder(order: {
  id?: number | string;
  test?: boolean;
  total_price?: string;
  currency?: string;
}) {
  if (!process.env.SLACK_BOT_TOKEN || order.test !== false) return;
  const id = String(order.id ?? '');
  const amount = order.total_price;
  const currency = order.currency;
  if (
    !/^\d+$/.test(id) ||
    !amount ||
    !/^\d+(\.\d{1,4})?$/.test(amount) ||
    !currency ||
    !/^[A-Z]{3}$/.test(currency)
  )
    return;
  try {
    await db.shopifyPaidSlackReceipt.create({ data: { orderId: id } });
  } catch (error) {
    if ((error as { code?: string } | null)?.code !== 'P2002') {
      console.warn('[slack] Could not claim paid order receipt');
    }
    return;
  }
  await postToSlack(
    'wins',
    `Shopify order paid · ${currency} ${amount}`,
    [],
    undefined,
    { gif: 'purchase' },
  );
}
