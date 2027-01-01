# Image légère Node.js 22 LTS (inclut fetch natif)
FROM node:22-alpine

# Répertoire de travail dans le conteneur
WORKDIR /app

# Copie des manifestes pour tirer parti du cache Docker
COPY package*.json ./

# Installation des dépendances de production uniquement
RUN npm ci --omit=dev

# Copie du code source de l'application
COPY . .

# Port exposé par le serveur Express / API Gateway
EXPOSE 3000

# Démarrage de l'application
CMD ["node", "server.js"]
