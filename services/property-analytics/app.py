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

from math import radians, sin, cos, asin, sqrt
from decimal import Decimal as D, ROUND_HALF_UP
from pydantic import Field, ConfigDict, model_validator


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Point(Model):
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)


class Home(Model):
    id: str
    point: Point | None
    rent: D = Field(gt=0)
    area: int = Field(gt=0)


class Search(Model):
    homes: list[Home] = Field(max_length=2000)
    center: Point | None = None
    radius: float = Field(default=10, gt=0, le=20000)


def distance(a, b):
    h = sin(radians(a.lat-b.lat)/2)**2 + cos(radians(a.lat))*cos(radians(b.lat))*sin(radians(a.lon-b.lon)/2)**2
    return 12742 * asin(sqrt(min(1, max(0, h))))


@app.post("/search")
def search(data: Search):
    hits = []
    for home in data.homes:
        if data.center and not home.point:
            continue
        km = distance(data.center, home.point) if data.center else None
        if km is None or km <= data.radius:
            hits.append((km, home))
    hits.sort(key=lambda pair: (pair[0] or 0, pair[1].id))
    return dict(results=[dict(id=h.id, km=round(k, 2) if k is not None else None) for k,h in hits],
                meanRent=round(sum(h.rent for _,h in hits)/len(hits),2) if hits else None,
                rentPerSqFt=round(sum(h.rent for _,h in hits)/sum(h.area for _,h in hits),2) if hits else None)


class Portfolio(Model):
    units: int = Field(ge=0)
    occupied: int = Field(ge=0)
    monthly: D = Field(ge=0)
    arrears: D = Field(ge=0)
    maintenance: D = Field(ge=0)
    valuation: D | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def valid(self):
        if self.occupied > self.units:
            raise ValueError("Invalid occupancy")
        return self


@app.post("/analytics")
def analytics(p: Portfolio):
    annual = p.monthly * 12
    def amount(v):
        return str(v.quantize(D("0.01"), rounding=ROUND_HALF_UP))
    return dict(units=p.units, occupied=p.occupied,
                occupancy=amount(D(100)*p.occupied/p.units) if p.units else None,
                monthly=amount(p.monthly), arrears=amount(p.arrears), maintenance=amount(p.maintenance),
                grossYield=amount(annual*100/p.valuation) if p.valuation else None,
                indicativeValue=amount(annual/D("0.05")))
