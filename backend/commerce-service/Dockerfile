FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/backend/commerce-service
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=shared . /app/backend/shared/
COPY . .
USER node
EXPOSE 3002
CMD ["node", "server.js"]
