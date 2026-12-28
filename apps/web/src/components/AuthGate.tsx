import React, { useState } from "react";
import { LazyMotion, domAnimation, m } from "motion/react";
import { supabase } from "../lib/supabase";
import { NoctaraMoth, NoctaraMothSprite } from "./NoctaraMoth";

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
    <LazyMotion features={domAnimation}>
      <NoctaraMothSprite />
      <div className="noctara-atmosphere" aria-hidden="true">
        <div className="noctara-stardust" />
      </div>

      <main className="auth-split">
        {/* Left: Mystic Nocturne Moth Sanctuary Stage */}
        <m.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          style={{ display: "flex", flexDirection: "column", gap: 18 }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 18 }}>
            <NoctaraMoth mood={loading ? "curious" : error ? "oops" : "logo"} size={112} title="Logo NOCTARA" />
            <div>
              <div className="brand-wordmark" style={{ fontSize: "2.35rem" }}>
                NOCTARA
              </div>
              <p style={{ margin: "4px 0 0", color: "var(--accent-mint)", fontSize: "0.96rem" }}>
                Mỗi thước phim, một chòm ký ức.
              </p>
            </div>
          </div>

          <h1 className="font-display" style={{ margin: 0, fontSize: "2.2rem", lineHeight: 1.25 }}>
            Lưu một chạm, đánh thức cả vũ trụ điện ảnh của riêng bạn.
          </h1>
          <p style={{ margin: 0, color: "var(--text-secondary)", maxWidth: 520 }}>
            Dành cho người mê phim nhưng cực kỳ lười sắp xếp: chỉ cần dán tên phim hoặc viết một câu cảm nhận,
            NOCTARA tự động gom thư mục, nối dây ký ức và gợi ý phim cho tối nay — bạn luôn giữ toàn quyền chỉnh sửa.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: 12 }}>
            {[
              { label: "Lưu không ma sát", desc: "1 chạm hoặc dán cả danh sách, không ép ngày/điểm." },
              { label: "Bản đồ 2 cấp", desc: "Tự gom nhóm thông minh, giữ nguyên mọi sửa tay." },
              { label: "Gợi ý có lý do", desc: "Trích dẫn từ chính nhật ký & cảm xúc của bạn." },
            ].map((item) => (
              <div
                key={item.label}
                style={{
                  background: "var(--bg-glass)",
                  border: "1px solid var(--border-subtle)",
                  borderRadius: "var(--radius-md)",
                  padding: "12px 14px",
                }}
              >
                <div style={{ fontWeight: 700, color: "var(--accent-lavender)", fontSize: "0.9rem" }}>
                  {item.label}
                </div>
                <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)", marginTop: 4 }}>{item.desc}</div>
              </div>
            ))}
          </div>
        </m.section>

        {/* Right: Luminous Glass Auth Card */}
        <m.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="modal-panel"
          style={{ maxWidth: 440, margin: "0 auto" }}
          aria-labelledby="auth-title"
        >
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h2 id="auth-title" style={{ margin: 0, fontSize: "1.3rem" }}>
              {mode === "signin" ? "Mở đài quan sát của bạn" : "Tạo tài khoản NOCTARA"}
            </h2>
            <NoctaraMoth mood={loading ? "curious" : error ? "oops" : "idle"} size={44} />
          </div>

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
                  border: "1px solid var(--border-control)",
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
              {loading ? "Đang mở cổng..." : mode === "signin" ? "Đăng nhập" : "Đăng ký tài khoản"}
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
        </m.section>
      </main>
    </LazyMotion>
  );
};
