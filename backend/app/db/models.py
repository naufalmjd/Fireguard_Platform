"""ORM models. The PostgreSQL schema, PostGIS columns and policies live in supabase/migrations."""
import uuid
from datetime import date, datetime, timezone

from sqlalchemy import (JSON, Boolean, CheckConstraint, Date, DateTime, Float, ForeignKey, Index, Integer, SmallInteger, String, Text,
                        UniqueConstraint)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.dialects.postgresql import UUID as PGUUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

Json = JSON().with_variant(JSONB(), "postgresql")
Uuid = String(36).with_variant(PGUUID(as_uuid=False), "postgresql")
Stamp = DateTime(timezone=True)


def now() -> datetime:
    return datetime.now(timezone.utc)


class Base(DeclarativeBase):
    pass


class Role(Base):
    __tablename__ = "roles"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(20), unique=True)
    description: Mapped[str] = mapped_column(Text, default="")


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(Uuid, primary_key=True, default=lambda: str(uuid.uuid4()))
    email: Mapped[str] = mapped_column(String(255), unique=True)
    full_name: Mapped[str] = mapped_column(String(120), default="")
    password_hash: Mapped[str | None] = mapped_column(Text)
    role_id: Mapped[int] = mapped_column(ForeignKey("roles.id"))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(Stamp, default=now)
    role: Mapped[Role] = relationship(lazy="joined")


class DataSource(Base):
    __tablename__ = "data_sources"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(30), unique=True)
    name: Mapped[str] = mapped_column(String(160))
    provider: Mapped[str] = mapped_column(String(120), default="")
    access_method: Mapped[str] = mapped_column(String(60), default="")
    check_url: Mapped[str | None] = mapped_column(Text)
    license: Mapped[str] = mapped_column(Text, default="")
    doi: Mapped[str | None] = mapped_column(String(120))
    notes: Mapped[str] = mapped_column(Text, default="")
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    last_data_at: Mapped[date | None] = mapped_column(Date)
    last_checked_at: Mapped[datetime | None] = mapped_column(Stamp)
    last_status: Mapped[str] = mapped_column(String(20), default="unknown")


class Region(Base):
    __tablename__ = "geographic_regions"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(40), unique=True)
    kind: Mapped[str] = mapped_column(String(12))            # world, country, cell
    name: Mapped[str] = mapped_column(String(120))
    parent_id: Mapped[int | None] = mapped_column(ForeignKey("geographic_regions.id"))
    iso3: Mapped[str | None] = mapped_column(String(3))
    latitude: Mapped[float | None] = mapped_column(Float)
    longitude: Mapped[float | None] = mapped_column(Float)
    area_km2: Mapped[float | None] = mapped_column(Float)
    vegetation_km2: Mapped[float | None] = mapped_column(Float)
    forest_fraction: Mapped[float | None] = mapped_column(Float)
    elevation_m: Mapped[float | None] = mapped_column(Float)
    population: Mapped[float | None] = mapped_column(Float)
    __table_args__ = (CheckConstraint("kind in ('world','country','cell')", name="ck_region_kind"), Index("ix_region_kind", "kind"),
                      Index("ix_region_parent", "parent_id"))


class Hotspot(Base):
    __tablename__ = "hotspots"
    id: Mapped[int] = mapped_column(primary_key=True)
    source_id: Mapped[int] = mapped_column(ForeignKey("data_sources.id"))
    country_id: Mapped[int | None] = mapped_column(ForeignKey("geographic_regions.id"))
    cell_id: Mapped[int | None] = mapped_column(ForeignKey("geographic_regions.id"))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    acquired_at: Mapped[datetime] = mapped_column(Stamp)
    acq_date: Mapped[date] = mapped_column(Date)
    acq_hour: Mapped[int] = mapped_column(SmallInteger)
    brightness_k: Mapped[float | None] = mapped_column(Float)
    frp_mw: Mapped[float | None] = mapped_column(Float)
    confidence: Mapped[str] = mapped_column(String(16))       # nominal, high, nominal_high
    satellite: Mapped[str] = mapped_column(String(12))
    is_day: Mapped[bool] = mapped_column(Boolean)
    cluster_id: Mapped[int | None] = mapped_column(Integer)
    risk_level: Mapped[int | None] = mapped_column(SmallInteger)
    created_at: Mapped[datetime] = mapped_column(Stamp, default=now)
    __table_args__ = (UniqueConstraint("satellite", "latitude", "longitude", "acq_date", "acq_hour", name="uq_hotspot_detection"),
                      Index("ix_hotspot_date", "acq_date", "acq_hour"), Index("ix_hotspot_country", "country_id"),
                      Index("ix_hotspot_cluster", "cluster_id"), Index("ix_hotspot_frp", "frp_mw"),
                      CheckConstraint("latitude between -90 and 90 and longitude between -180 and 180", name="ck_hotspot_position"))


class EnvironmentalData(Base):
    __tablename__ = "environmental_data"
    id: Mapped[int] = mapped_column(primary_key=True)
    region_id: Mapped[int] = mapped_column(ForeignKey("geographic_regions.id"))
    source_id: Mapped[int | None] = mapped_column(ForeignKey("data_sources.id"))
    period: Mapped[date] = mapped_column(Date)
    temperature_c: Mapped[float | None] = mapped_column(Float)
    temperature_max_c: Mapped[float | None] = mapped_column(Float)
    relative_humidity: Mapped[float | None] = mapped_column(Float)
    wind_speed_ms: Mapped[float | None] = mapped_column(Float)
    rainfall_mm: Mapped[float | None] = mapped_column(Float)
    vpd_kpa: Mapped[float | None] = mapped_column(Float)
    soil_moisture: Mapped[float | None] = mapped_column(Float)
    dry_days: Mapped[float | None] = mapped_column(Float)
    fire_pixels: Mapped[float | None] = mapped_column(Float)
    fire_density: Mapped[float | None] = mapped_column(Float)
    burned_km2: Mapped[float | None] = mapped_column(Float)
    anomaly_score: Mapped[float | None] = mapped_column(Float)
    is_anomaly: Mapped[bool] = mapped_column(Boolean, default=False)
    features: Mapped[dict | None] = mapped_column(Json)       # model inputs, kept for the latest period
    __table_args__ = (UniqueConstraint("region_id", "period", name="uq_environment_region_period"), Index("ix_environment_period", "period"))


