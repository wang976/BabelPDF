"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";

import { AppShell } from "../../components/app-shell";
import {
  ProviderCredential,
  ProviderDefinition,
  User,
  apiFetch,
  formatDate
} from "../../lib/api";

type ProviderDraft = {
  credentialId?: string;
  provider_key: string;
  provider_label: string;
  label: string;
  base_url: string;
  model: string;
  api_key: string;
  api_key_masked: string;
  enabled: boolean;
  is_default: boolean;
  exists: boolean;
  last_test_status: string;
  last_test_message?: string | null;
  last_tested_at?: string | null;
};

const profileNavItems = [
  { label: "基本设置", sectionId: "basic-settings" },
  { label: "翻译服务", sectionId: "provider-settings" },
  { label: "任务记录", href: "/" }
];

function buildProviderDraft(
  provider: ProviderDefinition,
  credential?: ProviderCredential
): ProviderDraft {
  return {
    credentialId: credential?.id,
    provider_key: provider.key,
    provider_label: provider.label,
    label: credential?.label || provider.label,
    base_url: credential?.base_url || provider.default_base_url,
    model: credential?.model || provider.suggested_models[0] || "",
    api_key: "",
    api_key_masked: credential?.api_key_masked || "",
    enabled: credential?.enabled ?? true,
    is_default: credential?.is_default ?? false,
    exists: Boolean(credential),
    last_test_status: credential?.last_test_status || "untested",
    last_test_message: credential?.last_test_message,
    last_tested_at: credential?.last_tested_at
  };
}

function testStatusLabel(status: string): string {
  switch (status) {
    case "success":
      return "测试通过";
    case "failed":
      return "测试失败";
    default:
      return "未测试";
  }
}

