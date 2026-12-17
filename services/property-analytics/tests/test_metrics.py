from app import Point, distance, Search, search, Portfolio, analytics
from pydantic import ValidationError
import pytest


def test_geo():
    a = Point(lat=0, lon=179.9)
    assert distance(a,a)==0
    assert 22 < distance(a,Point(lat=0,lon=-179.9)) < 23
    with pytest.raises(ValidationError):
        Point(lat=91,lon=2)


def test_radius():
    p=dict(lat=0,lon=0)
    homes=[dict(id=str(i),area=100,rent=1000,point=q) for i,q in enumerate([None,p,dict(lat=1,lon=0)])]
    result=search(Search(homes=homes,center=p,radius=1))
    assert result["results"]==[dict(id="1",km=0)]
    assert result["rentPerSqFt"]==10
    assert search(Search(homes=[]))["meanRent"] is None


def test_metrics():
    p=dict(units=4,occupied=1,monthly=1000,arrears=20,maintenance=30)
    r=analytics(Portfolio(**p,valuation=240000))
    assert (r["occupancy"],r["grossYield"],r["indicativeValue"])==("25.00","5.00","240000.00")
    assert analytics(Portfolio(**p))["grossYield"] is None
    with pytest.raises(ValidationError):
        Portfolio(**{**p,"occupied":5})
