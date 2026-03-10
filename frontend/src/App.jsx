import { useEffect, useMemo, useState } from "react";
import { z } from "zod";

import { ErrorBoundary } from "./components/ErrorBoundary";
import { api, clearSession, getStoredToken, getStoredUser, saveSession } from "./lib/api";

const configSchema = z.object({
  name: z.string().min(2, "规则名称至少 2 个字"),
  protocol_type: z.enum(["MQTT", "COAP", "HTTP", "WEBSOCKET", "MODBUS", "OPC_UA"]),
  source_endpoint: z.string().min(3, "请输入来源地址"),
  target_endpoint: z.string().min(3, "请输入目标地址"),
  transform_script: z.string().max(2000, "转换说明不能超过 2000 字"),
  rule_description: z.string().max(255, "规则描述不能超过 255 字"),
  enabled: z.boolean(),
});

const loginSchema = z.object({
  username: z.string().min(3, "请输入管理员账号"),
  password: z.string().min(6, "请输入至少 6 位密码"),
});

const protocolOptions = [
  { label: "MQTT", value: "MQTT" },
  { label: "CoAP", value: "COAP" },
  { label: "HTTP", value: "HTTP" },
  { label: "WebSocket", value: "WEBSOCKET" },
  { label: "Modbus", value: "MODBUS" },
  { label: "OPC UA", value: "OPC_UA" },
];

const initialForm = {
  name: "",
  protocol_type: "MQTT",
  source_endpoint: "",
  target_endpoint: "",
  transform_script: "",
  rule_description: "",
  enabled: true,
};

const initialLoginForm = {
  username: "admin",
  password: "123456",
};

function formatTime(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function LoginView({ loginForm, loginErrors, loginSubmitting, onChange, onSubmit, toast }) {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(219,234,254,0.95),_rgba(248,250,252,1)_40%,_rgba(241,245,249,1)_100%)] px-4 py-10 text-slate-800">
      <section className="mx-auto grid max-w-6xl gap-6 lg:grid-cols-[1.15fr_0.85fr]">
        <article className="panel-card flex flex-col justify-between overflow-hidden">
          <div>
            <p className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700">管理员登录入口</p>
            <h1 className="mt-5 text-4xl font-semibold tracking-tight text-slate-950">多协议存储接口高速桥接与协议转换平台</h1>
            <p className="mt-4 max-w-2xl text-base leading-8 text-slate-600">统一管理 MQTT、HTTP、WebSocket、Modbus、OPC UA 等协议的接入、桥接、转换和数据落库流程。登录后即可查看设备状态、消息流水与规则配置。</p>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            {["协议接入", "规则转换", "MySQL 持久化"].map((item) => (
              <article key={item} className="rounded-3xl border border-slate-100 bg-slate-50 p-5">
                <p className="text-sm font-medium text-brand-600">核心能力</p>
                <h2 className="mt-3 text-lg font-semibold text-slate-900">{item}</h2>
              </article>
            ))}
          </div>
        </article>

        <article className="panel-card">
          <p className="panel-eyebrow">请先登录</p>
          <h2 className="panel-title">管理员账号验证</h2>
          <p className="mt-3 text-sm leading-6 text-slate-500">默认演示账号已初始化，你也可以稍后在后端扩展更多管理员账户。</p>
          <form className="mt-6 space-y-4" onSubmit={onSubmit}>
            <label className="field">
              <span>管理员账号</span>
              <input name="username" value={loginForm.username} onChange={onChange} />
              {loginErrors.username ? <em>{loginErrors.username}</em> : null}
            </label>
            <label className="field">
              <span>登录密码</span>
              <input type="password" name="password" value={loginForm.password} onChange={onChange} />
              {loginErrors.password ? <em>{loginErrors.password}</em> : null}
            </label>
            <button className="primary-button w-full" type="submit" disabled={loginSubmitting}>
              {loginSubmitting ? "正在登录..." : "进入平台"}
            </button>
          </form>
          <div className="mt-6 rounded-3xl bg-slate-50 p-4 text-sm text-slate-600">
            <p>测试账号：admin</p>
            <p className="mt-1">测试密码：123456</p>
          </div>
        </article>
      </section>

      {toast ? <aside className={`toast ${toast.type === "error" ? "toast-error" : "toast-success"}`}>{toast.message}</aside> : null}
    </main>
  );
}

