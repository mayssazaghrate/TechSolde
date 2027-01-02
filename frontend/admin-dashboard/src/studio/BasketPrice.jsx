import { useEffect, useState } from 'react';
import { api, money } from './data';

// Indicative only. The order service always prices the reserved stock again.
export default function BasketPrice({ values, products }) {
  const [summary, setSummary] = useState('');
  const { items, user, couponCode } = values;
  useEffect(() => {
    let active = true;
    setSummary('');
    if (!items.every((line) => line.product && Number(line.quantity) > 0)) return;
    const timer = setTimeout(async () => {
      try {
        const basket = items.map((line) => {
          const p = products.find((p) => p._id === line.product);
          return { productId: p._id, categoryId: p.category, price: p.price };
        });
        const prices = await api('m3/promotions/price', 'POST', { items: basket });
        const subtotal =
          prices.reduce((n, line, i) => n + Math.round(line.finalPrice * 1000) * items[i].quantity, 0) / 1000;
        const codes = [...new Set(prices.map((line) => line.promotion?.name).filter(Boolean))];
        const shipping = subtotal >= 100 ? 0 : 10;
        const rebate =
          couponCode && user
            ? (
                await api('m3/coupons/validate', 'POST', {
                  userId: Number(user),
                  code: couponCode,
                  amount: subtotal,
                })
              ).discount
            : 0;
        if (active)
          setSummary(
            <>
              <p>{codes.length ? codes.join(' · ') : 'Sans promotion'}</p>
              <strong>Total estimé {money(subtotal - rebate + shipping)}</strong>
              <p>
                Articles {money(subtotal)} · Coupon −{money(rebate)} · Livraison {money(shipping)}
              </p>
            </>,
          );
      } catch (err) {
        if (active) setSummary(err.message);
      }
    }, 220);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [items, user, couponCode, products]);
  return (
    summary && (
      <div className="wide estimate" aria-live="polite">
        {summary}
      </div>
    )
  );
}
