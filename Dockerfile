FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY railway.mjs game.mjs channel.mjs codec.mjs ./
COPY index.html check.html link.html manifest.webmanifest sw.js ./
USER node
EXPOSE 8080
CMD ["node","railway.mjs"]
