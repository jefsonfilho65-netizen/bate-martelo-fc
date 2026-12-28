FROM node:24-bookworm-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && mkdir -p /data && chown node:node /data
COPY dist/ dist/
COPY web/ web/
COPY midia/ midia/
COPY midia.json elencos.json ./
ENV PORT=3000 DB_FILE=/data/martelo.sqlite
USER node
EXPOSE 3000
CMD ["npm","start"]
