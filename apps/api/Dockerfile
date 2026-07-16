FROM python:3.12-slim

ARG HTTP_PROXY
ARG HTTPS_PROXY
ARG http_proxy
ARG https_proxy
ARG DEBIAN_MIRROR=http://deb.debian.org/debian
ARG DEBIAN_SECURITY_MIRROR=http://deb.debian.org/debian-security
ARG PYPI_INDEX_URL=https://pypi.org/simple
ARG PYPI_FILE_BASE_URL=https://files.pythonhosted.org

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy

WORKDIR /app

RUN HTTP_PROXY=${HTTP_PROXY} HTTPS_PROXY=${HTTPS_PROXY} \
    http_proxy=${http_proxy} https_proxy=${https_proxy} \
    sed -i \
      -e "s|http://deb.debian.org/debian-security|${DEBIAN_SECURITY_MIRROR}|g" \
      -e "s|http://deb.debian.org/debian|${DEBIAN_MIRROR}|g" \
      /etc/apt/sources.list.d/debian.sources && \
    apt-get -o Acquire::Retries=5 update && \
    apt-get -o Acquire::Retries=5 install -y --no-install-recommends \
    build-essential \
    libgl1 \
    libglib2.0-0 \
    libmagic1 \
    libpq-dev \
    curl \
    && rm -rf /var/lib/apt/lists/*

RUN HTTP_PROXY=${HTTP_PROXY} HTTPS_PROXY=${HTTPS_PROXY} \
    http_proxy=${http_proxy} https_proxy=${https_proxy} \
    PIP_INDEX_URL=${PYPI_INDEX_URL} \
    python -m pip install --no-cache-dir uv==0.6.17

COPY BabelDOC /app/BabelDOC
COPY apps/api/pyproject.toml apps/api/uv.lock /app/apps/api/

RUN --mount=type=cache,target=/root/.cache/uv \
    sed -i \
      -e "s|https://pypi.org/simple|${PYPI_INDEX_URL%/}|g" \
      -e "s|https://files.pythonhosted.org|${PYPI_FILE_BASE_URL%/}|g" \
      /app/apps/api/uv.lock && \
    HTTP_PROXY=${HTTP_PROXY} HTTPS_PROXY=${HTTPS_PROXY} \
    http_proxy=${http_proxy} https_proxy=${https_proxy} \
    UV_INDEX_URL=${PYPI_INDEX_URL} \
    UV_HTTP_TIMEOUT=300 UV_HTTP_RETRIES=5 \
    uv sync --project /app/apps/api --frozen

COPY apps/api /app/apps/api

ENV PATH="/app/apps/api/.venv/bin:${PATH}"

CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
