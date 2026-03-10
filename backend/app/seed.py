import hashlib
from datetime import datetime, timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import AdminUser, DeviceData, ProtocolConfig, ProtocolType


def hash_password(password: str) -> str:
    return hashlib.sha256(password.encode("utf-8")).hexdigest()


def seed_data(db: Session) -> None:
    has_config = db.scalar(select(ProtocolConfig.id).limit(1))
    admin = db.scalar(select(AdminUser).where(AdminUser.username == "admin"))

    if not admin:
        db.add(
            AdminUser(
                username="admin",
                password_hash=hash_password("123456"),
                display_name="平台管理员",
            )
        )
        db.commit()

    if has_config:
        return

    configs = [
        ProtocolConfig(
            name="车间温度 MQTT 接入",
            protocol_type=ProtocolType.MQTT,
            source_endpoint="mqtt://broker:1883/factory/temp",
            target_endpoint="mysql://device_data",
            transform_script="提取 temp、humidity 字段并统一为摄氏度。",
            rule_description="温度高于 30°C 时标记为告警。",
            enabled=True,
        ),
        ProtocolConfig(
            name="OPC UA 产线状态同步",
            protocol_type=ProtocolType.OPC_UA,
            source_endpoint="opc.tcp://plc-gateway:4840",
            target_endpoint="http://backend:8207/api/data/import",
            transform_script="读取节点状态并转换为统一 JSON 结构。",
            rule_description="同步设备状态与停机原因。",
            enabled=True,
        ),
        ProtocolConfig(
            name="WebSocket 告警广播",
            protocol_type=ProtocolType.WEBSOCKET,
            source_endpoint="ws://0.0.0.0:9001/alerts",
            target_endpoint="mysql://alerts",
            transform_script="高温或故障消息写入告警流水。",
            rule_description="用于大屏告警推送。",
            enabled=False,
        ),
    ]

    now = datetime.utcnow()
    records = [
        DeviceData(
            device_id="sensor-01",
            protocol_type=ProtocolType.MQTT,
            timestamp=now - timedelta(minutes=5),
            payload={"temp": 25.3, "humidity": 61, "line": "A1"},
            source_ip="192.168.10.11",
            status=0,
            route_result="已桥接到 MySQL 与告警队列",
        ),
        DeviceData(
            device_id="sensor-02",
            protocol_type=ProtocolType.HTTP,
            timestamp=now - timedelta(minutes=13),
            payload={"temp": 31.2, "pressure": 1.01, "line": "B2"},
            source_ip="192.168.10.25",
            status=1,
            route_result="已写入异常日志并等待人工复核",
        ),
        DeviceData(
            device_id="plc-07",
            protocol_type=ProtocolType.OPC_UA,
            timestamp=now - timedelta(minutes=22),
            payload={"state": "running", "speed": 123, "shift": "白班"},
            source_ip="192.168.20.7",
            status=0,
            route_result="已同步到设备状态中心",
        ),
        DeviceData(
            device_id="gateway-03",
            protocol_type=ProtocolType.MODBUS,
            timestamp=now - timedelta(minutes=44),
            payload={"voltage": 220, "current": 18.5, "cabinet": "C3"},
            source_ip="192.168.30.3",
            status=0,
            route_result="已批量入库",
        ),
    ]

    db.add_all(configs + records)
    db.commit()