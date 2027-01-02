import { createRequire } from 'node:module';
const { MongoClient } = createRequire(new URL('../TechSolde-M1/package.json', import.meta.url))('mongodb');

export async function seed(uri, prefix, base) {
  const client = new MongoClient(uri);
  try {
    const db = client.db(prefix + 'shop');
    if ((await db.collection('products').findOne({})) || (await db.collection('demo').findOne({}))) return;
    let token;
    async function request(path, body, method = 'POST') {
      const res = await fetch(base + '/api/' + path, {
        method,
        headers: { 'content-type': 'application/json', authorization: 'Bearer ' + token },
        body: JSON.stringify(body),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(path + ' ' + JSON.stringify(result));
      return result;
    }
    token = (await request('auth/login', { email: 'admin@techsolde.test', password: 'TechSolde2026!' })).token;
    const products = [];
    for (const [name, category, price, stock] of [
      ['Casque Horizon', 'Audio', 249, 60],
      ['Clavier Nova 75', 'Bureau', 159, 46],
      ['Écran Atlas 27″', 'Bureau', 890, 38],
      ['Montre Pulse', 'Mobilité', 379, 40],
      ['Enceinte Halo', 'Audio', 129, 17],
      ['Hub USB-C Link', 'Bureau', 69, 4],
      ['Souris Orbit', 'Bureau', 89, 3],
      ['Tablette Studio', 'Mobilité', 1249, 2],
    ])
      products.push(await request('products', { name, category, price, stock }));
    // Real order and payment handlers, dated across the last six months for the charts.
    const orders = [];
    for (let n = 0; n < 32; n++) {
      const user = [2, 4, 6, 7][n % 4],
        product = products[n % 5]._id;
      const order = await request('orders', { user, items: [{ product, quantity: (n % 3) + 1 }] });
      const date = new Date();
      date.setDate(1);
      const month = [3, 7, 11, 18, 22, 32].findIndex((limit) => n < limit);
      date.setMonth(date.getMonth() - (5 - month));
      date.setDate(Math.min((n % 25) + 1, new Date().getDate()));
      orders.push({ order, user, product });
      if (n < 30) {
        const payment = await request('payments', { order: order._id, method: n % 2 ? 'credit_card' : 'paypal' });
        await db
          .collection('payments')
          .updateOne({ transactionId: payment.transactionId }, { $set: { createdAt: date } });
        if (n < 27) await request('orders/' + order._id, { status: 'shipped' }, 'PUT');
        if (n < 24) await request('orders/' + order._id, { status: 'delivered' }, 'PUT');
      }
      await db
        .collection('orders')
        .updateOne(
          { customerEmail: order.customerEmail, createdAt: new Date(order.createdAt) },
          { $set: { createdAt: date } },
        );
    }
    for (const { user, product } of orders.slice(0, 4))
      await request('reviews', {
        user,
        product,
        rating: user === 4 ? 4 : 5,
        comment: 'Très bonne qualité, livraison rapide.',
      });
    const at = (hours) => new Date(Date.now() + hours * 3600000);
    for (const [title, code, discountValue, hours, scope, targetId] of [
      ['Collection audio', 'AUDIO15', 15, 144, 'category', 'Audio'],
      ['Vente flash', 'FLASH80', 80, 5, 'product', products[5]._id],
      ['Offre de rentrée', 'STUDIO10', 10, -2, 'all', null],
    ])
      await request('promotions', {
        title,
        code,
        discountType: 'percentage',
        discountValue,
        startDate: at(-48),
        endDate: at(hours),
        scope,
        targetId,
      });
    for (const [code, usedCount, usageLimit] of [
      ['BIENVENUE', 0, 100],
      ['PRIVE20', 19, 20],
      ['FLASH10', 4, 4],
    ]) {
      await request('coupons', {
        code,
        discountType: 'fixed',
        discountValue: 10,
        expirationDate: at(720),
        usageLimit,
        usedCount,
      });
    }
    await request('alerts/scan', {});
    await db.collection('demo').insertOne({ createdAt: new Date() });
  } finally {
    await client.close();
  }
}
