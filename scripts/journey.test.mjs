// Run against the integrated, disposable demo. Only this test's records are removed.
import test from 'node:test';
import assert from 'node:assert/strict';

test('M1 → catalogue → commande → alerte → remboursement → avis vérifié', async (t) => {
  const root = (process.env.GATEWAY_URL || 'http://127.0.0.1:3100') + '/api/';
  const code = 'IT' + Date.now();
  let token;
  async function api(path, method = 'GET', data, status = 200) {
    const response = await fetch(root + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: JSON.stringify(data),
    });
    const result = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, path + ' ' + JSON.stringify(result));
    return result?.data ?? result;
  }
  const remove = [];
  t.after(async () => {
    for (const path of remove.reverse()) {
      await api(path, 'DELETE', undefined, path.startsWith('users/') ? 204 : 200);
    }
  });
  const create = async (path, fields) => {
    const item = await api(path, 'POST', fields, 201);
    remove.push(path + '/' + (item._id ?? item.id));
    return item;
  };
  await api('products', 'GET', undefined, 401);
  token = (await api('auth/login', 'POST', { email: 'admin@techsolde.test', password: 'TechSolde2026!' })).token;
  const user = (
    await create('users', {
      name: 'Test parcours',
      roleId: 2,
      email: code + '@exemple.test',
      password: 'Test-parcours-123',
    })
  ).id;
  const product = (await create('products', { name: code, price: 200, stock: 5, category: code }))._id;
  const startDate = new Date(Date.now() - 60000),
    endDate = new Date(Date.now() + 7 * 86400000);
  const offer = { startDate, endDate, title: code, discountType: 'percentage', scope: 'category', targetId: code };
  await create('promotions', { ...offer, code: code + 'A', discountValue: 10 });
  await create('promotions', {
    ...offer,
    code: code + 'B',
    discountValue: 20,
    scope: 'product',
    targetId: product,
  });
  const coupon = await create('coupons', {
    code,
    discountType: 'fixed',
    discountValue: 10,
    minAmount: 100,
    usageLimit: 1,
    expirationDate: endDate,
  });
  const payload = { user, items: [{ product, quantity: 1 }], couponCode: code };
  await api('reviews', 'POST', { product, user, rating: 4 }, 403);
  const order = await create('orders', payload);
  assert.equal(order.totalAmount, 150);
  assert.equal(order.items[0].price, 160);
  await api('orders', 'POST', payload, 409);
  assert.equal((await api('products/' + product)).stock, 4);
  await api('coupons/' + coupon._id, 'DELETE', undefined, 409);
  await api('alerts/scan', 'POST', {});
  const [alert] = await api('alerts?search=' + code + '&type=coupon_usage');
  assert.equal(alert.severity, 'critical');
  remove.push('alerts/' + alert._id);
  await api('alerts/' + alert._id + '/acknowledge', 'PATCH', {});
  const paid = await create('payments', { order: order._id, method: 'paypal' });
  await api('payments', 'POST', { order: order._id, method: 'paypal' }, 400);
  await api('payments/' + paid._id, 'PUT', { status: 'refunded' });
  assert.equal((await api('orders/' + order._id)).status, 'cancelled');
  assert.equal((await api('products/' + product)).stock, 5);
  assert.equal((await api('coupons/' + coupon._id)).usedCount, 0);
  await api('alerts/scan', 'POST', {});
  assert.equal((await api('alerts/' + alert._id)).autoResolved, true);
  const second = await create('orders', { ...payload, couponCode: undefined });
  await api('orders/' + second._id, 'PUT', { status: 'delivered' }, 400);
  await create('payments', { order: second._id, method: 'bank_transfer' });
  for (const status of ['shipped', 'delivered']) await api('orders/' + second._id, 'PUT', { status });
  const review = await create('reviews', { product, user, rating: 4 });
  await api('reviews', 'POST', { product, user, rating: 5 }, 400);
  await api('reviews/' + review._id, 'PUT', { rating: 5 });
  assert.equal((await api('products/' + product)).averageRating, 5);
});
