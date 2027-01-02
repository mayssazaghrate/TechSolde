const call = async (req, url, data) => {
  const response = await fetch(url, {
    method: data ? 'POST' : 'GET',
    headers: { authorization: req.get('Authorization'), 'content-type': 'application/json' },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(5000),
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(new Error(result.error || 'Service indisponible'), { statusCode: response.status });
  return result;
};

exports.customer = async (req, id) => {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Sélectionnez un client.');
  const user = await call(req, process.env.IDENTITY_API_URL + '/users/' + id);
  if (!user.active) throw new Error('Compte désactivé');
  return user;
};

exports.priceItems = async (req, lines) => {
  const items = lines.map((line) => ({
    productId: String(line.product),
    price: line.price,
    categoryId: line.category,
  }));
  const quotes = await call(req, process.env.M3_API_URL + '/promotions/price', { items });
  let subtotal = 0;
  for (const [i, line] of lines.entries()) {
    line.originalPrice = line.price;
    line.price = quotes[i].finalPrice;
    line.promotion = quotes[i].promotion?.name;
    subtotal += line.price * line.quantity;
  }
  return Math.round(subtotal * 1000) / 1000;
};

exports.coupon = (req, action, data) => call(req, process.env.M3_API_URL + '/coupons/' + action, data);

exports.release = async (req, order) => {
  if (!order.couponCode || !process.env.M3_API_URL) return;
  await exports.coupon(req, 'release', { userId: order.user, orderId: String(order._id) });
};
