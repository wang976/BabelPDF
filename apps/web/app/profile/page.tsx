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
  { label: "翻译服务", sectionId: "provider-settings" }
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

function ProviderIcon({ provider }: { provider: ProviderDefinition }) {
  const className = `provider-icon provider-icon-${provider.key}`;

  if (provider.key === "openai") {
    return (
      <span className={className} aria-hidden="true">
        <svg viewBox="0 0 32 32" focusable="false">
          <circle cx="16" cy="7.5" r="4.5" />
          <circle cx="23.4" cy="11.8" r="4.5" />
          <circle cx="23.4" cy="20.2" r="4.5" />
          <circle cx="16" cy="24.5" r="4.5" />
          <circle cx="8.6" cy="20.2" r="4.5" />
          <circle cx="8.6" cy="11.8" r="4.5" />
          <circle className="provider-icon-cutout" cx="16" cy="16" r="7.2" />
        </svg>
      </span>
    );
  }

  if (provider.key === "gemini") {
    return (
      <span className={className} aria-hidden="true">
        <svg viewBox="0 0 32 32" focusable="false">
          <path d="M16 3.5l3.1 8.4 8.4 3.1-8.4 3.1-3.1 8.4-3.1-8.4-8.4-3.1 8.4-3.1L16 3.5z" />
          <path d="M23.7 3.8l1.1 3 3 1.1-3 1.1-1.1 3-1.1-3-3-1.1 3-1.1 1.1-3z" />
        </svg>
      </span>
    );
  }

  if (provider.key === "kimi") {
    return (
      <span className={className} aria-hidden="true">
        <svg viewBox="0 0 32 32" focusable="false">
          <path d="M20.8 4.8a11.4 11.4 0 1 0 0 22.4 9.1 9.1 0 1 1 0-22.4z" />
          <circle cx="21.5" cy="10.4" r="2.1" />
        </svg>
      </span>
    );
  }

  if (provider.key === "deepseek") {
    return (
      <span className={className} aria-hidden="true">
        <svg viewBox="0 0 32 32" focusable="false">
          <path d="M6 17.5c4.8-7 13.6-7 20 0-5.7 6.7-14.3 6.7-20 0z" />
          <circle className="provider-icon-cutout" cx="16" cy="17.5" r="4" />
          <circle cx="16" cy="17.5" r="1.8" />
        </svg>
      </span>
    );
  }

  if (provider.key === "qwen") {
    return (
      <span className={className} aria-hidden="true">
        <svg viewBox="0 0 32 32" focusable="false">
          <path d="M16 4l10 5.8v11.6L16 27 6 21.4V9.8L16 4z" />
          <path className="provider-icon-cutout" d="M16 9.5l5.2 3v6L16 21.5l-5.2-3v-6L16 9.5z" />
          <circle cx="16" cy="15.5" r="2.3" />
        </svg>
      </span>
    );
  }

  if (provider.key === "doubao") {
    return (
      <span className={className} aria-hidden="true">
        <svg viewBox="0 0 32 32" focusable="false">
          <path d="M10.3 8.3c4.2-4.2 11.1-3 14 1.7 3 4.8.8 11.8-4.8 14.8-5.7 3.1-12.1.7-14-4.4-1.7-4.6.7-8.1 4.8-12.1z" />
          <path className="provider-icon-cutout" d="M11.2 14.2c1.6-2 4.4-2.4 6.6-1 2.7 1.7 2.8 5.7.2 7.6-2.4 1.8-6.3 1.2-7.7-1.4-.9-1.7-.6-3.5.9-5.2z" />
        </svg>
      </span>
    );
  }

  if (provider.key === "glm") {
    return (
      <span className={className} aria-hidden="true">
        <svg viewBox="0 0 32 32" focusable="false">
          <path d="M16 4l10 5.6v12.8L16 28 6 22.4V9.6L16 4z" />
          <path className="provider-icon-cutout" d="M16 8.5l6.1 3.4v8.2L16 23.5l-6.1-3.4v-8.2L16 8.5z" />
          <path d="M16 10.5l4.2 2.4v6.2L16 21.5l-4.2-2.4v-6.2l4.2-2.4z" />
        </svg>
      </span>
    );
  }

  if (provider.key === "custom") {
    return (
      <span className={className} aria-hidden="true">
        <svg viewBox="0 0 32 32" focusable="false">
          <path d="M16 6v20M6 16h20" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </span>
    );
  }

  return (
    <span className={className} aria-hidden="true">
      <svg viewBox="0 0 32 32" focusable="false">
        <circle cx="16" cy="16" r="11" />
        <path d="M10 16h12M16 10v12" fill="none" stroke="var(--provider-icon-bg)" strokeWidth="3" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export default function ProfilePage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [catalog, setCatalog] = useState<ProviderDefinition[]>([]);
  const [drafts, setDrafts] = useState<Record<string, ProviderDraft>>({});
  const [customModelKeys, setCustomModelKeys] = useState<Record<string, boolean>>({});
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
  const useCustomModel =
    Boolean(selectedProvider && selectedDraft) &&
    (customModelKeys[selectedProviderKey] ??
      !selectedProvider!.suggested_models.includes(selectedDraft!.model));

  function hydrateProviderState(
    catalogItems: ProviderDefinition[],
    credentialItems: ProviderCredential[],
    preferredKey?: string
  ) {
    const nextDrafts: Record<string, ProviderDraft> = {};
    const nextCustomModelKeys: Record<string, boolean> = {};

    for (const provider of catalogItems) {
      const credential = credentialItems.find((item) => item.provider_key === provider.key);
      const draft = buildProviderDraft(provider, credential);
      nextDrafts[provider.key] = draft;
      nextCustomModelKeys[provider.key] = Boolean(
        draft.model && !provider.suggested_models.includes(draft.model)
      );
    }

    const fallbackKey =
      preferredKey ||
      credentialItems.find((item) => item.is_default)?.provider_key ||
      credentialItems.find((item) => item.enabled)?.provider_key ||
      catalogItems[0]?.key ||
      "";

    setCatalog(catalogItems);
    setDrafts(nextDrafts);
    setCustomModelKeys(nextCustomModelKeys);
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
  }

  function selectProvider(providerKey: string) {
    setSelectedProviderKey(providerKey);
    setMessage("");
    setError("");
  }

  return (
    <AppShell
      showNav={false}
      actions={
        <>
          <button className="top-pill" onClick={() => router.push("/")}>
            翻译文档
          </button>
          <button className="ghost-link" onClick={logout}>
            退出
          </button>
        </>
      }
    >
      <main className="settings-layout">
        <aside className="settings-nav" aria-label="个人中心导航">
          {profileNavItems.map((item) => (
            <button
              key={item.sectionId}
              className={`settings-nav-item${item.sectionId === activeNav ? " active" : ""}`}
              onClick={() => handleNavClick(item.sectionId)}
            >
              {item.label}
            </button>
          ))}
        </aside>

        <div className="settings-content">
          {activeNav === "basic-settings" ? (
            <section id="basic-settings" className="settings-section">
              <h1 className="settings-title">当前账户</h1>
              <div className="account-card">
                <div>
                  <div className="account-email">{user?.email || "正在加载账户信息"}</div>
                  <div className="account-meta">当前套餐：免费</div>
                  <div className="account-meta">注册时间：{formatDate(user?.created_at)}</div>
                </div>
                <div className="account-actions">
                  <span>管理账户</span>
                  <button type="button" className="link-button" onClick={logout}>退出</button>
                </div>
              </div>
            </section>
          ) : null}

          {activeNav === "provider-settings" ? (
          <section id="provider-settings" className="settings-section">
            <div className="section-header">
              <div>
                <h2 className="settings-title">翻译服务列表</h2>
                <p className="settings-description">
                  您可以在下列翻译服务中，选择显示您常用的，隐藏您不需要的
                </p>
              </div>
            </div>

            <div className="provider-manager-grid">
              <div className="provider-list-card">
                <div className="provider-group-title">服务商</div>
                {catalog.map((provider) => {
                  const draft = drafts[provider.key];
                  const isSelected = provider.key === selectedProviderKey;

                  return (
                    <button
                      key={provider.key}
                      type="button"
                      className={`provider-list-item${isSelected ? " active" : ""}`}
                      onClick={() => selectProvider(provider.key)}
                    >
                      <div>
                        <div className="provider-list-name">
                          <ProviderIcon provider={provider} />
                          <span>{provider.label}</span>
                          {draft?.is_default ? <span className="soft-chip">默认</span> : null}
                        </div>
                        <div className="provider-list-desc">{provider.description}</div>
                      </div>
                      <div className="provider-list-meta">
                        <ToggleSwitch
                          checked={Boolean(draft?.enabled)}
                          onChange={(checked) => {
                            selectProvider(provider.key);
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
                        <div className="provider-title-row">
                          <ProviderIcon provider={selectedProvider} />
                          <h3 className="provider-detail-title">{selectedProvider.label}</h3>
                        </div>
                        <div className="provider-detail-desc">
                          {selectedProvider.description}，需要填写密钥后才可用。
                        </div>
                      </div>
                      <div className="test-action">
                        {selectedDraft.last_test_status === "success" ? (
                          <span className="test-icon success">✓</span>
                        ) : selectedDraft.last_test_status === "failed" ? (
                          <span className="test-icon failed">!</span>
                        ) : null}
                        <button
                          className="link-button"
                          onClick={testCurrentProvider}
                          disabled={testingKey === selectedProviderKey}
                        >
                          {testingKey === selectedProviderKey ? "测试中..." : "点此测试服务"}
                        </button>
                      </div>
                    </div>

                    {message ? <div className="provider-success">{message}</div> : null}
                    {error ? <div className="provider-error">{error}</div> : null}
                    {!message && !error && selectedDraft.last_test_message ? (
                      <div className={selectedDraft.last_test_status === "failed" ? "provider-error" : "provider-success"}>
                        {selectedDraft.last_test_message}
                      </div>
                    ) : null}

                    <div className="field-grid">
                      <div>
                        <label className="form-label">APIKEY:</label>
                        <input
                          className="input"
                          value={selectedDraft.api_key}
                          onChange={(event) => updateDraft({ api_key: event.target.value })}
                          placeholder={selectedDraft.api_key_masked || "请输入 API Key"}
                        />
                        {selectedDraft.api_key_masked ? (
                          <div className="form-help">当前密钥状态：{selectedDraft.api_key_masked}</div>
                        ) : null}
                      </div>

                      <label className="stack-row" style={{ gap: 10 }}>
                        <input type="checkbox" disabled />
                        <span className="form-label" style={{ marginBottom: 0 }}>显示密码</span>
                      </label>

                      <div>
                        <label className="form-label">自定义翻译服务名称:</label>
                        <input
                          className="input"
                          value={selectedDraft.label}
                          onChange={(event) => updateDraft({ label: event.target.value })}
                          placeholder={`例如：${selectedProvider.label}`}
                        />
                      </div>

                      <div>
                        <label className="form-label">Base URL:</label>
                        <input
                          className="input"
                          value={selectedDraft.base_url}
                          onChange={(event) => updateDraft({ base_url: event.target.value })}
                          disabled={!selectedProvider.allow_custom_base_url}
                        />
                      </div>

                      <div>
                        <label className="form-label">模型:</label>
                        {useCustomModel ? (
                          <input
                            className="input"
                            value={selectedDraft.model}
                            onChange={(event) => updateDraft({ model: event.target.value })}
                            placeholder="输入自定义模型名称"
                          />
                        ) : (
                          <select
                            className="select"
                            value={selectedDraft.model}
                            onChange={(event) => updateDraft({ model: event.target.value })}
                          >
                            {selectedProvider.suggested_models.map((model) => (
                              <option key={model} value={model}>
                                {model}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>

                      <label className="stack-row" style={{ gap: 10 }}>
                        <input
                          type="checkbox"
                          checked={useCustomModel}
                          onChange={(event) => {
                            const checked = event.target.checked;
                            setCustomModelKeys((current) => ({
                              ...current,
                              [selectedProvider.key]: checked
                            }));
                            if (!checked && selectedProvider.suggested_models[0]) {
                              updateDraft({ model: selectedProvider.suggested_models[0] });
                            }
                            if (checked && selectedProvider.suggested_models.includes(selectedDraft.model)) {
                              updateDraft({ model: "" });
                            }
                          }}
                        />
                        <span className="form-label" style={{ marginBottom: 0 }}>
                          输入自定义模型名称
                        </span>
                      </label>

                      <div className="provider-switch-row">
                        <div className="provider-switch-item">
                          <div>
                            <div className="form-label" style={{ marginBottom: 4 }}>启用当前服务</div>
                            <div className="form-help">关闭后不会出现在 PDF 翻译服务列表中。</div>
                          </div>
                          <ToggleSwitch
                            checked={selectedDraft.enabled}
                            onChange={(checked) => updateDraft({ enabled: checked })}
                          />
                        </div>
                        <div className="provider-switch-item">
                          <div>
                            <div className="form-label" style={{ marginBottom: 4 }}>设为默认服务</div>
                            <div className="form-help">首页上传后会优先选中默认服务。</div>
                          </div>
                          <ToggleSwitch
                            checked={selectedDraft.enabled && selectedDraft.is_default}
                            disabled={!selectedDraft.enabled}
                            onChange={(checked) => updateDraft({ is_default: checked })}
                          />
                        </div>
                      </div>

                      <div className="actions-row">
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
                        <span className={testStatusClass(selectedDraft.last_test_status)}>
                          {testStatusLabel(selectedDraft.last_test_status)}
                        </span>
                        {selectedDraft.last_tested_at ? (
                          <span className="muted">最近测试：{formatDate(selectedDraft.last_tested_at)}</span>
                        ) : null}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="empty-state">请选择左侧服务商开始配置。</div>
                )}
              </div>
            </div>
          </section>
          ) : null}
        </div>
      </main>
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
