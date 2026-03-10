import hashlib
import logging
import os
import time
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Optional

import jwt
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import desc, func, select, text
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from .database import Base, SessionLocal, engine, get_db
from .models import AdminUser, DeviceData, ProtocolConfig, ProtocolType
from .schemas import (
    CurrentUser,
    DashboardStats,
    DeviceDataOut,
    DeviceSummary,
    LoginRequest,
    LoginResponse,
    ProtocolConfigCreate,
    ProtocolConfigOut,
    ProtocolConfigUpdate,
)
from .seed import seed_data


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("protocol-bridge")
JWT_SECRET = os.getenv("JWT_SECRET", "protocol-bridge-secret")
JWT_EXPIRE_HOURS = 12


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def create_access_token(user: AdminUser) -> str:
    payload = {
        "sub": user.username,
        "display_name": user.display_name,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")


def wait_for_database(max_attempts: int = 20, delay_seconds: int = 3) -> None:
    for attempt in range(1, max_attempts + 1):
        try:
            with engine.connect() as connection:
                connection.execute(text("SELECT 1"))
            logger.info("数据库连接成功，准备初始化表结构")
            return
        except OperationalError as error:
            logger.warning("数据库尚未就绪，正在进行第 %s 次重试：%s", attempt, error)
            time.sleep(delay_seconds)
    raise RuntimeError("数据库在预期时间内未就绪，后端启动失败。")


def get_current_user(
    authorization: str = Header(default=""),
    db: Session = Depends(get_db),
) -> CurrentUser:
    if not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="登录已失效，请重新登录。")

    token = authorization.replace("Bearer ", "", 1).strip()
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError as error:
        raise HTTPException(status_code=401, detail="登录凭证无效，请重新登录。") from error

    user = db.scalar(select(AdminUser).where(AdminUser.username == payload.get("sub")))
    if not user:
        raise HTTPException(status_code=401, detail="当前账号不存在，请重新登录。")
    return CurrentUser(username=user.username, display_name=user.display_name)


@asynccontextmanager
async def lifespan(_: FastAPI):
    wait_for_database()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_data(db)
        logger.info("初始化数据库与演示数据完成")
    finally:
        db.close()
    yield


app = FastAPI(
    title="多协议存储接口高速桥接与协议转换平台",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> LoginResponse:
    user = db.scalar(select(AdminUser).where(AdminUser.username == payload.username.strip()))
    if not user or user.password_hash != hash_password(payload.password):
        raise HTTPException(status_code=401, detail="用户名或密码错误。")

    access_token = create_access_token(user)
    logger.info("管理员登录成功: %s", user.username)
    current_user = CurrentUser(username=user.username, display_name=user.display_name)
    return LoginResponse(access_token=access_token, token_type="bearer", user=current_user)


@app.get("/api/auth/me", response_model=CurrentUser)
def me(current_user: CurrentUser = Depends(get_current_user)) -> CurrentUser:
    return current_user


@app.get("/api/stats", response_model=DashboardStats)
def get_stats(
    db: Session = Depends(get_db),
    _: CurrentUser = Depends(get_current_user),
) -> DashboardStats:
    total_messages = db.scalar(select(func.count(DeviceData.id))) or 0
    active_devices = db.scalar(select(func.count(func.distinct(DeviceData.device_id)))) or 0
    active_rules = (
        db.scalar(select(func.count(ProtocolConfig.id)).where(ProtocolConfig.enabled.is_(True))) or 0
    )
    warning_messages = db.scalar(select(func.count(DeviceData.id)).where(DeviceData.status == 1)) or 0
    return DashboardStats(
        total_messages=total_messages,
        active_devices=active_devices,
        active_rules=active_rules,
        warning_messages=warning_messages,
    )


@app.get("/api/data", response_model=list[DeviceDataOut])
def list_data(
    device_id: Optional[str] = Query(default=None),
    protocol_type: Optional[ProtocolType] = Query(default=None),
    db: Session = Depends(get_db),
    _: CurrentUser = Depends(get_current_user),
) -> list[DeviceDataOut]:
    stmt = select(DeviceData).order_by(desc(DeviceData.timestamp))
    if device_id:
        stmt = stmt.where(DeviceData.device_id == device_id.strip())
    if protocol_type:
        stmt = stmt.where(DeviceData.protocol_type == protocol_type)
    return list(db.scalars(stmt))


@app.get("/api/devices", response_model=list[DeviceSummary])
def list_devices(
    db: Session = Depends(get_db),
    _: CurrentUser = Depends(get_current_user),
) -> list[DeviceSummary]:
    subquery = (
        select(
            DeviceData.device_id,
            DeviceData.protocol_type,
            func.count(DeviceData.id).label("total_messages"),
            func.max(DeviceData.timestamp).label("latest_seen"),
            func.max(DeviceData.status).label("latest_status"),
        )
        .group_by(DeviceData.device_id, DeviceData.protocol_type)
        .subquery()
    )
    rows = db.execute(select(subquery).order_by(desc(subquery.c.latest_seen))).all()
    return [
        DeviceSummary(
            device_id=row.device_id,
            protocol_type=row.protocol_type,
            total_messages=row.total_messages,
            latest_seen=row.latest_seen,
            latest_status="异常" if row.latest_status == 1 else "正常",
        )
        for row in rows
    ]


@app.get("/api/configs", response_model=list[ProtocolConfigOut])
def list_configs(
    db: Session = Depends(get_db),
    _: CurrentUser = Depends(get_current_user),
) -> list[ProtocolConfigOut]:
    stmt = select(ProtocolConfig).order_by(desc(ProtocolConfig.created_at))
    return list(db.scalars(stmt))


@app.post("/api/configs", response_model=ProtocolConfigOut, status_code=201)
def create_config(
    payload: ProtocolConfigCreate,
    db: Session = Depends(get_db),
    _: CurrentUser = Depends(get_current_user),
) -> ProtocolConfigOut:
    existing = db.scalar(select(ProtocolConfig).where(ProtocolConfig.name == payload.name))
    if existing:
        raise HTTPException(status_code=409, detail="该规则名称已存在，请更换后重试。")
    config = ProtocolConfig(**payload.model_dump())
    db.add(config)
    db.commit()
    db.refresh(config)
    logger.info("新增协议规则: %s", config.name)
    return config


@app.put("/api/configs/{config_id}", response_model=ProtocolConfigOut)
def update_config(
    config_id: int,
    payload: ProtocolConfigUpdate,
    db: Session = Depends(get_db),
    _: CurrentUser = Depends(get_current_user),
) -> ProtocolConfigOut:
    config = db.get(ProtocolConfig, config_id)
    if not config:
        raise HTTPException(status_code=404, detail="未找到要更新的协议规则。")
    duplicate = db.scalar(
        select(ProtocolConfig).where(ProtocolConfig.name == payload.name, ProtocolConfig.id != config_id)
    )
    if duplicate:
        raise HTTPException(status_code=409, detail="该规则名称已存在，请修改后保存。")
    for key, value in payload.model_dump().items():
        setattr(config, key, value)
    db.commit()
    db.refresh(config)
    logger.info("更新协议规则: %s", config.name)
    return config


@app.delete("/api/configs/{config_id}", status_code=204)
def delete_config(
    config_id: int,
    db: Session = Depends(get_db),
    _: CurrentUser = Depends(get_current_user),
) -> Response:
    config = db.get(ProtocolConfig, config_id)
    if not config:
        raise HTTPException(status_code=404, detail="未找到要删除的协议规则。")
    logger.info("删除协议规则: %s", config.name)
    db.delete(config)
    db.commit()
    return Response(status_code=204)