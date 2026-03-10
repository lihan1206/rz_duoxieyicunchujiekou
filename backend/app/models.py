from datetime import datetime
from enum import Enum

from sqlalchemy import JSON, Boolean, DateTime, Enum as SqlEnum, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from .database import Base


class ProtocolType(str, Enum):
    MQTT = "MQTT"
    COAP = "COAP"
    HTTP = "HTTP"
    WEBSOCKET = "WEBSOCKET"
    MODBUS = "MODBUS"
    OPC_UA = "OPC_UA"


class AdminUser(Base):
    __tablename__ = "admin_user"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(50), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(128))
    display_name: Mapped[str] = mapped_column(String(80), default="系统管理员")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)


class DeviceData(Base):
    __tablename__ = "device_data"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_id: Mapped[str] = mapped_column(String(50), index=True)
    protocol_type: Mapped[ProtocolType] = mapped_column(SqlEnum(ProtocolType), index=True)
    timestamp: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)
    payload: Mapped[dict] = mapped_column(JSON)
    source_ip: Mapped[str] = mapped_column(String(45), default="")
    status: Mapped[int] = mapped_column(Integer, default=0)
    route_result: Mapped[str] = mapped_column(String(120), default="已写入 MySQL")


class ProtocolConfig(Base):
    __tablename__ = "protocol_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(80), unique=True, index=True)
    protocol_type: Mapped[ProtocolType] = mapped_column(SqlEnum(ProtocolType), index=True)
    source_endpoint: Mapped[str] = mapped_column(String(255))
    target_endpoint: Mapped[str] = mapped_column(String(255))
    transform_script: Mapped[str] = mapped_column(Text, default="")
    rule_description: Mapped[str] = mapped_column(String(255), default="")
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)