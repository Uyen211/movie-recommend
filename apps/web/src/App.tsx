import React, { useCallback, useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { AuthGate } from "./components/AuthGate";
import { CaptureModal } from "./components/CaptureModal";
import { LibraryCanvasView } from "./components/LibraryCanvasView";
import { MovieDetailCanvas } from "./components/MovieDetailCanvas";
import { RecommendTonightView } from "./components/RecommendTonightView";
import { apiRequest, LibraryCanvasPayload, UserMovie } from "./lib/api";
import { supabase } from "./lib/supabase";
import { normalizeViSearch } from "./lib/viText";

export const App: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [theme, setTheme] = useState<"dark" | "light">("dark");
  const [activeTab, setActiveTab] = useState<"library" | "recommend">("library");
  const [viewMode, setViewMode] = useState<"rail" | "canvas">("rail");
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null);
  const [recFolderId, setRecFolderId] = useState<string | null>(null);

  const [libraryData, setLibraryData] = useState<LibraryCanvasPayload>({
    revision: 1,
    movies: [],
    folders: [],
    folder_items: [],
    links: [],
  });
  const [loading, setLoading] = useState(false);
  const [autoBusy, setAutoBusy] = useState(false);
  const [showCapture, setShowCapture] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [isComposing, setIsComposing] = useState(false);
  const [toast, setToast] = useState<{ msg: string; undoLogId?: string } | null>(null);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_ev, s) => {
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const token = session?.access_token || "";
  const userId = session?.user?.id || "";
  const activeUserIdRef = React.useRef(userId);
  const sessionGenRef = React.useRef(0);
  const libraryAbortRef = React.useRef<AbortController | null>(null);

  if (activeUserIdRef.current !== userId) {
    activeUserIdRef.current = userId;
    sessionGenRef.current += 1;
    libraryAbortRef.current?.abort();
  }

  const notify = useCallback((msg: string, undoLogId?: string) => {
    setToast({ msg, undoLogId });
  }, []);

  // Reset all client state & abort in-flight requests on account switch (closes P0 #4)
  useEffect(() => {
    libraryAbortRef.current?.abort();
    setLibraryData({ revision: 1, movies: [], folders: [], folder_items: [], links: [] });
    setSelectedMovieId(null);
    setRecFolderId(null);
    setToast(null);
  }, [userId]);

  const fetchLibrary = useCallback(async (signal?: AbortSignal) => {
    if (!token) return;
    const reqGen = sessionGenRef.current;
    const reqUserId = activeUserIdRef.current;
    libraryAbortRef.current?.abort();
    const localCtrl = new AbortController();
    libraryAbortRef.current = localCtrl;
    const effSignal = signal || localCtrl.signal;
    setLoading(true);
    try {
      const data = await apiRequest<LibraryCanvasPayload>("/api/canvas/library", token, { signal: effSignal });
      if (!effSignal.aborted && sessionGenRef.current === reqGen && activeUserIdRef.current === reqUserId) {
        setLibraryData(data);
      }
    } catch (err) {
      if ((err as Error).name !== "AbortError" && sessionGenRef.current === reqGen && activeUserIdRef.current === reqUserId) {
        notify(`Không thể tải thư viện: ${(err as Error).message}`);
      }
    } finally {
      if (!effSignal.aborted && sessionGenRef.current === reqGen && activeUserIdRef.current === reqUserId) {
        setLoading(false);
      }
    }
  }, [token, notify]);

  useEffect(() => {
    if (!token) return;
    const ctrl = new AbortController();
    void fetchLibrary(ctrl.signal);
    return () => ctrl.abort();
  }, [token, userId, fetchLibrary]);

  const handleAutoOrganize = async () => {
    if (!token) return;
    setAutoBusy(true);
    try {
      const res = await apiRequest<{ folders_created: number; items_added: number; links_added: number }>(
        "/api/canvas/auto-organize",
        token,
        { method: "POST" }
      );
      await fetchLibrary();
      notify(
        `Tự động sắp xếp xong: +${res.folders_created} thư mục, +${res.items_added} phim vào nhóm, +${res.links_added} liên kết.`
      );
    } catch (err) {
      notify(`Lỗi tự động sắp xếp: ${(err as Error).message}`);
    } finally {
      setAutoBusy(false);
    }
  };

  const handleUndo = async (actionLogId: string) => {
    try {
      await apiRequest(`/api/ai/canvas/undo/${actionLogId}`, token, { method: "POST" });
      await fetchLibrary();
      setToast({ msg: "Đã hoàn tác thay đổi của AI thành công!" });
    } catch (err) {
      setToast({ msg: `Không thể hoàn tác: ${(err as Error).message}` });
    }
  };

  const toggleStatusQuick = async (um: UserMovie) => {
    const nextStatus = um.status === "watched" ? "watchlist" : "watched";
    await apiRequest(`/api/movies/${um.id}`, token, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus }),
    });
    await fetchLibrary();
    notify(`Đã chuyển "${um.movie.title_vi}" sang ${nextStatus === "watched" ? "Đã xem" : "Muốn xem"}.`);
  };

  const filteredMovies = useMemo(() => {
    const q = isComposing ? "" : normalizeViSearch(searchQuery);
    if (!q) return libraryData.movies;
    const blocksIdx = libraryData.blocks_search_index || {};
    return libraryData.movies.filter(
      (um) =>
        normalizeViSearch(um.movie.title_vi).includes(q) ||
        normalizeViSearch(um.movie.original_title).includes(q) ||
        normalizeViSearch(um.quick_note || "").includes(q) ||
        normalizeViSearch(blocksIdx[um.id] || "").includes(q)
    );
  }, [libraryData.movies, libraryData.blocks_search_index, searchQuery, isComposing]);

  const selectedMovie = useMemo(
    () => libraryData.movies.find((m) => m.id === selectedMovieId) || null,
    [libraryData.movies, selectedMovieId]
  );

  if (!authReady) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center" }}>
        Đang khởi tạo CineCanvas...
      </div>
    );
  }

  if (!session) {
    return <AuthGate />;
  }

  const watchlistMovies = filteredMovies.filter((m) => m.status === "watchlist");
  const watchedMovies = filteredMovies.filter((m) => m.status === "watched");
  const movieById = new Map(filteredMovies.map((m) => [m.id, m]));

  const renderPosterCard = (um: UserMovie) => (
    <article key={um.id} className="poster-card">
      <div className="poster-img-wrap">
        {um.movie.poster_url ? (
          <img src={um.movie.poster_url} alt={um.movie.title_vi} loading="lazy" />
        ) : (
          <div className="poster-fallback">{um.movie.title_vi}</div>
        )}
      </div>
      <div className="poster-body">
        <div className="poster-title" title={um.movie.title_vi}>
          {um.movie.title_vi}
        </div>
        <div className="poster-meta">
          <span>{um.movie.release_year || "?"}</span>
          <span>{um.rating != null ? `★ ${um.rating}` : um.status === "watched" ? "Đã xem" : "Muốn xem"}</span>
        </div>
        <div className="poster-actions">
          <button
            type="button"
            className="btn-secondary"
            style={{ flex: 1, minHeight: 30, fontSize: "0.78rem", padding: "4px 6px" }}
            onClick={() => setSelectedMovieId(um.id)}
          >
            Canvas phim
          </button>
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 30, fontSize: "0.78rem", padding: "4px 6px" }}
            title={um.status === "watched" ? "Chuyển về Muốn xem" : "Đánh dấu Đã xem"}
            onClick={() => void toggleStatusQuick(um)}
          >
            {um.status === "watched" ? "✓" : "+"}
          </button>
        </div>
      </div>
    </article>
  );

  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      {/* Sticky Netflix-Style Translucent Navigation */}
      <header className="top-nav">
        <div style={{ display: "flex", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div className="brand-title">
            <span className="brand-dot" aria-hidden="true" />
            CineCanvas
          </div>
          <nav className="nav-tabs" aria-label="Điều hướng chính">
            <button
              type="button"
              className={`nav-tab ${activeTab === "library" && !selectedMovie ? "active" : ""}`}
              onClick={() => {
                setSelectedMovieId(null);
                setActiveTab("library");
              }}
            >
              Thư viện ({libraryData.movies.length})
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === "recommend" && !selectedMovie ? "active" : ""}`}
              onClick={() => {
                setSelectedMovieId(null);
                setActiveTab("recommend");
              }}
            >
              Tối nay xem gì?
            </button>
          </nav>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <input
            type="search"
            className="search-input"
            style={{ width: 210 }}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            placeholder="Tìm phim không dấu..."
            aria-label="Tìm phim trong thư viện"
          />
          <button type="button" className="btn-primary" onClick={() => setShowCapture(true)}>
            + Thêm phim
          </button>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
            aria-label="Đổi giao diện Sáng / Tối"
          >
            {theme === "dark" ? "Sáng" : "Tối"}
          </button>
          <button type="button" className="btn-ghost" onClick={() => void supabase.auth.signOut()}>
            Đăng xuất
          </button>
        </div>
      </header>

      <main className="main-container" style={{ flex: 1, width: "100%" }}>
        {selectedMovie ? (
          <MovieDetailCanvas
            token={token}
            userMovie={selectedMovie}
            allMovies={libraryData.movies}
            onBack={() => setSelectedMovieId(null)}
            onJumpMovie={(um) => setSelectedMovieId(um.id)}
            onRefresh={fetchLibrary}
            onNotify={notify}
          />
        ) : activeTab === "recommend" ? (
          <RecommendTonightView
            token={token}
            folders={libraryData.folders}
            initialFolderId={recFolderId}
            onCaptured={(msg) => {
              notify(msg);
              void fetchLibrary();
            }}
          />
        ) : (
          <>
            {/* Compact Netflix Spotlight */}
            <section className="spotlight-banner">
              <div>
                <h1 style={{ margin: "0 0 4px", fontSize: "1.35rem" }}>
                  Thư viện phim của bạn — tự sắp xếp, bạn toàn quyền chỉnh sửa
                </h1>
                <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.92rem" }}>
                  Chuyển mượt giữa Hàng phim kiểu Netflix và Bản đồ Canvas trực quan bất cứ lúc nào.
                </p>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <div className="nav-tabs" role="group" aria-label="Chế độ xem thư viện">
                  <button
                    type="button"
                    className={`nav-tab ${viewMode === "rail" ? "active" : ""}`}
                    onClick={() => setViewMode("rail")}
                  >
                    Hàng phim
                  </button>
                  <button
                    type="button"
                    className={`nav-tab ${viewMode === "canvas" ? "active" : ""}`}
                    onClick={() => setViewMode("canvas")}
                  >
                    Bản đồ Canvas
                  </button>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={autoBusy || libraryData.movies.length === 0}
                  onClick={() => void handleAutoOrganize()}
                >
                  {autoBusy ? "Đang tự gom nhóm..." : "Tự động sắp xếp"}
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => {
                    setRecFolderId(null);
                    setActiveTab("recommend");
                  }}
                >
                  Chọn phim tối nay
                </button>
              </div>
            </section>

            {loading && libraryData.movies.length === 0 ? (
              <div style={{ padding: 40, textAlign: "center", color: "var(--text-secondary)" }}>
                Đang tải thư viện phim của bạn...
              </div>
            ) : libraryData.movies.length === 0 ? (
              <section
                style={{
                  background: "var(--bg-surface)",
                  border: "1px dashed var(--border-control)",
                  borderRadius: "var(--radius-lg)",
                  padding: 36,
                  textAlign: "center",
                }}
              >
                <h2 style={{ marginTop: 0 }}>Thư viện đang trống — bắt đầu trong 10 giây!</h2>
                <p style={{ color: "var(--text-secondary)", maxWidth: 520, margin: "0 auto 18px" }}>
                  Bạn không cần nhập ngày xem hay chấm điểm. Chỉ cần dán vài tên phim từng thích hoặc nhập file CSV,
                  hệ thống sẽ tự điền poster, phân nhóm và dựng bản đồ cho bạn.
                </p>
                <button type="button" className="btn-primary" onClick={() => setShowCapture(true)}>
                  + Thêm hoặc dán danh sách phim ngay
                </button>
              </section>
            ) : viewMode === "canvas" ? (
              <LibraryCanvasView
                token={token}
                data={libraryData}
                onRefresh={fetchLibrary}
                onOpenMovie={(um) => setSelectedMovieId(um.id)}
                onNotify={notify}
              />
            ) : (
              <div>
                {/* Netflix Horizontal Rails by Auto/Manual Folders */}
                {libraryData.folders.map((folder) => {
                  const items = libraryData.folder_items
                    .filter((fi) => fi.folder_id === folder.id)
                    .map((fi) => movieById.get(fi.user_movie_id))
                    .filter((x): x is UserMovie => Boolean(x));
                  if (items.length === 0) return null;
                  return (
                    <section key={folder.id} className="rail-section">
                      <div className="rail-header">
                        <div className="rail-title-group">
                          <h2 className="rail-title">{folder.name}</h2>
                          <span className="badge badge-neutral">{items.length} phim</span>
                          <span className={`badge ${folder.origin === "auto_semantic" ? "badge-ai" : "badge-meta"}`}>
                            {folder.origin === "manual"
                              ? "Thư mục của bạn"
                              : folder.origin === "auto_semantic"
                              ? "AI ngữ nghĩa"
                              : "Tự động theo metadata"}
                          </span>
                        </div>
                        <div style={{ display: "flex", gap: 6 }}>
                          <button
                            type="button"
                            className="btn-ghost"
                            onClick={() => {
                              setRecFolderId(folder.id);
                              setActiveTab("recommend");
                            }}
                          >
                            Gợi ý từ nhóm này →
                          </button>
                          <button type="button" className="btn-ghost" onClick={() => setViewMode("canvas")}>
                            Xem trên bản đồ
                          </button>
                        </div>
                      </div>
                      <div className="rail-track">{items.map(renderPosterCard)}</div>
                    </section>
                  );
                })}

                {watchlistMovies.length > 0 && (
                  <section className="rail-section">
                    <div className="rail-header">
                      <div className="rail-title-group">
                        <h2 className="rail-title">Muốn xem</h2>
                        <span className="badge badge-neutral">{watchlistMovies.length} phim</span>
                      </div>
                    </div>
                    <div className="rail-track">{watchlistMovies.map(renderPosterCard)}</div>
                  </section>
                )}

                {watchedMovies.length > 0 && (
                  <section className="rail-section">
                    <div className="rail-header">
                      <div className="rail-title-group">
                        <h2 className="rail-title">Tất cả phim đã xem</h2>
                        <span className="badge badge-neutral">{watchedMovies.length} phim</span>
                      </div>
                    </div>
                    <div className="rail-track">{watchedMovies.map(renderPosterCard)}</div>
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Mandatory TMDB Attribution Footer (NFR-07) */}
      <footer className="tmdb-footer">
        <span>
          <strong>CineCanvas</strong> — Nhật ký phim &amp; bản đồ gợi ý AI cá nhân.
        </span>
        <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
      </footer>

      {showCapture && (
        <CaptureModal
          token={token}
          onClose={() => setShowCapture(false)}
          onCaptured={(msg) => {
            notify(msg);
            void fetchLibrary();
          }}
        />
      )}

      {toast && (
        <div className="toast-bar" role="status" aria-live="polite">
          <span>{toast.msg}</span>
          {toast.undoLogId && (
            <button
              type="button"
              className="btn-primary"
              style={{ minHeight: 30, padding: "4px 10px" }}
              onClick={() => void handleUndo(toast.undoLogId!)}
            >
              Hoàn tác (Undo)
            </button>
          )}
          <button type="button" className="btn-ghost" onClick={() => setToast(null)} aria-label="Đóng thông báo">
            ×
          </button>
        </div>
      )}
    </div>
  );
};
