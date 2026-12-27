import React, { useState } from "react";
import { supabase } from "../lib/supabase";

export const AuthGate: React.FC = () => {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password });
        if (err) throw err;
      } else {
        const apiBase = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000";
        const regRes = await fetch(`${apiBase}/api/auth/register`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim(), password }),
        });
        if (!regRes.ok) {
          const errData = await regRes.json().catch(() => ({}));
          throw new Error(errData.detail || "Không thể đăng ký tài khoản lúc này");
        }
        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (signInErr) throw signInErr;
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không thể đăng nhập lúc này");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 24,
        background: "radial-gradient(circle at top, #1f121b 0%, var(--bg-base) 65%)",
      }}
    >
      <section className="modal-panel" style={{ maxWidth: 440 }} aria-labelledby="auth-title">
        <div className="brand-title" style={{ fontSize: "1.4rem" }}>
          <span className="brand-dot" aria-hidden="true" />
          CineCanvas
        </div>
        <h1 id="auth-title" style={{ margin: "4px 0 0", fontSize: "1.3rem" }}>
          {mode === "signin" ? "Đăng nhập thư viện phim của bạn" : "Tạo tài khoản mới"}
        </h1>
        <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.92rem" }}>
          Lưu phim 1 chạm, AI tự gom thư mục &amp; dựng bản đồ cảm xúc, bạn toàn quyền chỉnh sửa.
        </p>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Email</span>
            <input
              type="email"
              required
              className="text-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ban@example.com"
              autoComplete="email"
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Mật khẩu</span>
            <input
              type="password"
              required
              minLength={6}
              className="text-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Ít nhất 6 ký tự"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
            />
          </label>

          {error && (
            <div
              role="alert"
              style={{
                background: "var(--danger-bg)",
                color: "var(--danger-fg)",
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.88rem",
              }}
            >
              {error}
            </div>
          )}
          {notice && (
            <div
              role="status"
              style={{
                background: "var(--badge-pos-bg)",
                color: "var(--badge-pos-fg)",
                padding: "10px 12px",
                borderRadius: "var(--radius-sm)",
                fontSize: "0.88rem",
              }}
            >
              {notice}
            </div>
          )}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? "Đang xử lý..." : mode === "signin" ? "Đăng nhập" : "Đăng ký tài khoản"}
          </button>
        </form>

        <button
          type="button"
          className="btn-ghost"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError(null);
            setNotice(null);
          }}
        >
          {mode === "signin" ? "Chưa có tài khoản? Đăng ký ngay" : "Đã có tài khoản? Quay lại đăng nhập"}
        </button>
      </section>
    </main>
  );
};
