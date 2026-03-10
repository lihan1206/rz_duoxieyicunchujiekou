from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .models import ProtocolType


class LoginRequest(BaseModel):
    username: str = Field(min_length=3, max_length=50)
    password: str = Field(min_length=6, max_length=50)


class CurrentUser(BaseModel):
    username: str
    display_name: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: str
    user: CurrentUser


class DeviceDataOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_id: str
    protocol_type: ProtocolType
    timestamp: datetime
    payload: dict[str, Any]
    source_ip: str
    status: int
    route_result: str


class DeviceSummary(BaseModel):
    device_id: str
    protocol_type: ProtocolType
    total_messages: int
    latest_seen: datetime
    latest_status: Literal["正常", "异常"]


class ProtocolConfigBase(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    protocol_type: ProtocolType
    source_endpoint: str = Field(min_length=3, max_length=255)
    target_endpoint: str = Field(min_length=3, max_length=255)
    transform_script: str = Field(default="", max_length=2000)
    rule_description: str = Field(default="", max_length=255)
    enabled: bool = True

    @field_validator("name", "source_endpoint", "target_endpoint", "rule_description")
    @classmethod
    def strip_text(cls, value: str) -> str:
        return value.strip()


class ProtocolConfigCreate(ProtocolConfigBase):
    pass


class ProtocolConfigUpdate(ProtocolConfigBase):
    pass


class ProtocolConfigOut(ProtocolConfigBase):
    model_config = ConfigDict(from_attributes=True)

    id: int
    created_at: datetime


class DashboardStats(BaseModel):
    total_messages: int
    active_devices: int
    active_rules: int
    warning_messages: int