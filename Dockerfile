FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-fund --no-audit
COPY railway.mjs match.mjs codec.mjs index.html link.html ./
USER node
RUN node railway.mjs --check
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
CMD ["node", "railway.mjs"]
