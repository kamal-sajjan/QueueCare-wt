FROM node:22-alpine

WORKDIR /app

COPY backend/package*.json ./backend/
RUN cd backend && npm ci --omit=dev

COPY backend ./backend
COPY db ./db

WORKDIR /app/backend

EXPOSE 5000
CMD ["npm", "start"]
