require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const { createServer } = require('node:http');
const { listenRegistered } = require('../shared/consul.mjs');
const { discover } = require('./config/consul');

const app = express();
app.use(express.json());

// Endpoint de santé pour Consul (monté avant app.listen)
app.use('/health', require('./routes/health'));

/**
 * Middleware API Gateway : découvre dynamiquement une instance saine dans Consul
 * à chaque requête et transfère la requête sans aucune URL codée en dur.
 */
function proxyToService(serviceName) {
  return async (req, res) => {
    let targetBaseUrl;
    try {
      targetBaseUrl = await discover(serviceName);
    } catch (err) {
      return res.status(503).json({
        message: `Service indisponible (${serviceName}) : ${err.message}`,
      });
    }

    try {
      const targetUrl = `${targetBaseUrl}${req.originalUrl}`;
      const headers = { ...req.headers };
      delete headers.host;
      delete headers['content-length'];

      const fetchOptions = {
        method: req.method,
        headers,
      };

      if (req.method !== 'GET' && req.method !== 'HEAD' && req.body !== undefined) {
        fetchOptions.body = JSON.stringify(req.body);
        if (!headers['content-type']) {
          headers['content-type'] = 'application/json';
        }
      }

      const response = await fetch(targetUrl, fetchOptions);
      const contentType = response.headers.get('content-type') || '';
      const responseText = await response.text();

      res.status(response.status);
      if (contentType) {
        res.set('content-type', contentType);
      }
      return res.send(responseText);
    } catch (err) {
      return res.status(503).json({
        message: `Échec de communication avec "${serviceName}" (${targetBaseUrl}) : ${err.message}`,
      });
    }
  };
}

const productOnly = process.env.SERVICE_NAME === 'product-service';
if (productOnly) {
  app.use('/api', require('../shared/admin.mjs').requireAdmin);
} else {
  // Routes API Gateway dynamiques via découverte Consul
  app.use('/users', proxyToService('user-service'));
  app.use('/products', proxyToService('product-service'));
  app.use('/orders', proxyToService('order-service'));
  app.use('/payments', proxyToService('payment-service'));
  app.use('/coupons', proxyToService('coupon-service'));
  app.use('/reviews', proxyToService('review-service'));
  app.use('/stats', proxyToService('stats-service'));

  if (process.env.IDENTITY_API_URL) app.use(require('./routes/gateway')());
}

// Routes existantes du projet
app.use('/api/products', require('./routes/Products'));
app.use('/api/orders', require('./routes/Orders'));
app.use('/api/payments', require('./routes/Payments'));
if (!productOnly) app.use('/api/users', require('./routes/userRoutes'));
if (!productOnly) app.use('/api/coupons', require('./routes/Coupons'));
app.use('/api/reviews', require('./routes/Reviews'));
app.use('/api/stats', require('./routes/Stats'));

const PORT = Number(process.env.PORT || 3000);
const SERVICE_NAME = process.env.SERVICE_NAME || 'api-gateway';

mongoose.connect(process.env.MONGO_URI).then(() => {
  const server = createServer(app);
  server.on('close', () => mongoose.disconnect());
  listenRegistered(server, SERVICE_NAME, PORT, process.env.HOST || '0.0.0.0');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
