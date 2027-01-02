FROM node:24-alpine AS build
WORKDIR /app/frontend/admin-dashboard
COPY package*.json ./
RUN npm ci
COPY --from=csv csv.js /app/TechSolde-M3/TechSolde-M3/public/
COPY . .
ENV VITE_STUDIO=true
RUN npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/frontend/admin-dashboard/dist /usr/share/nginx/html
EXPOSE 80
