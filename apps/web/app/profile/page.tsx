"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { AppShell } from "../../components/app-shell";
import {
  ProviderCredential,
  ProviderDefinition,
  User,
  apiFetch
} from "../../lib/api";

type EditableCredential = {
  id?: string;
  provider_key: string;
  label: string;
  base_url: string;
  model: string;
  api_key: string;
  is_default: boolean;
};

const emptyForm: EditableCredential = {
  provider_key: "openai",
  label: "",
  base_url: "",
  model: "",
  api_key: "",
  is_default: false
};

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [catalog, setCatalog] = useState<ProviderDefinition[]>([]);
  const [credentials, setCredentials] = useState<ProviderCredential[]>([]);
  const [form, setForm] = useState<EditableCredential>(emptyForm);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadPage() {
      try {
        const [me, catalogItems, credentialItems] = await Promise.all([
          apiFetch<User>("/auth/me"),
          apiFetch<ProviderDefinition[]>("/providers/catalog"),
          apiFetch<ProviderCredential[]>("/user/providers")
        ]);
        setUser(me);
        setCatalog(catalogItems);
        setCredentials(credentialItems);
        if (catalogItems[0]) {
          setForm((current) => ({
            ...current,
            provider_key: catalogItems[0].key,
            base_url: catalogItems[0].default_base_url,
            model: catalogItems[0].suggested_models[0]
          }));
        }
      } catch {
        router.push("/login");
      }
    }
    void loadPage();
  }, []);

  const selectedProvider = useMemo(
    () => catalog.find((item) => item.key === form.provider_key),
    [catalog, form.provider_key]
  );

  async function reloadCredentials() {
    const items = await apiFetch<ProviderCredential[]>("/user/providers");
    setCredentials(items);
  }

  async function createCredential() {
    try {
      setError("");
      setMessage("");
      await apiFetch("/user/providers", {
        method: "POST",
        body: JSON.stringify(form)
      });
      setMessage("配置已保存");
      setForm({
        ...emptyForm,
        provider_key: selectedProvider?.key || "openai",
        base_url: selectedProvider?.default_base_url || "",
        model: selectedProvider?.suggested_models[0] || ""
      });
      await reloadCredentials();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    }
  }

  async function updateCredential(id: string, body: Record<string, unknown>) {
    try {
      setError("");
      await apiFetch(`/user/providers/${id}`, {
        method: "PUT",
        body: JSON.stringify(body)
      });
      setMessage("配置已更新");
      await reloadCredentials();
    } catch (err) {
      setError(err instanceof Error ? err.message : "更新失败");
    }
  }

  async function deleteCredential(id: string) {
    await apiFetch(`/user/providers/${id}`, { method: "DELETE" });
    await reloadCredentials();
  }

  return (
    <AppShell
      actions={
        <>
          <span className="top-pill">{user?.display_name || "个人中心"}</span>
          <button className="secondary-button" onClick={() => router.push("/")}>
            返回首页
          </button>
        </>
      }
    >
      <section className="profile-grid">
        <div className="panel">
          <div className="panel-inner">
            <div className="eyebrow">新增配置</div>
            <h1 style={{ fontSize: 36, margin: "12px 0" }}>在个人中心绑定翻译服务</h1>
            <p className="subcopy">
              每个用户维护自己的 API Key、Base URL 与默认模型。以后新增服务商时只需要扩展 Provider 定义。
            </p>

            <div className="field-grid two" style={{ marginTop: 20 }}>
              <div>
                <label className="form-label">服务商</label>
                <select
                  className="select"
                  value={form.provider_key}
                  onChange={(event) => {
                    const provider = catalog.find((item) => item.key === event.target.value);
                    setForm((current) => ({
                      ...current,
                      provider_key: event.target.value,
                      base_url: provider?.default_base_url || "",
                      model: provider?.suggested_models[0] || ""
                    }));
                  }}
                >
                  {catalog.map((provider) => (
                    <option key={provider.key} value={provider.key}>
                      {provider.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="form-label">显示名称</label>
                <input className="input" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} placeholder="例如：智谱 4 Flash" />
              </div>
              <div>
                <label className="form-label">Base URL</label>
                <input className="input" value={form.base_url} onChange={(e) => setForm({ ...form, base_url: e.target.value })} />
              </div>
              <div>
                <label className="form-label">默认模型</label>
                <input className="input" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} list="model-suggestions" />
                <datalist id="model-suggestions">
                  {(selectedProvider?.suggested_models || []).map((model) => (
                    <option key={model} value={model} />
                  ))}
                </datalist>
              </div>
              <div style={{ gridColumn: "1 / -1" }}>
                <label className="form-label">API Key</label>
                <input className="input" value={form.api_key} onChange={(e) => setForm({ ...form, api_key: e.target.value })} placeholder="sk-..." />
              </div>
            </div>

            <div className="switch-row" style={{ marginTop: 18 }}>
              <span>设为默认服务</span>
              <input type="checkbox" checked={form.is_default} onChange={(e) => setForm({ ...form, is_default: e.target.checked })} />
            </div>

            {message ? <div className="status-chip success" style={{ marginTop: 16 }}>{message}</div> : null}
            {error ? <div className="status-chip failed" style={{ marginTop: 16 }}>{error}</div> : null}

            <div className="stack-row" style={{ marginTop: 22 }}>
              <button className="primary-button" onClick={createCredential}>
                保存配置
              </button>
              <button className="secondary-button" onClick={() => router.push("/")}>
                返回上传页
              </button>
            </div>
          </div>
        </div>

        <div className="panel">
          <div className="panel-inner">
            <div className="eyebrow">已保存服务</div>
            <h2 style={{ fontSize: 30, margin: "10px 0 16px" }}>我的翻译服务配置</h2>
            <div className="field-grid">
              {credentials.length ? (
                credentials.map((credential) => (
                  <EditableCredentialCard
                    key={credential.id}
                    credential={credential}
                    providers={catalog}
                    onSave={updateCredential}
                    onDelete={deleteCredential}
                  />
                ))
              ) : (
                <div className="empty-state">还没有保存任何服务配置。</div>
              )}
            </div>
          </div>
        </div>
      </section>
    </AppShell>
  );
}

function EditableCredentialCard({
  credential,
  providers,
  onSave,
  onDelete
}: {
  credential: ProviderCredential;
  providers: ProviderDefinition[];
  onSave: (id: string, body: Record<string, unknown>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const provider = providers.find((item) => item.key === credential.provider_key);
  const [label, setLabel] = useState(credential.label);
  const [baseUrl, setBaseUrl] = useState(credential.base_url);
  const [model, setModel] = useState(credential.model);
  const [apiKey, setApiKey] = useState("");
  const [isDefault, setIsDefault] = useState(credential.is_default);

  return (
    <div className="form-card">
      <div className="section-header">
        <div>
          <strong>{provider?.label || credential.provider_key}</strong>
          <div className="muted" style={{ marginTop: 6 }}>
            {credential.api_key_masked}
          </div>
        </div>
        {credential.is_default ? <span className="soft-chip">默认</span> : null}
      </div>
      <div className="field-grid two" style={{ marginTop: 16 }}>
        <div>
          <label className="form-label">显示名称</label>
          <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} />
        </div>
        <div>
          <label className="form-label">模型</label>
          <input className="input" value={model} onChange={(e) => setModel(e.target.value)} />
        </div>
        <div style={{ gridColumn: "1 / -1" }}>
          <label className="form-label">Base URL</label>
          <input className="input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
        </div>
        <div style={{ gridColumn: "1 / -1" }}>
          <label className="form-label">覆盖 API Key（可留空）</label>
          <input className="input" value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
        </div>
      </div>
      <div className="switch-row" style={{ marginTop: 16 }}>
        <span>设为默认</span>
        <input type="checkbox" checked={isDefault} onChange={(e) => setIsDefault(e.target.checked)} />
      </div>
      <div className="actions-row" style={{ marginTop: 18 }}>
        <button
          className="primary-button"
          onClick={() =>
            onSave(credential.id, {
              label,
              base_url: baseUrl,
              model,
              api_key: apiKey || null,
              is_default: isDefault
            })
          }
        >
          保存修改
        </button>
        <button className="danger-button" onClick={() => onDelete(credential.id)}>
          删除
        </button>
      </div>
    </div>
  );
}
