FROM node:24-alpine
ARG SERVICE
ARG PORT=5003
ENV NODE_ENV=production
WORKDIR /app/service
COPY ${SERVICE}/package*.json ./
RUN npm ci --omit=dev
COPY shared /app/shared
COPY ${SERVICE}/src ./src
USER node
EXPOSE ${PORT}
CMD ["node", "src/server.js"]
