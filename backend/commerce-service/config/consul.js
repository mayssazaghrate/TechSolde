const Consul = require('consul');

// Configuration de l'agent Consul via variables d'environnement avec valeurs par défaut
const registry = process.env.CONSUL_URL ? new URL(process.env.CONSUL_URL) : null;
const CONSUL_HOST = registry?.hostname || process.env.CONSUL_HOST || '127.0.0.1';
const CONSUL_PORT = registry?.port || process.env.CONSUL_PORT || 8500;

const consul = new Consul({
  host: CONSUL_HOST,
  port: Number(CONSUL_PORT),
});

/**
 * Découvre dynamiquement une instance saine d'un service via Consul.
 * Sélectionne une instance au hasard parmi celles dont le statut est "passing".
 * @param {string} name - Nom logique du service cible (ex. 'user-service')
 * @returns {Promise<string>} URL de base sous la forme http://address:port
 */
async function discover(name) {
  const instances = await consul.health.service({
    service: name,
    passing: true,
  });

  if (!instances || instances.length === 0) {
    throw new Error(`Aucune instance saine trouvée dans Consul pour le service "${name}"`);
  }

  // Load balancing simple : choix aléatoire parmi les instances saines
  const randomIndex = Math.floor(Math.random() * instances.length);
  const selected = instances[randomIndex];

  const address = selected.Service.Address || selected.Node.Address;
  const port = selected.Service.Port;

  return `http://${address}:${port}`;
}

module.exports = {
  consul,
  discover,
};
