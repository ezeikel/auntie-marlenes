import { getCart } from '@/app/actions';
import BagIconClient from './BagIconClient';
import Header from './Header';

export default async function HeaderWrapper() {
  let cart: Awaited<ReturnType<typeof getCart>> = null;
  try {
    cart = await getCart();
  } catch (error) {
    console.error('Failed to fetch cart for header:', error);
  }

  const bagCount =
    cart?.lines?.edges?.reduce(
      (count: number, edge: any) => count + edge.node.quantity,
      0,
    ) || 0;

  const lines = cart?.lines?.edges?.map((edge: any) => edge.node) || [];
  const subtotal = parseFloat(cart?.cost?.subtotalAmount?.amount || '0');
  const checkoutUrl = cart?.checkoutUrl;

  return (
    <Header
      bagSlot={
        <BagIconClient
          cartId={cart?.id}
          bagCount={bagCount}
          lines={lines}
          subtotal={subtotal}
          checkoutUrl={checkoutUrl}
        />
      }
    />
  );
}
