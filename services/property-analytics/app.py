from fastapi import FastAPI
from pydantic import BaseModel

app = FastAPI(title="PropertySphere Analytics", version="0.1.0")


class Health(BaseModel):
    status: str
    service: str


@app.get("/health", response_model=Health)
def health() -> Health:
    return Health(status="ok", service="propertysphere-analytics")


@app.get("/ready", response_model=Health)
def ready() -> Health:
    return Health(status="ready", service="propertysphere-analytics")
