FROM node:22-alpine
WORKDIR /app
COPY pult-server.mjs ./
ENV NODE_ENV=production PORT=8787 DB_PATH=/data/pult.db
VOLUME /data
EXPOSE 8787
USER node
CMD ["node", "--no-warnings", "pult-server.mjs"]
