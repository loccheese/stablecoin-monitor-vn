# Bước 1: build giao diện React
FROM node:22-slim AS web
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# Bước 2: backend Python phục vụ cả API lẫn giao diện đã build
FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir fastapi uvicorn pandas numpy requests scikit-learn
COPY *.py *.csv ./
COPY --from=web /app/frontend/dist ./frontend/dist
# Render (và đa số nơi host) đặt cổng qua biến PORT
CMD ["sh", "-c", "uvicorn api:app --host 0.0.0.0 --port ${PORT:-8000}"]
