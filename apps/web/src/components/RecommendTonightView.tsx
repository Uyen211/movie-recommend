import React, { useState } from "react";
import { apiRequest, Folder, RecommendationPick } from "../lib/api";
import { NoctaraMoth } from "./NoctaraMoth";

interface RecommendTonightViewProps {
  token: string;
  folders: Folder[];
  initialFolderId?: string | null;
  onCaptured: (msg: string) => void;
}

const GENRE_CHIPS = [
  { id: 18, label: "Chính kịch" },
  { id: 53, label: "Giật gân" },
  { id: 9648, label: "Trinh thám / Bí ẩn" },
  { id: 10749, label: "Tình cảm" },
  { id: 878, label: "Khoa học viễn tưởng" },
  { id: 35, label: "Hài" },
  { id: 16, label: "Hoạt hình" },
];

export const RecommendTonightView: React.FC<RecommendTonightViewProps> = ({
  token,
  folders,
  initialFolderId,
  onCaptured,
}) => {
  const [contextScope, setContextScope] = useState<"folder" | "library" | "query_only">(
    initialFolderId ? "folder" : "library"
  );
  const [candidateScope, setCandidateScope] = useState<"watchlist" | "discover_unseen">("discover_unseen");
  const [folderId, setFolderId] = useState<string>(initialFolderId || folders[0]?.id || "");
  const [selectedGenres, setSelectedGenres] = useState<number[]>([]);
  const [maxRuntime, setMaxRuntime] = useState<string>("");
  const [countryIso, setCountryIso] = useState<string>("");
  const [queryText, setQueryText] = useState("");
  const [isComposing, setIsComposing] = useState(false);

  const [loading, setLoading] = useState(false);
  const [picks, setPicks] = useState<RecommendationPick[]>([]);
  const [modelUsed, setModelUsed] = useState<string | null>(null);
  const [messageVi, setMessageVi] = useState<string | null>(null);
  const [dismissedIds, setDismissedIds] = useState<number[]>(() => {
    try {
      const raw = sessionStorage.getItem("cinecanvas:dismissed_tonight");
      return raw ? (JSON.parse(raw) as number[]) : [];
    } catch {
      return [];
    }
  });
  const [savingId, setSavingId] = useState<number | null>(null);

  const dismissTonight = (tmdbId: number) => {
    setDismissedIds((prev) => {
      const next = prev.includes(tmdbId) ? prev : [...prev, tmdbId];
      try {
        sessionStorage.setItem("cinecanvas:dismissed_tonight", JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const toggleGenre = (id: number) => {
    setSelectedGenres((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const fetchRecs = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isComposing) return;
    setLoading(true);
    setMessageVi(null);
    try {
      const res = await apiRequest<{
        picks: RecommendationPick[];
        model_used: string;
        message_vi: string | null;
      }>("/api/ai/recommendations", token, {
        method: "POST",
        body: JSON.stringify({
          context_scope: contextScope,
          candidate_scope: candidateScope,
          folder_id: contextScope === "folder" && folderId ? folderId : null,
          query_text: queryText,
          genre_ids: selectedGenres,
          country_iso: countryIso || null,
          max_runtime: maxRuntime ? Number(maxRuntime) : null,
          exclude_tmdb_ids: dismissedIds,
          limit: 3,
        }),
      });
      setPicks(res.picks);
      setModelUsed(res.model_used);
      setMessageVi(res.message_vi);
    } catch (err) {
      setMessageVi(`Không thể lấy gợi ý lúc này: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  };

  const saveToWatchlist = async (pick: RecommendationPick) => {
    setSavingId(pick.tmdb_id);
    try {
      await apiRequest("/api/movies/capture", token, {
        method: "POST",
        body: JSON.stringify({ tmdb_id: pick.tmdb_id, status: "watchlist" }),
      });
      onCaptured(`Đã lưu "${pick.title_vi}" vào Muốn xem!`);
    } finally {
      setSavingId(null);
    }
  };

  const visiblePicks = picks.filter((p) => !dismissedIds.includes(p.tmdb_id));
  const spotlight = visiblePicks[0];
  const alternatives = visiblePicks.slice(1);
  const oracleMood = loading ? "curious" : messageVi ? "oops" : spotlight ? "sparkle" : "idle";

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="spotlight-banner" style={{ marginBottom: 0 }}>
        <div>
          <h1 className="font-display" style={{ margin: "0 0 4px", fontSize: "1.8rem" }}>
            Tối nay xem gì?
          </h1>
          <p style={{ margin: 0, color: "var(--text-secondary)" }}>
            Đài chiêm tinh điện ảnh kết hợp gu phim, nhật ký cảm xúc và điều bạn muốn xem (hoặc tránh) ngay lúc này.
          </p>
        </div>
        <NoctaraMoth mood={oracleMood} size={72} title="Bướm Đêm Gợi Ý" />
      </div>

      <form
        onSubmit={fetchRecs}
        style={{
          background: "var(--bg-surface)",
          border: "1px solid var(--border-subtle)",
          borderRadius: "var(--radius-lg)",
          padding: 20,
          display: "flex",
          flexDirection: "column",
          gap: 14,
        }}
      >
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <select
            className="text-input"
            value={candidateScope}
            onChange={(e) => setCandidateScope(e.target.value as "watchlist" | "discover_unseen")}
            aria-label="Nguồn ứng viên"
          >
            <option value="discover_unseen">Khám phá phim mới (loại phim đã xem)</option>
            <option value="watchlist">Chọn trong danh sách Muốn xem</option>
          </select>

          <select
            className="text-input"
            value={contextScope}
            onChange={(e) => setContextScope(e.target.value as "folder" | "library" | "query_only")}
            aria-label="Ngữ cảnh gu phim"
          >
            <option value="library">Dựa trên toàn thư viện &amp; nhật ký</option>
            <option value="folder" disabled={folders.length === 0}>
              Dựa trên 1 thư mục cụ thể
            </option>
            <option value="query_only">Chỉ dựa trên mô tả tối nay</option>
          </select>

          {contextScope === "folder" && folders.length > 0 && (
            <select
              className="text-input"
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              aria-label="Chọn thư mục ngữ cảnh"
            >
              {folders.map((f) => (
                <option key={f.id} value={f.id}>
                  Thư mục: {f.name}
                </option>
              ))}
            </select>
          )}

          <select
            className="text-input"
            value={maxRuntime}
            onChange={(e) => setMaxRuntime(e.target.value)}
            aria-label="Thời lượng tối đa"
          >
            <option value="">Mọi thời lượng</option>
            <option value="100">Dưới 100 phút</option>
            <option value="120">Dưới 120 phút</option>
            <option value="150">Dưới 150 phút</option>
          </select>

          <select
            className="text-input"
            value={countryIso}
            onChange={(e) => setCountryIso(e.target.value)}
            aria-label="Quốc gia"
          >
            <option value="">Mọi quốc gia</option>
            <option value="KR">Hàn Quốc</option>
            <option value="JP">Nhật Bản</option>
            <option value="HK">Hồng Kông</option>
            <option value="US">Mỹ</option>
            <option value="VN">Việt Nam</option>
            <option value="FR">Pháp</option>
          </select>
        </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {GENRE_CHIPS.map((g) => {
            const active = selectedGenres.includes(g.id);
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={active}
                className={active ? "btn-primary" : "btn-secondary"}
                style={{ minHeight: 32, padding: "4px 12px", fontSize: "0.85rem" }}
                onClick={() => toggleGenre(g.id)}
              >
                {g.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <input
            type="text"
            className="text-input"
            style={{ flex: "1 1 320px" }}
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            placeholder="Tối nay bạn muốn xem gì, hoặc muốn tránh điều gì? (VD: trinh thám nhịp nhanh, tránh kết buồn)"
          />
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? "Đang tìm phim hợp gu..." : "Gợi ý cho tối nay"}
          </button>
        </div>
      </form>

      {messageVi && (
        <div role="status" style={{ background: "var(--bg-elevated)", padding: 14, borderRadius: "var(--radius-md)" }}>
          {messageVi}
        </div>
      )}

      {/* Netflix Spotlight #1 Pick */}
      {spotlight && (
        <article
          style={{
            display: "flex",
            gap: 20,
            flexWrap: "wrap",
            background: "linear-gradient(125deg, #21121c 0%, var(--bg-surface) 60%)",
            border: "1px solid var(--accent-primary)",
            borderRadius: "var(--radius-lg)",
            padding: 20,
          }}
        >
          {spotlight.poster_url && (
            <img
              src={spotlight.poster_url}
              alt={spotlight.title_vi}
              style={{ width: 150, height: 225, objectFit: "cover", borderRadius: 10 }}
            />
          )}
          <div style={{ flex: "1 1 300px", display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span className="badge badge-pos">Lựa chọn hàng đầu · {spotlight.badge}</span>
              {spotlight.runtime_minutes && (
                <span className="badge badge-neutral">{spotlight.runtime_minutes} phút</span>
              )}
              {modelUsed && <span className="badge badge-neutral">Engine: {modelUsed}</span>}
            </div>
            <h2 style={{ margin: 0, fontSize: "1.45rem" }}>
              {spotlight.title_vi} {spotlight.release_year ? `(${spotlight.release_year})` : ""}
            </h2>
            <p style={{ margin: 0, color: "var(--text-primary)" }}>
              <strong>Vì sao gợi ý:</strong> {spotlight.reason_vi}
            </p>
            {spotlight.evidence_quote && (
              <blockquote
                style={{
                  margin: 0,
                  padding: "6px 12px",
                  borderLeft: "3px solid #fbbf24",
                  color: "var(--text-secondary)",
                  fontStyle: "italic",
                }}
              >
                “{spotlight.evidence_quote}”
              </blockquote>
            )}
            <div style={{ display: "flex", gap: 10, marginTop: "auto", flexWrap: "wrap" }}>
              <button
                type="button"
                className="btn-primary"
                disabled={savingId === spotlight.tmdb_id}
                onClick={() => void saveToWatchlist(spotlight)}
              >
                + Lưu vào Muốn xem
              </button>
              <a
                href={`https://www.justwatch.com/vn/tim-kiem?q=${encodeURIComponent(spotlight.original_title || spotlight.title_vi)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
              >
                Tìm nguồn xem ↗
              </a>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => dismissTonight(spotlight.tmdb_id)}
              >
                Không hợp tối nay
              </button>
            </div>
          </div>
        </article>
      )}

      {/* 2-5 Alternatives */}
      {alternatives.length > 0 && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))",
            gap: 16,
          }}
        >
          {alternatives.map((p) => (
            <article
              key={p.tmdb_id}
              style={{
                background: "var(--bg-surface)",
                border: "1px solid var(--border-subtle)",
                borderRadius: "var(--radius-md)",
                padding: 14,
                display: "flex",
                gap: 12,
              }}
            >
              {p.poster_url && (
                <img
                  src={p.poster_url}
                  alt={p.title_vi}
                  style={{ width: 84, height: 126, objectFit: "cover", borderRadius: 6, flexShrink: 0 }}
                />
              )}
              <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1 }}>
                <span className="badge badge-pos" style={{ alignSelf: "flex-start" }}>
                  {p.badge}
                </span>
                <div style={{ fontWeight: 700 }}>
                  {p.title_vi} {p.release_year ? `(${p.release_year})` : ""}
                </div>
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)" }}>{p.reason_vi}</div>
                <div style={{ display: "flex", gap: 6, marginTop: "auto" }}>
                  <button
                    type="button"
                    className="btn-primary"
                    style={{ minHeight: 30, padding: "4px 10px", fontSize: "0.82rem" }}
                    disabled={savingId === p.tmdb_id}
                    onClick={() => void saveToWatchlist(p)}
                  >
                    + Muốn xem
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: 30, fontSize: "0.82rem" }}
                    onClick={() => dismissTonight(p.tmdb_id)}
                  >
                    Bỏ qua
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
