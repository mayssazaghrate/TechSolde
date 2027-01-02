FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/backend/commerce-service
COPY --from=commerce package*.json ./
RUN npm ci --omit=dev
COPY --from=shared . /app/backend/shared/
COPY --from=commerce config/consul.js ./config/
COPY --from=commerce routes/gateway.js ./routes/
COPY server.js ./gateway/
USER node
EXPOSE 5000
CMD ["node", "gateway/server.js"]
