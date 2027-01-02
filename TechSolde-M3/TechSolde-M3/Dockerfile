FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/TechSolde-M3/TechSolde-M3
COPY package*.json ./
RUN npm ci --omit=dev
COPY --from=shared consul.mjs /app/backend/shared/
COPY *.js ./
COPY public ./public
USER node
EXPOSE 3003
CMD ["node", "server.js"]
