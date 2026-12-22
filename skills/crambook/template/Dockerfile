# For "host": "server". The key is never in the image: give it when you start the container.
#   docker build -t study-site .
#   docker run -d --restart unless-stopped -p 8080:8080 --env-file .env study-site
FROM node:22-alpine
WORKDIR /site
COPY . .
RUN node build.mjs
ENV PORT=8080
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
