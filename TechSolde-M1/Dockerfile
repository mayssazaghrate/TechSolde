FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/TechSolde-M1
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=shared consul.mjs /app/backend/shared/
COPY --from=scripts seed.mjs /app/scripts/
COPY server.js contract.js openapi.json ./
COPY public ./public
USER node
EXPOSE 3001
CMD ["node", "server.js", "--demo"]
