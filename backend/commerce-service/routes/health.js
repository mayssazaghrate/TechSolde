const express = require('express');
const mongoose = require('mongoose');

const router = express.Router();

// Endpoint de vérification de santé utilisé par Consul
router.get('/', (req, res) => {
  // readyState === 1 signifie que la connexion à MongoDB est active
  if (mongoose.connection.readyState === 1) {
    return res.status(200).json({ status: 'UP' });
  }

  return res.status(503).json({ status: 'DOWN' });
});

module.exports = router;
