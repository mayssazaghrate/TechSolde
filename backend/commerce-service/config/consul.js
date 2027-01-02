const os = require('os');
const Consul = require('consul');

// Configuration de l'agent Consul via variables d'environnement avec valeurs par défaut
const registry = process.env.CONSUL_URL ? new URL(process.env.CONSUL_URL) : null;
const CONSUL_HOST = registry?.hostname || process.env.CONSUL_HOST || '127.0.0.1';
const CONSUL_PORT = registry?.port || process.env.CONSUL_PORT || 8500;
const SERVICE_ADDRESS = process.env.SERVICE_ADDRESS || '127.0.0.1';

const consul = new Consul({
  host: CONSUL_HOST,
  port: Number(CONSUL_PORT),
});

let registeredServiceId = null;
let signalsBound = false;

/**
 * Désenregistre proprement l'instance courante de Consul avant l'arrêt du processus.
 */
async function deregisterAndExit(signal) {
  if (registeredServiceId) {
    try {
      await consul.agent.service.deregister(registeredServiceId);
      console.log(`[Consul] Service désenregistré (${signal}) : ${registeredServiceId}`);
    } catch (err) {
      console.error('[Consul] Erreur lors du désenregistrement :', err.message);
    } finally {
      registeredServiceId = null;
    }
  }
  process.exit(0);
}

/**
 * Enregistre le microservice auprès de Consul avec un check HTTP /health.
 * @param {string} name - Nom logique partagé du service (ex. 'api-gateway')
 * @param {number|string} port - Port d'écoute de l'instance
 */
async function register(name, port) {
  const numericPort = Number(port);
  const serviceId = `${name}-${os.hostname()}-${numericPort}`;

  const serviceDefinition = {
    id: serviceId,
    name,
    address: SERVICE_ADDRESS,
    port: numericPort,
    check: {
      http: `http://${SERVICE_ADDRESS}:${numericPort}/health`,
      interval: '10s',
      timeout: '5s',
      deregistercriticalserviceafter: '1m',
    },
  };

  await consul.agent.service.register(serviceDefinition);
  registeredServiceId = serviceId;
  console.log(`[Consul] Service enregistré : ${serviceId} (${SERVICE_ADDRESS}:${numericPort})`);

  // Désenregistrement propre lors de l'arrêt du processus (SIGINT / SIGTERM)
  if (!signalsBound) {
    signalsBound = true;
    process.once('SIGINT', () => deregisterAndExit('SIGINT'));
    process.once('SIGTERM', () => deregisterAndExit('SIGTERM'));
  }

  return serviceId;
}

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
  register,
  discover,
};
