
FROM node:22-alpine

WORKDIR /app

COPY backend/package*.json ./

RUN npm ci --omit=dev

COPY backend/src/ ./src/
COPY frontend/ /frontend/

ENV NODE_ENV=production
ENV PORT=5500

EXPOSE 5500

CMD ["npm", "start"]
