FROM python:3.13-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
# OpenMP runtime for XGBoost and scikit-learn
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 && rm -rf /var/lib/apt/lists/*
WORKDIR /srv/backend
COPY requirements.txt requirements-ml.txt ./
RUN pip install --only-binary :all: -r requirements.txt -r requirements-ml.txt
COPY app ./app
COPY artifacts ./artifacts
RUN useradd --system --uid 10001 fireguard && mkdir storage && chown fireguard storage
USER fireguard
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=6s --start-period=240s --retries=3 \
  CMD ["python", "-c", "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/api/health', timeout=5)"]
# One worker on purpose: the ingestion schedule and the WebSocket hub live in this process.
# Proxy headers are trusted because only Nginx can reach this container.
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000", "--proxy-headers", "--forwarded-allow-ips", "*"]
