FROM node:24-alpine
ARG SERVICE
WORKDIR /app/service
COPY ${SERVICE}/package*.json ./
RUN npm ci --omit=dev
COPY shared /app/shared
COPY ${SERVICE}/src ./src
USER node
CMD ["node", "src/server.js"]
