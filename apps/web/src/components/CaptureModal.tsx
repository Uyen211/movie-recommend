import React, { useEffect, useRef, useState } from "react";
import { apiRequest, PendingImportItem, TmdbSearchItem } from "../lib/api";

interface CaptureModalProps {
  token: string;
  onClose: () => void;
  onCaptured: (msg: string) => void;
}

export const CaptureModal: React.FC<CaptureModalProps> = ({ token, onClose, onCaptured }) => {
  const [tab, setTab] = useState<"search" | "paste" | "csv" | "pending">("search");
  const [query, setQuery] = useState("");
  const [isComposing, setIsComposing] = useState(false);
  const [results, setResults] = useState<TmdbSearchItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);

  const [pasteText, setPasteText] = useState("");
  const [pasteStatus, setPasteStatus] = useState<"watched" | "watchlist">("watched");
  const [csvText, setCsvText] = useState("");
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [pendingItems, setPendingItems] = useState<PendingImportItem[]>([]);
  const [pendingSearch, setPendingSearch] = useState<Record<string, string>>({});
  const [pendingSearchResults, setPendingSearchResults] = useState<Record<string, TmdbSearchItem[]>>({});
  const [error, setError] = useState<string | null>(null);

  const searchForPendingUrl = async (pendingId: string) => {
    const q = (pendingSearch[pendingId] || "").trim();
    if (q.length < 2) return;
    try {
      const res = await apiRequest<{ results: TmdbSearchItem[] }>(
        `/api/tmdb/search?q=${encodeURIComponent(q)}`,
        token
      );
      setPendingSearchResults((prev) => ({ ...prev, [pendingId]: res.results.slice(0, 4) }));
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const abortRef = useRef<AbortController | null>(null);
  const seqRef = useRef(0);

  const loadPending = async () => {
    try {
      const data = await apiRequest<PendingImportItem[]>("/api/import/pending", token);
      setPendingItems(data);
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    void loadPending();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isComposing) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isComposing]);

  useEffect(() => {
    abortRef.current?.abort();
    const mySeq = ++seqRef.current;
    if (isComposing) return;
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearching(false);
      return;
    }
    const timer = window.setTimeout(async () => {
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setSearching(true);
      setError(null);
      try {
        const res = await apiRequest<{ results: TmdbSearchItem[] }>(
          `/api/tmdb/search?q=${encodeURIComponent(trimmed)}`,
          token,
          { signal: ctrl.signal }
        );
        if (mySeq === seqRef.current) {
          setResults(res.results);
        }
      } catch (err) {
        if ((err as Error).name !== "AbortError" && mySeq === seqRef.current) {
          setError((err as Error).message);
        }
      } finally {
        if (mySeq === seqRef.current) setSearching(false);
      }
    }, 260);
    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [query, isComposing, token]);

  const quickCapture = async (item: TmdbSearchItem, status: "watched" | "watchlist") => {
    setBusyId(item.tmdb_id);
    setError(null);
    try {
      await apiRequest("/api/movies/capture", token, {
        method: "POST",
        body: JSON.stringify({ tmdb_id: item.tmdb_id, status }),
      });
      onCaptured(`Đã lưu "${item.title_vi}" vào ${status === "watched" ? "Đã xem" : "Muốn xem"}`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const handleBulkPaste = async () => {
    if (!pasteText.trim()) return;
    setImporting(true);
    setError(null);
    setImportSummary(null);
    try {
      const res = await apiRequest<{
        resolved_count: number;
        pending_count: number;
        failed_count: number;
        truncated_count?: number;
      }>("/api/import/bulk-paste", token, {
        method: "POST",
        body: JSON.stringify({ raw_text: pasteText, default_status: pasteStatus }),
      });
      const truncNote = res.truncated_count ? ` · Đã cắt ${res.truncated_count} dòng vượt giới hạn 200/lượt` : "";
      setImportSummary(
        `Đã lưu ${res.resolved_count} phim · Cần chọn bản phim: ${res.pending_count} · Không khớp: ${res.failed_count}${truncNote}`
      );
      await loadPending();
      onCaptured(`Nhập nhanh xong ${res.resolved_count} phim!`);
      if (res.pending_count > 0) setTab("pending");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const handleCsvImport = async () => {
    if (!csvText.trim()) return;
    setImporting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        resolved_count: number;
        pending_count: number;
        failed_count: number;
      }>("/api/import/csv", token, {
        method: "POST",
        body: JSON.stringify({ csv_text: csvText, default_status: pasteStatus }),
      });
      setImportSummary(
        `CSV xong: ${res.resolved_count} phim đã lưu · ${res.pending_count} chờ chọn · ${res.failed_count} lỗi`
      );
      await loadPending();
      onCaptured(`Nhập CSV xong ${res.resolved_count} phim!`);
      if (res.pending_count > 0) setTab("pending");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setImporting(false);
    }
  };

  const resolvePending = async (pendingId: string, tmdbId: number) => {
    setBusyId(tmdbId);
    try {
      await apiRequest(`/api/import/pending/${pendingId}/resolve`, token, {
        method: "POST",
        body: JSON.stringify({ tmdb_id: tmdbId }),
      });
      await loadPending();
      onCaptured("Đã xác nhận bản phim vào thư viện!");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="overlay-backdrop" role="dialog" aria-modal="true" aria-labelledby="capture-modal-title">
      <div className="modal-panel">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 id="capture-modal-title" style={{ margin: 0, fontSize: "1.2rem" }}>
            Thêm phim siêu nhanh
          </h2>
          <button type="button" className="btn-ghost" onClick={onClose} aria-label="Đóng hộp thêm phim">
            Đóng (Esc)
          </button>
        </div>

        <div className="nav-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "search"}
            className={`nav-tab ${tab === "search" ? "active" : ""}`}
            onClick={() => setTab("search")}
          >
            Tìm 1 chạm
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "paste"}
            className={`nav-tab ${tab === "paste" ? "active" : ""}`}
            onClick={() => setTab("paste")}
          >
            Dán danh sách / Link
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "csv"}
            className={`nav-tab ${tab === "csv" ? "active" : ""}`}
            onClick={() => setTab("csv")}
          >
            Nhập CSV
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pending"}
            className={`nav-tab ${tab === "pending" ? "active" : ""}`}
            onClick={() => setTab("pending")}
          >
            Chờ chọn ({pendingItems.length})
          </button>
        </div>

        {error && (
          <div role="alert" style={{ background: "var(--danger-bg)", color: "var(--danger-fg)", padding: 10, borderRadius: 6 }}>
            {error}
          </div>
        )}
        {importSummary && (
          <div role="status" style={{ background: "var(--badge-pos-bg)", color: "var(--badge-pos-fg)", padding: 10, borderRadius: 6 }}>
            {importSummary}
          </div>
        )}

        {tab === "search" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <input
              type="search"
              className="search-input"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
              placeholder="Gõ tên phim (VD: Tâm Trạng Khi Yêu, Past Lives, Parasite)..."
              autoFocus
            />
            {searching && <div style={{ color: "var(--text-secondary)" }}>Đang tìm trên TMDB...</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {results.map((item) => (
                <div
                  key={item.tmdb_id}
                  style={{
                    display: "flex",
                    gap: 12,
                    alignItems: "center",
                    background: "var(--bg-elevated)",
                    padding: 10,
                    borderRadius: 8,
                  }}
                >
                  {item.poster_url ? (
                    <img
                      src={item.poster_url}
                      alt={item.title_vi}
                      style={{ width: 48, height: 72, objectFit: "cover", borderRadius: 4 }}
                    />
                  ) : (
                    <div style={{ width: 48, height: 72, background: "var(--bg-base)", borderRadius: 4 }} />
                  )}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600 }}>
                      {item.title_vi} {item.release_year ? `(${item.release_year})` : ""}
                    </div>
                    <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>{item.original_title}</div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn-primary"
                      disabled={busyId === item.tmdb_id}
                      onClick={() => quickCapture(item, "watched")}
                    >
                      Đã xem
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={busyId === item.tmdb_id}
                      onClick={() => quickCapture(item, "watchlist")}
                    >
                      Muốn xem
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === "paste" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
              Dán mỗi dòng 1 tên phim (có thể kèm năm) hoặc link bài giới thiệu. Link tự động vào <strong>Muốn xem</strong>.
            </p>
            <textarea
              className="text-area"
              rows={6}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={"Chungking Express (1994)\nIn the Mood for Love (2000)\nPast Lives (2023)"}
            />
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
              <select
                className="text-input"
                value={pasteStatus}
                onChange={(e) => setPasteStatus(e.target.value as "watched" | "watchlist")}
                aria-label="Trạng thái mặc định"
              >
                <option value="watched">Mặc định: Đã xem</option>
                <option value="watchlist">Mặc định: Muốn xem</option>
              </select>
              <button type="button" className="btn-primary" disabled={importing} onClick={handleBulkPaste}>
                {importing ? "Đang nhận diện TMDB..." : "Lưu hàng loạt ngay"}
              </button>
            </div>
          </div>
        )}

        {tab === "csv" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.9rem" }}>
              Hỗ trợ file xuất từ Letterboxd / IMDb hoặc CSV có cột <code>Name,Year,Rating,Watched Date</code>.
            </p>
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file) setCsvText(await file.text());
              }}
            />
            <textarea
              className="text-area"
              rows={5}
              value={csvText}
              onChange={(e) => setCsvText(e.target.value)}
              placeholder="Name,Year,Rating,Watched Date&#10;Past Lives,2023,9,2026-05-01"
            />
            <button type="button" className="btn-primary" disabled={importing} onClick={handleCsvImport}>
              {importing ? "Đang nhập CSV..." : "Nhập thư viện CSV"}
            </button>
          </div>
        )}

        {tab === "pending" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {pendingItems.length === 0 ? (
              <p style={{ color: "var(--text-secondary)" }}>Không có dòng phim nào đang chờ chọn bản phim.</p>
            ) : (
              pendingItems.map((p) => {
                const cands = p.candidates.length > 0 ? p.candidates : pendingSearchResults[p.id] || [];
                return (
                  <div key={p.id} style={{ background: "var(--bg-elevated)", padding: 12, borderRadius: 8 }}>
                    <div style={{ fontWeight: 600, marginBottom: 8 }}>Chọn bản phim cho: “{p.raw_input}”</div>
                    {p.candidates.length === 0 && (
                      <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                        <input
                          type="text"
                          className="text-input"
                          style={{ flex: 1 }}
                          aria-label="Tìm tên phim cho link đã dán"
                          value={pendingSearch[p.id] || ""}
                          onChange={(e) => setPendingSearch((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          placeholder="Gõ tên phim liên quan tới link này..."
                        />
                        <button type="button" className="btn-secondary" onClick={() => void searchForPendingUrl(p.id)}>
                          Tìm phim
                        </button>
                      </div>
                    )}
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      {cands.map((c) => (
                        <button
                          key={c.tmdb_id}
                          type="button"
                          className="btn-secondary"
                          disabled={busyId === c.tmdb_id}
                          onClick={() => resolvePending(p.id, c.tmdb_id)}
                        >
                          {c.title_vi} ({c.release_year || "?"})
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
