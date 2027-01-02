const express = require('express');
const router = express.Router();
const { requireAdmin } = require('../../shared/admin.mjs');
const { discover } = require('../config/consul');

// Forward only application headers. A request always goes to a configured origin.
function forward(base, service) {
  return async (req, res) => {
    try {
      const target = service && process.env.CONSUL_URL ? await discover(service) : base;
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

router.use(['/api/auth', '/api/users', '/api/roles'], forward(new URL(process.env.IDENTITY_API_URL).origin));
router.use('/api/m3', forward(new URL(process.env.M3_API_URL).origin));
router.use('/api', requireAdmin);
router.use(['/api/alerts', '/api/notifications'], forward(process.env.ALERT_URL, 'alert-service'));
router.use(['/api/promotions', '/api/coupons'], forward(process.env.OFFERS_URL, 'promotion-service'));
module.exports = router;
