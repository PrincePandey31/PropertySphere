FROM python:3.12-slim
WORKDIR /app
COPY services/property-analytics/requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY services/property-analytics/app.py .
RUN useradd -m analytics
USER analytics
CMD ["python","-m","uvicorn","app:app","--host","0.0.0.0","--port","8286"]
