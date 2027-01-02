const express = require('express');
const { createServer } = require('node:http');
const { listenRegistered } = require('../../shared/consul.mjs');
const { discover } = require('../config/consul');
const gateway = require('../routes/gateway');

const app = express();
const services = ['user-service', 'product-service', 'pricing-service', 'promotion-service', 'alert-service'];
app.get(['/health', '/'], async (req, res) => {
  try {
    await Promise.all(services.map(discover));
    res.json({ status: 'UP', services });
  } catch {
    res.status(503).json({ status: 'DOWN' });
  }
});
app.use(express.json());
app.use(gateway({ standalone: true }));
listenRegistered(createServer(app), 'gateway', Number(process.env.PORT || 5000), process.env.HOST || '0.0.0.0');
