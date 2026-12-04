# pi/Dockerfile — container van een labopost: brug (pi/bridge.py), diagnosepagina en de simulator.
# Bouwen vanuit de root van de repo, na `npm run build` (dist/sensorlab.html moet bestaan):
#   docker build -f pi/Dockerfile -t sensorlab-pi .
# Op de Pi draait hij met network_mode: host (can0 en wifi zijn dan zichtbaar) en cap NET_ADMIN (bitrate van can0).
FROM python:3.12-slim

# iproute2: can0 instellen en uitlezen · iw: wifi-toestand voor de diagnose
RUN apt-get update && apt-get install -y --no-install-recommends iproute2 iw \
    && rm -rf /var/lib/apt/lists/*
RUN pip install --no-cache-dir "python-can>=4.3,<5" "aiohttp>=3.9,<4"

WORKDIR /opt/sensorlab
COPY pi/bridge.py pi/diag.html ./
COPY dist/sensorlab.html www/sensorlab.html

ARG VERSION=dev
ENV SENSORLAB_VERSION=$VERSION PYTHONUNBUFFERED=1
LABEL org.opencontainers.image.version=$VERSION org.opencontainers.image.source=https://github.com/JeremyLebon/sensorlab
EXPOSE 80 8765
HEALTHCHECK --interval=30s --timeout=3s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1/api/config',timeout=2)"
CMD ["python", "bridge.py", "--root", "/opt/sensorlab/www", "--http", "80", "--port", "8765"]
