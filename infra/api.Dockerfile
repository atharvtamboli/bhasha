FROM python:3.12-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg espeak-ng tzdata && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY api/requirements.txt api/requirements.txt
RUN pip install --no-cache-dir -r api/requirements.txt
COPY api api
COPY content content
RUN python api/bundle_audio.py api/seed-audio
CMD ["uvicorn","main:app","--app-dir","api","--host","0.0.0.0","--port","8000"]
