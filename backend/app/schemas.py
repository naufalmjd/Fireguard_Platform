import datetime as dt
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class Login(BaseModel):
    email: str = Field(max_length=255)
    password: str = Field(min_length=1, max_length=200)


class NewUser(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=255)
    full_name: str = Field(default="", max_length=120)
    password: str = Field(min_length=10, max_length=200)
    role: Literal["viewer", "analyst", "admin"] = "viewer"


class UserUpdate(BaseModel):
    role: Literal["viewer", "analyst", "admin"] | None = None
    is_active: bool | None = None


class SourceUpdate(BaseModel):
    is_enabled: bool


class PredictionRequest(BaseModel):
    region_id: int
    horizon: Literal["24h", "3d", "7d", "1_month"] = "1_month"


class ClusterRequest(BaseModel):
    eps_km: float = Field(default=5, ge=0.5, le=50)
    min_samples: int = Field(default=10, ge=3, le=100)
    date: dt.date | None = None
    region_id: int | None = None


class ReportRequest(BaseModel):
    region_id: int | None = None
    period_start: dt.date
    period_end: dt.date
    format: Literal["pdf", "csv", "geojson"] = "pdf"

    @model_validator(mode="after")
    def order(self):
        if self.period_end < self.period_start:
            raise ValueError("The end date must not be before the start date")
        return self


class IngestRequest(BaseModel):
    days: int = Field(default=1, ge=1, le=5)
