"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

import { AppShell } from "../../components/app-shell";
import { User, apiFetch } from "../../lib/api";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError("");
    try {
      const path = mode === "login" ? "/auth/login" : "/auth/register";
      const payload =
        mode === "login"
          ? { email, password }
          : { email, password, display_name: displayName };
      await apiFetch<User>(path, {
        method: "POST",
        body: JSON.stringify(payload)
      });
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "提交失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <AppShell
      actions={
        <button className="top-pill" onClick={() => setMode(mode === "login" ? "register" : "login")}>
          {mode === "login" ? "注册账号" : "返回登录"}
        </button>
      }
    >
      <div className="panel auth-card">
        <div className="panel-inner">
          <div className="eyebrow">{mode === "login" ? "欢迎回来" : "创建账号"}</div>
          <h1 style={{ margin: "12px 0", fontSize: 38 }}>
            {mode === "login" ? "登录后继续翻译 PDF" : "先创建你的个人中心"}
          </h1>
          <p className="subcopy">
            右上角个人中心可维护 OpenAI、Gemini、Kimi、DeepSeek、千问、豆包等翻译模型配置。
          </p>

          <form onSubmit={handleSubmit} className="field-grid" style={{ marginTop: 20 }}>
            {mode === "register" ? (
              <div>
                <label className="form-label">昵称</label>
                <input className="input" value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
              </div>
            ) : null}
            <div>
              <label className="form-label">邮箱</label>
              <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="form-label">密码</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
            {error ? <div className="status-chip failed">{error}</div> : null}
            <button className="primary-button" disabled={loading}>
              {loading ? "提交中..." : mode === "login" ? "立即登录" : "创建账号"}
            </button>
          </form>
        </div>
      </div>
    </AppShell>
  );
}