class VegetationData(Base):
    __tablename__ = "vegetation_data"
    id: Mapped[int] = mapped_column(primary_key=True)
    region_id: Mapped[int] = mapped_column(ForeignKey("geographic_regions.id"))
    source_id: Mapped[int | None] = mapped_column(ForeignKey("data_sources.id"))
    period: Mapped[date] = mapped_column(Date)
    ndvi: Mapped[float | None] = mapped_column(Float)
    evi: Mapped[float | None] = mapped_column(Float)
    ndvi_anomaly: Mapped[float | None] = mapped_column(Float)
    condition_index: Mapped[float | None] = mapped_column(Float)   # 0 to 100, NDVI against the cell's own range for that month
    __table_args__ = (UniqueConstraint("region_id", "period", name="uq_vegetation_region_period"), Index("ix_vegetation_period", "period"))


class AiModel(Base):
    __tablename__ = "ai_models"
    id: Mapped[int] = mapped_column(primary_key=True)
    code: Mapped[str] = mapped_column(String(30), unique=True)
    name: Mapped[str] = mapped_column(String(60))
    task: Mapped[str] = mapped_column(Text)
    version: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(20))
    dataset: Mapped[str] = mapped_column(Text, default="")
    trained_at: Mapped[datetime | None] = mapped_column(Stamp)
    evaluation: Mapped[dict | None] = mapped_column(Json)
    notes: Mapped[str] = mapped_column(Text, default="")
    metrics: Mapped[list["ModelMetric"]] = relationship(back_populates="model")


class ModelMetric(Base):
    __tablename__ = "model_metrics"
    id: Mapped[int] = mapped_column(primary_key=True)
    model_id: Mapped[int] = mapped_column(ForeignKey("ai_models.id", ondelete="CASCADE"))
    subject: Mapped[str] = mapped_column(String(20))         # model or baseline
    metric: Mapped[str] = mapped_column(String(40))
    value: Mapped[float] = mapped_column(Float)
    model: Mapped[AiModel] = relationship(back_populates="metrics")
    __table_args__ = (UniqueConstraint("model_id", "subject", "metric", name="uq_model_metric"),)


class FirePrediction(Base):
    __tablename__ = "fire_predictions"
    id: Mapped[int] = mapped_column(primary_key=True)
    region_id: Mapped[int] = mapped_column(ForeignKey("geographic_regions.id"))
    model_id: Mapped[int] = mapped_column(ForeignKey("ai_models.id"))
    origin: Mapped[str] = mapped_column(String(12))          # evaluation, forecast, on_demand
    horizon: Mapped[str] = mapped_column(String(12), default="1_month")
    target_period: Mapped[date] = mapped_column(Date)
    probability: Mapped[float] = mapped_column(Float)
    expected_density: Mapped[float] = mapped_column(Float)
    lstm_density: Mapped[float | None] = mapped_column(Float)
    risk_level: Mapped[int] = mapped_column(SmallInteger)
    actual_density: Mapped[float | None] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(Stamp, default=now)
    __table_args__ = (Index("ix_prediction_target", "origin", "target_period"), Index("ix_prediction_region", "region_id"),
                      CheckConstraint("probability between 0 and 1", name="ck_prediction_probability"),
                      CheckConstraint("risk_level between 0 and 3", name="ck_prediction_level"))


class PredictionLog(Base):
    __tablename__ = "prediction_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    prediction_id: Mapped[int | None] = mapped_column(ForeignKey("fire_predictions.id", ondelete="SET NULL"))
    region_id: Mapped[int | None] = mapped_column(ForeignKey("geographic_regions.id"))
    user_id: Mapped[str | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(12))
    duration_ms: Mapped[float] = mapped_column(Float)
    message: Mapped[str] = mapped_column(Text, default="")
    requested_at: Mapped[datetime] = mapped_column(Stamp, default=now)


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[str | None] = mapped_column(Uuid, ForeignKey("users.id", ondelete="SET NULL"))
    region_id: Mapped[int | None] = mapped_column(ForeignKey("geographic_regions.id"))
    title: Mapped[str] = mapped_column(String(200))
    format: Mapped[str] = mapped_column(String(10))
    period_start: Mapped[date] = mapped_column(Date)
    period_end: Mapped[date] = mapped_column(Date)
    file_name: Mapped[str] = mapped_column(String(200))
    storage: Mapped[str] = mapped_column(String(10), default="local")
    size_bytes: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(Stamp, default=now)


class SystemLog(Base):
    __tablename__ = "system_logs"
    id: Mapped[int] = mapped_column(primary_key=True)
    timestamp: Mapped[datetime] = mapped_column(Stamp, default=now)
    service: Mapped[str] = mapped_column(String(40))
    event: Mapped[str] = mapped_column(Text)
    severity: Mapped[str] = mapped_column(String(10))        # info, warning, error
    status: Mapped[str] = mapped_column(String(20))
    __table_args__ = (Index("ix_log_time", "timestamp"),)
