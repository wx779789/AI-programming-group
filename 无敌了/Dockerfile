FROM node:26-bookworm-slim AS frontend
WORKDIR /world
COPY package*.json ./
RUN npm ci
COPY *.html tsconfig.json vite.config.ts ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM python:3.14-slim
WORKDIR /world/backend
ENV PYTHONDONTWRITEBYTECODE=1
COPY backend/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && useradd --create-home world
COPY backend/app ./app
COPY backend/migrations ./migrations
COPY backend/alembic.ini backend/admin_id.py ./
COPY src/room/data/room.json ../src/room/data/room.json
COPY --from=frontend /world/dist /world/dist
USER world
CMD ["sh","-c","alembic upgrade head && exec uvicorn app.main:create_app --factory --host 0.0.0.0 --port 8000 --no-access-log --no-proxy-headers"]