function DashboardView({
  currentUser,
  loading,
  metrics,
  form,
  errors,
  protocolOptions,
  editingId,
  devices,
  configs,
  records,
  toast,
  deleteTarget,
  submitting,
  onLogout,
  onChange,
  onSubmit,
  onReset,
  onRefresh,
  onEdit,
  onDeleteAsk,
  onDeleteCancel,
  onDeleteConfirm,
}) {
  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(219,234,254,0.9),_rgba(248,250,252,1)_38%,_rgba(241,245,249,1)_100%)] text-slate-800">
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="rounded-[32px] border border-white/60 bg-white/85 p-7 shadow-soft backdrop-blur">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="inline-flex rounded-full bg-brand-50 px-3 py-1 text-sm font-medium text-brand-700">多协议桥接 · 数据持久化 · 统一运维视图</p>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">多协议存储接口高速桥接与协议转换平台</h1>
              <p className="mt-4 text-sm leading-7 text-slate-600 sm:text-base">面向工业与 IoT 数据接入场景，统一管理协议监听、转换规则、设备数据与异常消息，支持 MQTT、HTTP、WebSocket、Modbus、OPC UA 等接入方式。</p>
            </div>
            <div className="flex flex-col items-start gap-3 sm:items-end">
              <div className="rounded-2xl bg-slate-50 px-4 py-3 text-sm text-slate-600">当前登录：<span className="font-medium text-slate-900">{currentUser.display_name}</span></div>
              <button className="ghost-button" type="button" onClick={onLogout}>退出登录</button>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {loading ? Array.from({ length: 4 }).map((_, index) => <div key={index} className="metric-skeleton h-24 rounded-3xl" />) : metrics.map((item) => (
              <article key={item.label} className="rounded-3xl border border-slate-100 bg-slate-50 p-4 transition-transform duration-200 hover:-translate-y-1">
                <p className="text-sm text-slate-500">{item.label}</p>
                <p className="mt-4 text-2xl font-semibold text-slate-900">{item.value}</p>
              </article>
            ))}
          </div>
        </header>

        <section className="mt-8 grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <article className="panel-card">
            <div className="panel-header">
              <div>
                <p className="panel-eyebrow">规则中心</p>
                <h2 className="panel-title">{editingId ? "编辑协议规则" : "新增协议规则"}</h2>
              </div>
              {editingId ? <button className="ghost-button" type="button" onClick={onReset}>取消编辑</button> : null}
            </div>
            <form className="mt-6 grid gap-4 md:grid-cols-2" onSubmit={onSubmit}>
              <label className="field"><span>规则名称</span><input name="name" value={form.name} onChange={onChange} placeholder="例如：车间温度 MQTT 接入" />{errors.name ? <em>{errors.name}</em> : null}</label>
              <label className="field"><span>协议类型</span><select name="protocol_type" value={form.protocol_type} onChange={onChange}>{protocolOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select></label>
              <label className="field"><span>来源地址</span><input name="source_endpoint" value={form.source_endpoint} onChange={onChange} placeholder="mqtt://broker:1883/topic" />{errors.source_endpoint ? <em>{errors.source_endpoint}</em> : null}</label>
              <label className="field"><span>目标地址</span><input name="target_endpoint" value={form.target_endpoint} onChange={onChange} placeholder="mysql://device_data" />{errors.target_endpoint ? <em>{errors.target_endpoint}</em> : null}</label>
              <label className="field md:col-span-2"><span>转换说明</span><textarea name="transform_script" value={form.transform_script} onChange={onChange} rows="4" placeholder="描述字段映射、单位转换或过滤逻辑" />{errors.transform_script ? <em>{errors.transform_script}</em> : null}</label>
              <label className="field md:col-span-2"><span>规则描述</span><input name="rule_description" value={form.rule_description} onChange={onChange} placeholder="例如：温度高于 30°C 时触发告警" />{errors.rule_description ? <em>{errors.rule_description}</em> : null}</label>
              <label className="toggle-field md:col-span-2"><input type="checkbox" name="enabled" checked={form.enabled} onChange={onChange} /><span>启用后立即参与数据桥接与路由</span></label>
              <div className="md:col-span-2 flex flex-wrap gap-3">
                <button className="primary-button" type="submit" disabled={submitting}>{submitting ? "正在保存..." : editingId ? "保存修改" : "创建规则"}</button>
                <button className="ghost-button" type="button" onClick={onRefresh}>刷新数据</button>
              </div>
            </form>
          </article>

          <article className="panel-card">
            <div className="panel-header"><div><p className="panel-eyebrow">设备概览</p><h2 className="panel-title">接入设备与状态</h2></div></div>
            <div className="mt-5 grid gap-3">
              {loading ? Array.from({ length: 4 }).map((_, index) => <div key={index} className="metric-skeleton h-20 rounded-2xl" />) : devices.map((device) => (
                <article key={device.device_id} className="rounded-2xl border border-slate-100 bg-slate-50 p-4 transition duration-200 hover:border-brand-200 hover:bg-white">
                  <div className="flex items-start justify-between gap-3">
                    <div><h3 className="text-base font-semibold text-slate-900">{device.device_id}</h3><p className="mt-1 text-sm text-slate-500">{device.protocol_type} · 共 {device.total_messages} 条消息</p></div>
                    <span className={`status-badge ${device.latest_status === "正常" ? "status-ok" : "status-warn"}`}>{device.latest_status}</span>
                  </div>
                  <p className="mt-3 text-sm text-slate-500">最近活跃时间：{formatTime(device.latest_seen)}</p>
                </article>
              ))}
            </div>
          </article>
        </section>

        <section className="mt-6 grid gap-6 xl:grid-cols-[1.05fr_0.95fr]">
          <article className="panel-card">
            <div className="panel-header"><div><p className="panel-eyebrow">规则列表</p><h2 className="panel-title">协议监听与转换配置</h2></div></div>
            <div className="mt-6 space-y-3">
              {loading ? Array.from({ length: 3 }).map((_, index) => <div key={index} className="metric-skeleton h-28 rounded-3xl" />) : configs.map((config) => (
                <article key={config.id} className="rounded-3xl border border-slate-100 bg-slate-50 p-5 transition duration-200 hover:-translate-y-1 hover:border-brand-200 hover:bg-white">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-lg font-semibold text-slate-900">{config.name}</h3>
                        <span className="status-chip">{config.protocol_type}</span>
                        <span className={`status-badge ${config.enabled ? "status-ok" : "status-muted"}`}>{config.enabled ? "已启用" : "未启用"}</span>
                      </div>
                      <p className="mt-3 text-sm leading-6 text-slate-600">来源：{config.source_endpoint}</p>
                      <p className="mt-1 text-sm leading-6 text-slate-600">目标：{config.target_endpoint}</p>
                      <p className="mt-1 text-sm leading-6 text-slate-500">{config.rule_description || "暂无补充说明"}</p>
                    </div>
                    <div className="flex gap-2">
                      <button className="ghost-button" type="button" onClick={() => onEdit(config)}>编辑</button>
                      <button className="danger-button" type="button" onClick={() => onDeleteAsk(config)}>删除</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </article>

          <article className="panel-card">
            <div className="panel-header"><div><p className="panel-eyebrow">消息流水</p><h2 className="panel-title">最近写入的数据记录</h2></div></div>
            <div className="mt-6 overflow-hidden rounded-3xl border border-slate-100">
              <div className="grid grid-cols-[1.1fr_0.8fr_1fr_0.7fr] bg-slate-50 px-4 py-3 text-sm font-medium text-slate-500"><span>设备</span><span>协议</span><span>写入时间</span><span>状态</span></div>
              <div className="divide-y divide-slate-100 bg-white">
                {loading ? Array.from({ length: 4 }).map((_, index) => <div key={index} className="metric-skeleton mx-4 my-3 h-16 rounded-2xl" />) : records.map((record) => (
                  <article key={record.id} className="grid grid-cols-[1.1fr_0.8fr_1fr_0.7fr] gap-3 px-4 py-4 text-sm text-slate-600 transition hover:bg-slate-50">
                    <div><p className="font-medium text-slate-900">{record.device_id}</p><p className="mt-1 truncate text-xs text-slate-500">{record.route_result}</p></div>
                    <span>{record.protocol_type}</span>
                    <span>{formatTime(record.timestamp)}</span>
                    <span className={`status-badge ${record.status === 0 ? "status-ok" : "status-warn"}`}>{record.status === 0 ? "成功" : "异常"}</span>
                  </article>
                ))}
              </div>
            </div>
          </article>
        </section>
      </section>

      {toast ? <aside className={`toast ${toast.type === "error" ? "toast-error" : "toast-success"}`}>{toast.message}</aside> : null}

      {deleteTarget ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/30 px-4 backdrop-blur-sm">
          <section className="w-full max-w-md rounded-[28px] bg-white p-6 shadow-soft">
            <p className="text-sm font-medium text-rose-500">删除确认</p>
            <h3 className="mt-3 text-2xl font-semibold text-slate-950">确定删除这条协议规则吗？</h3>
            <p className="mt-3 text-sm leading-6 text-slate-600">删除后，规则“{deleteTarget.name}”将立即停止参与桥接流程。此操作无法撤销，请再次确认。</p>
            <div className="mt-6 flex justify-end gap-3">
              <button className="ghost-button" type="button" onClick={onDeleteCancel}>再想想</button>
              <button className="danger-button" type="button" onClick={onDeleteConfirm} disabled={submitting}>{submitting ? "正在删除..." : "确认删除"}</button>
            </div>
          </section>
        </div>
      ) : null}
    </main>
  );
}

function AppContent() {
  const [authChecked, setAuthChecked] = useState(false);
  const [token, setToken] = useState(getStoredToken());
  const [currentUser, setCurrentUser] = useState(getStoredUser());
  const [loginForm, setLoginForm] = useState(initialLoginForm);
  const [loginErrors, setLoginErrors] = useState({});
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [stats, setStats] = useState(null);
  const [records, setRecords] = useState([]);
  const [devices, setDevices] = useState([]);
  const [configs, setConfigs] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [errors, setErrors] = useState({});
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => {
    async function bootstrap() {
      if (!token) {
        setAuthChecked(true);
        setLoading(false);
        return;
      }
      try {
        const user = await api.getCurrentUser();
        setCurrentUser(user);
        await loadDashboard();
      } catch {
        clearSession();
        setToken("");
        setCurrentUser(null);
      } finally {
        setAuthChecked(true);
      }
    }
    bootstrap();
  }, []);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(null), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  async function loadDashboard() {
    setLoading(true);
    try {
      const [statsData, recordsData, devicesData, configsData] = await Promise.all([api.getStats(), api.getData(), api.getDevices(), api.getConfigs()]);
      setStats(statsData);
      setRecords(recordsData);
      setDevices(devicesData);
      setConfigs(configsData);
    } catch (error) {
      if (error.message.includes("登录")) handleLogout();
      setToast({ type: "error", message: error.message });
    } finally {
      setLoading(false);
    }
  }

  const metrics = useMemo(() => {
    if (!stats) return [];
    return [
      { label: "累计消息量", value: `${stats.total_messages}` },
      { label: "在线设备数", value: `${stats.active_devices}` },
      { label: "启用规则数", value: `${stats.active_rules}` },
      { label: "异常消息数", value: `${stats.warning_messages}` },
    ];
  }, [stats]);

  function handleLogout() {
    clearSession();
    setToken("");
    setCurrentUser(null);
    setStats(null);
    setRecords([]);
    setDevices([]);
    setConfigs([]);
    setEditingId(null);
    setForm(initialForm);
    setLoading(false);
  }

  function handleLoginChange(event) {
    const { name, value } = event.target;
    setLoginForm((current) => ({ ...current, [name]: value }));
  }

  async function handleLoginSubmit(event) {
    event.preventDefault();
    const parsed = loginSchema.safeParse(loginForm);
    if (!parsed.success) {
      const fieldErrors = {};
      parsed.error.issues.forEach((issue) => {
        fieldErrors[issue.path[0]] = issue.message;
      });
      setLoginErrors(fieldErrors);
      return;
    }
    setLoginSubmitting(true);
    setLoginErrors({});
    try {
      const result = await api.login(parsed.data);
      saveSession(result.access_token, result.user);
      setToken(result.access_token);
      setCurrentUser(result.user);
      setToast({ type: "success", message: "登录成功，欢迎进入平台。" });
      await loadDashboard();
    } catch (error) {
      setToast({ type: "error", message: error.message });
    } finally {
      setLoginSubmitting(false);
      setAuthChecked(true);
    }
  }

  function handleChange(event) {
    const { name, value, type, checked } = event.target;
    setForm((current) => ({ ...current, [name]: type === "checkbox" ? checked : value }));
  }

  function handleEdit(config) {
    setEditingId(config.id);
    setErrors({});
    setForm({ name: config.name, protocol_type: config.protocol_type, source_endpoint: config.source_endpoint, target_endpoint: config.target_endpoint, transform_script: config.transform_script, rule_description: config.rule_description, enabled: config.enabled });
  }

  function resetForm() {
    setEditingId(null);
    setErrors({});
    setForm(initialForm);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const parsed = configSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors = {};
      parsed.error.issues.forEach((issue) => {
        fieldErrors[issue.path[0]] = issue.message;
      });
      setErrors(fieldErrors);
      return;
    }
    setSubmitting(true);
    setErrors({});
    try {
      if (editingId) {
        await api.updateConfig(editingId, parsed.data);
        setToast({ type: "success", message: "协议规则已更新。" });
      } else {
        await api.createConfig(parsed.data);
        setToast({ type: "success", message: "协议规则已创建。" });
      }
      resetForm();
      await loadDashboard();
    } catch (error) {
      setToast({ type: "error", message: error.message });
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await api.deleteConfig(deleteTarget.id);
      setToast({ type: "success", message: `已删除规则“${deleteTarget.name}”。` });
      setDeleteTarget(null);
      if (editingId === deleteTarget.id) resetForm();
      await loadDashboard();
    } catch (error) {
      setToast({ type: "error", message: error.message });
    } finally {
      setSubmitting(false);
    }
  }

  if (!authChecked) return <main className="min-h-screen bg-slate-100" />;

  if (!token || !currentUser) {
    return <LoginView loginForm={loginForm} loginErrors={loginErrors} loginSubmitting={loginSubmitting} onChange={handleLoginChange} onSubmit={handleLoginSubmit} toast={toast} />;
  }

  return <DashboardView currentUser={currentUser} loading={loading} metrics={metrics} form={form} errors={errors} protocolOptions={protocolOptions} editingId={editingId} devices={devices} configs={configs} records={records} toast={toast} deleteTarget={deleteTarget} submitting={submitting} onLogout={handleLogout} onChange={handleChange} onSubmit={handleSubmit} onReset={resetForm} onRefresh={loadDashboard} onEdit={handleEdit} onDeleteAsk={setDeleteTarget} onDeleteCancel={() => setDeleteTarget(null)} onDeleteConfirm={confirmDelete} />;
}

export default function App() {
  return <ErrorBoundary><AppContent /></ErrorBoundary>;
}