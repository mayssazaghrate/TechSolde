const express = require('express');
const { requireAdmin } = require('../../shared/admin.mjs');
const { discover } = require('../config/consul');

// Forward only application headers. A request always goes to a configured origin.
function forward(service, base) {
  return async (req, res) => {
    try {
      const target = base || await discover(service);
      const path = req.originalUrl.replace(/^\/api\/m3\//, '/api/');
      const upstream = await fetch(target + path, {
        method: req.method,
        headers: { 'content-type': 'application/json', authorization: req.get('authorization') || '' },
        body: ['GET', 'HEAD'].includes(req.method) ? undefined : JSON.stringify(req.body),
        signal: AbortSignal.timeout(30000),
        redirect: 'error',
      });
      res
        .status(upstream.status)
        .type('application/json')
        .set('Cache-Control', 'no-store')
        .send(await upstream.text());
    } catch {
      res.status(503).json({ message: 'Service indisponible. Vérifiez le démarrage des API.' });
    }
  };
}

module.exports = function gateway({ standalone = false } = {}) {
  const router = express.Router();
  const local = !standalone && !process.env.CONSUL_URL;
  const users = !standalone && new URL(process.env.IDENTITY_API_URL).origin;
  const pricing = !standalone && new URL(process.env.M3_API_URL).origin;
  router.use(['/api/auth', '/api/users', '/api/roles'], forward('user-service', users));
  router.use('/api/m3', forward('pricing-service', pricing));
  if (standalone) {
    router.use('/api', async (req, res, next) => {
      try {
        const users = await discover('user-service');
        return requireAdmin(req, res, next, users + '/api');
      } catch {
        res.status(503).json({ message: 'Service d’identité indisponible.' });
      }
    });
  } else {
    router.use('/api', requireAdmin);
  }
  router.use(['/api/alerts', '/api/notifications'], forward('alert-service', local && process.env.ALERT_URL));
  router.use(['/api/promotions', '/api/coupons'], forward('promotion-service', local && process.env.OFFERS_URL));
  if (standalone) {
    router.use(['/api/products', '/api/orders', '/api/payments', '/api/reviews', '/api/stats'], forward('product-service'));
  }
  return router;
};
