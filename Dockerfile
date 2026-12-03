FROM node:22-alpine
WORKDIR /app
COPY cloud-run.mjs pilot.html firebase-public.js ./
COPY src/style.css ./src/style.css
COPY public/mark.svg ./public/mark.svg
ENV PORT=8080
EXPOSE 8080
USER node
CMD ["node", "cloud-run.mjs"]