function testStatusClass(status: string): string {
  switch (status) {
    case "success":
      return "status-chip success";
    case "failed":
      return "status-chip failed";
    default:
      return "soft-chip";
  }
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [catalog, setCatalog] = useState<ProviderDefinition[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ProviderDraft>>({});
  const [selectedProviderKey, setSelectedProviderKey] = useState("");
  const [activeNav, setActiveNav] = useState("basic-settings");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [savingKey, setSavingKey] = useState("");
  const [testingKey, setTestingKey] = useState("");
  const [deletingKey, setDeletingKey] = useState("");

  useEffect(() => {
    async function loadPage() {
      try {
        const [me, catalogItems, credentialItems] = await Promise.all([
          apiFetch<User>("/auth/me"),
          apiFetch<ProviderDefinition[]>("/providers/catalog"),
          apiFetch<ProviderCredential[]>("/user/providers")
        ]);
        setUser(me);
        hydrateProviderState(catalogItems, credentialItems);
      } catch {
        router.push("/login");
      }
    }

    void loadPage();
  }, [router]);

  const selectedProvider = useMemo(
    () => catalog.find((item) => item.key === selectedProviderKey) || null,
    [catalog, selectedProviderKey]
  );

  const selectedDraft = selectedProvider ? drafts[selectedProvider.key] : null;
  const enabledCount = Object.values(drafts).filter((item) => item.exists && item.enabled).length;
  const verifiedCount = Object.values(drafts).filter(
    (item) => item.exists && item.enabled && item.last_test_status === "success"
  ).length;

  function hydrateProviderState(
    catalogItems: ProviderDefinition[],
    credentialItems: ProviderCredential[],
    preferredKey?: string
  ) {
    const nextDrafts: Record<string, ProviderDraft> = {};

    for (const provider of catalogItems) {
      const credential = credentialItems.find((item) => item.provider_key === provider.key);
      nextDrafts[provider.key] = buildProviderDraft(provider, credential);
    }

    const fallbackKey =
      preferredKey ||
      credentialItems.find((item) => item.is_default)?.provider_key ||
      credentialItems.find((item) => item.enabled)?.provider_key ||
      catalogItems[0]?.key ||
      "";

    setCatalog(catalogItems);
    setDrafts(nextDrafts);
    setSelectedProviderKey(nextDrafts[fallbackKey] ? fallbackKey : catalogItems[0]?.key || "");
  }

  async function reloadProviders(preferredKey?: string) {
    const [catalogItems, credentialItems] = await Promise.all([
      apiFetch<ProviderDefinition[]>("/providers/catalog"),
      apiFetch<ProviderCredential[]>("/user/providers")
    ]);
    hydrateProviderState(catalogItems, credentialItems, preferredKey || selectedProviderKey);
  }

  function updateDraft(patch: Partial<ProviderDraft>) {
    if (!selectedProvider) {
      return;
    }
    setMessage("");
    setError("");
    setDrafts((current) => {
      const currentDraft = current[selectedProvider.key];
      if (!currentDraft) {
        return current;
      }
      const nextDraft = { ...currentDraft, ...patch };
      if (patch.enabled === false) {
        nextDraft.is_default = false;
      }
      return {
        ...current,
        [selectedProvider.key]: nextDraft
      };
    });
  }

  async function saveCurrentProvider() {
    if (!selectedProvider || !selectedDraft) {
      return;
    }

    const label = selectedDraft.label.trim() || selectedProvider.label;
    const baseUrl = selectedDraft.base_url.trim();
    const model = selectedDraft.model.trim();
    const apiKey = selectedDraft.api_key.trim();

    if (!baseUrl || !model) {
      setError("请填写 Base URL 和模型后再保存");
      return;
    }
    if (!selectedDraft.exists && !apiKey) {
      setError("首次保存该服务时必须填写 API Key");
      return;
    }

    setSavingKey(selectedProvider.key);
    setMessage("");
    setError("");

    try {
      if (selectedDraft.credentialId) {
        await apiFetch<ProviderCredential>(`/user/providers/${selectedDraft.credentialId}`, {
          method: "PUT",
          body: JSON.stringify({
            label,
            base_url: baseUrl,
            model,
            api_key: apiKey || null,
            enabled: selectedDraft.enabled,
            is_default: selectedDraft.enabled && selectedDraft.is_default
          })
        });
      } else {
        await apiFetch<ProviderCredential>("/user/providers", {
          method: "POST",
          body: JSON.stringify({
            provider_key: selectedProvider.key,
            label,
            base_url: baseUrl,
            model,
            api_key: apiKey,
            enabled: selectedDraft.enabled,
            is_default: selectedDraft.enabled && selectedDraft.is_default
          })
        });
      }

      await reloadProviders(selectedProvider.key);
      setMessage(
        selectedDraft.enabled
          ? "配置已保存，可点击测试服务验证是否可用"
          : "配置已保存，当前服务处于关闭状态"
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSavingKey("");
    }
  }

  async function testCurrentProvider() {
    if (!selectedProvider || !selectedDraft?.credentialId) {
      setError("请先保存当前服务配置，再点击测试服务");
      return;
    }

    setTestingKey(selectedProvider.key);
    setMessage("");
    setError("");

    try {
      const result = await apiFetch<ProviderCredential>(
        `/user/providers/${selectedDraft.credentialId}/test`,
        { method: "POST" }
      );
      await reloadProviders(selectedProvider.key);
      if (result.last_test_status === "success") {
        setMessage(result.last_test_message || "服务测试通过");
      } else {
        setError(result.last_test_message || "服务测试失败");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "测试失败");
    } finally {
      setTestingKey("");
    }
  }

  async function deleteCurrentProvider() {
    if (!selectedProvider || !selectedDraft) {
      return;
    }

    if (!selectedDraft.credentialId) {
      setDrafts((current) => ({
        ...current,
        [selectedProvider.key]: buildProviderDraft(selectedProvider)
      }));
      setMessage("已重置当前服务表单");
      setError("");
      return;
    }

    setDeletingKey(selectedProvider.key);
    setMessage("");
    setError("");

    try {
      await apiFetch(`/user/providers/${selectedDraft.credentialId}`, { method: "DELETE" });
      await reloadProviders(selectedProvider.key);
      setMessage("已删除当前服务配置");
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeletingKey("");
    }
  }

  async function logout() {
    await apiFetch("/auth/logout", { method: "POST" });
    router.push("/login");
  }

  function handleNavClick(sectionId: string) {
    setActiveNav(sectionId);
    document.getElementById(sectionId)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <AppShell
      actions={
        <>
          <span className="top-pill">{user?.display_name || "个人中心"}</span>
          <button className="secondary-button" onClick={() => router.push("/")}>
            返回首页
          </button>
          <button className="ghost-link" onClick={logout}>
            退出
          </button>
        </>
      }
    >
      <section className="panel">
        <div className="panel-inner settings-shell">
          <aside className="settings-nav">
            <div className="settings-nav-title">个人中心</div>
            {profileNavItems.map((item) =>
              item.href ? (
                <button
                  key={item.label}
                  className="settings-nav-item"
                  onClick={() => router.push(item.href)}
                >
                  {item.label}
                </button>
              ) : (
                <button
                  key={item.label}
                  className={`settings-nav-item${item.sectionId === activeNav ? " active" : ""}`}
                  onClick={() => handleNavClick(item.sectionId!)}
                >
                  {item.label}
                </button>
              )
            )}
          </aside>

          <div className="settings-content">
            <section id="basic-settings" className="settings-section">
              <div className="settings-header">
                <div>
                  <div className="eyebrow">基本设置</div>
                  <h1 className="settings-title">个人中心与翻译服务管理</h1>
                  <p className="subcopy">
                    个人中心改为左侧导航 + 右侧设置面板。翻译服务支持列表开关、单项保存和单独测试，
                    即使测试失败也可以先保存，创建 PDF 任务前会再次校验。
                  </p>
                </div>
              </div>

              <div className="account-card">
                <div>
                  <div className="account-email">{user?.email || "正在加载账户信息"}</div>
                  <div className="muted" style={{ marginTop: 8 }}>
                    注册时间：{formatDate(user?.created_at)}
                  </div>
                </div>
                <div className="account-actions">
                  <div className="stat-pill">
                    已启用 <strong>{enabledCount}</strong>
                  </div>
                  <div className="stat-pill">
                    已验证 <strong>{verifiedCount}</strong>
                  </div>
                </div>
              </div>
            </section>

            <section id="provider-settings" className="settings-section">
              <div className="settings-header">
                <div>
                  <div className="eyebrow">翻译服务</div>
                  <h2 className="settings-subtitle">列表启用、逐项编辑、点此测试服务</h2>
                </div>
                <button
                  className="link-button"
                  onClick={testCurrentProvider}
                  disabled={!selectedDraft || testingKey === selectedProviderKey}
                >
                  {testingKey === selectedProviderKey ? "测试中..." : "点此测试服务"}
                </button>
              </div>

              {message ? <div className="status-chip success" style={{ marginBottom: 14 }}>{message}</div> : null}
              {error ? <div className="status-chip failed" style={{ marginBottom: 14 }}>{error}</div> : null}

              <div className="provider-manager-grid">
                <div className="provider-list-card">
                  {catalog.map((provider) => {
                    const draft = drafts[provider.key];
                    const isSelected = provider.key === selectedProviderKey;

                    return (
                      <button
                        key={provider.key}
                        type="button"
                        className={`provider-list-item${isSelected ? " active" : ""}`}
                        onClick={() => setSelectedProviderKey(provider.key)}
                      >
                        <div>
                          <div className="provider-list-name">
                            {provider.label}
                            {draft?.is_default ? <span className="soft-chip">默认</span> : null}
                          </div>
                          <div className="provider-list-desc">{provider.description}</div>
                        </div>
                        <div className="provider-list-meta">
                          <span className={testStatusClass(draft?.last_test_status || "untested")}>
                            {testStatusLabel(draft?.last_test_status || "untested")}
                          </span>
                          <ToggleSwitch
                            checked={Boolean(draft?.enabled)}
                            onChange={(checked) => {
                              setSelectedProviderKey(provider.key);
                              setMessage("");
                              setError("");
                              setDrafts((current) => {
                                const currentDraft = current[provider.key];
                                if (!currentDraft) {
                                  return current;
                                }
                                return {
                                  ...current,
                                  [provider.key]: {
                                    ...currentDraft,
                                    enabled: checked,
                                    is_default: checked ? currentDraft.is_default : false
                                  }
                                };
                              });
                            }}
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="provider-detail-card">
                  {selectedProvider && selectedDraft ? (
                    <>
                      <div className="provider-detail-header">
                        <div>
                          <h3 style={{ fontSize: 28, margin: 0 }}>{selectedProvider.label}</h3>
                          <p className="subcopy" style={{ marginTop: 10 }}>
                            {selectedProvider.description}
                          </p>
                        </div>
                        <span className={testStatusClass(selectedDraft.last_test_status)}>
                          {testStatusLabel(selectedDraft.last_test_status)}
                        </span>
                      </div>

                      <div className="provider-tip">
                        {selectedDraft.last_test_message || "保存后可点击“点此测试服务”验证当前接口是否可用。"}
                        {selectedDraft.last_tested_at ? (
                          <span className="muted">最近测试：{formatDate(selectedDraft.last_tested_at)}</span>
                        ) : null}
                      </div>

                      <div className="field-grid two" style={{ marginTop: 20 }}>
                        <div>
                          <label className="form-label">自定义翻译服务名称</label>
                          <input
                            className="input"
                            value={selectedDraft.label}
                            onChange={(event) => updateDraft({ label: event.target.value })}
                            placeholder={`例如：${selectedProvider.label}`}
                          />
                        </div>
                        <div>
                          <label className="form-label">默认模型</label>
                          <input
                            className="input"
                            value={selectedDraft.model}
                            onChange={(event) => updateDraft({ model: event.target.value })}
                            list={`model-suggestions-${selectedProvider.key}`}
                          />
                          <datalist id={`model-suggestions-${selectedProvider.key}`}>
                            {selectedProvider.suggested_models.map((model) => (
                              <option key={model} value={model} />
                            ))}
                          </datalist>
                        </div>
                        <div style={{ gridColumn: "1 / -1" }}>
                          <label className="form-label">Base URL</label>
                          <input
                            className="input"
                            value={selectedDraft.base_url}
                            onChange={(event) => updateDraft({ base_url: event.target.value })}
                            disabled={!selectedProvider.allow_custom_base_url}
                          />
                        </div>
                        <div style={{ gridColumn: "1 / -1" }}>
                          <label className="form-label">API Key</label>
                          <input
                            className="input"
                            value={selectedDraft.api_key}
                            onChange={(event) => updateDraft({ api_key: event.target.value })}
                            placeholder={selectedDraft.api_key_masked || "sk-..."}
                          />
                          {selectedDraft.api_key_masked ? (
                            <div className="muted" style={{ marginTop: 8 }}>
                              当前密钥状态：{selectedDraft.api_key_masked}
                            </div>
                          ) : null}
                        </div>
                      </div>

                      <div className="provider-switch-row">
                        <div className="provider-switch-item">
                          <div>
                            <div className="form-label" style={{ marginBottom: 4 }}>
                              启用当前服务
                            </div>
                            <div className="muted">关闭后不会出现在 PDF 翻译服务列表中。</div>
                          </div>
                          <ToggleSwitch
                            checked={selectedDraft.enabled}
                            onChange={(checked) => updateDraft({ enabled: checked })}
                          />
                        </div>
                        <div className="provider-switch-item">
                          <div>
                            <div className="form-label" style={{ marginBottom: 4 }}>
                              设为默认服务
                            </div>
                            <div className="muted">首页上传后会优先选中默认服务。</div>
                          </div>
                          <ToggleSwitch
                            checked={selectedDraft.enabled && selectedDraft.is_default}
                            disabled={!selectedDraft.enabled}
                            onChange={(checked) => updateDraft({ is_default: checked })}
                          />
                        </div>
                      </div>

                      <div className="actions-row" style={{ marginTop: 22 }}>
                        <button
                          className="primary-button"
                          onClick={saveCurrentProvider}
                          disabled={savingKey === selectedProvider.key}
                        >
                          {savingKey === selectedProvider.key ? "保存中..." : "保存配置"}
                        </button>
                        <button
                          className="secondary-button"
                          onClick={testCurrentProvider}
                          disabled={testingKey === selectedProvider.key}
                        >
                          {testingKey === selectedProvider.key ? "测试中..." : "点此测试服务"}
                        </button>
                        <button
                          className="danger-button"
                          onClick={deleteCurrentProvider}
                          disabled={deletingKey === selectedProvider.key}
                        >
                          {selectedDraft.exists ? "删除配置" : "重置表单"}
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="empty-state">请选择左侧服务商开始配置。</div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </div>
      </section>
    </AppShell>
  );
}

function ToggleSwitch({
  checked,
  disabled = false,
  onChange
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      className={`toggle-switch${checked ? " active" : ""}`}
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        if (!disabled) {
          onChange(!checked);
        }
      }}
    >
      <span className="toggle-switch-thumb" />
    </button>
  );
}
