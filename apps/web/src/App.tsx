import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { LazyMotion, domAnimation, m } from "motion/react";
import { AuthGate } from "./components/AuthGate";
import { CaptureModal } from "./components/CaptureModal";
import { LibraryCanvasView } from "./components/LibraryCanvasView";
import { MovieDetailCanvas } from "./components/MovieDetailCanvas";
import { MothMood, NoctaraMoth, NoctaraMothSprite } from "./components/NoctaraMoth";
import { RecommendTonightView } from "./components/RecommendTonightView";
import { apiRequest, LibraryCanvasPayload, UserMovie } from "./lib/api";
import { supabase } from "./lib/supabase";
import { normalizeViSearch } from "./lib/viText";

export const App: React.FC = () => {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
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
  const [toast, setToast] = useState<{ msg: string; undoLogId?: string; mood?: MothMood } | null>(null);
  const [mothMood, setMothMood] = useState<MothMood>("idle");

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
  const activeUserIdRef = useRef(userId);
  const sessionGenRef = useRef(0);
  const libraryAbortRef = useRef<AbortController | null>(null);

  if (activeUserIdRef.current !== userId) {
    activeUserIdRef.current = userId;
    sessionGenRef.current += 1;
    libraryAbortRef.current?.abort();
  }

  const notify = useCallback((msg: string, undoLogId?: string, mood: MothMood = "sparkle") => {
    setToast({ msg, undoLogId, mood });
    setMothMood(mood);
    window.setTimeout(() => {
      setMothMood((curr) => (curr === mood ? "idle" : curr));
    }, 2200);
  }, []);

  useEffect(() => {
    libraryAbortRef.current?.abort();
    setLibraryData({ revision: 1, movies: [], folders: [], folder_items: [], links: [] });
    setSelectedMovieId(null);
    setRecFolderId(null);
    setToast(null);
  }, [userId]);

  const fetchLibrary = useCallback(
    async (signal?: AbortSignal) => {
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
        if (
          (err as Error).name !== "AbortError" &&
          sessionGenRef.current === reqGen &&
          activeUserIdRef.current === reqUserId
        ) {
          notify(`Không thể tải thư viện: ${(err as Error).message}`, undefined, "oops");
        }
      } finally {
        if (!effSignal.aborted && sessionGenRef.current === reqGen && activeUserIdRef.current === reqUserId) {
          setLoading(false);
        }
      }
    },
    [token, notify]
  );

  useEffect(() => {
    if (!token) return;
    const ctrl = new AbortController();
    void fetchLibrary(ctrl.signal);
    return () => ctrl.abort();
  }, [token, userId, fetchLibrary]);

  const handleAutoOrganize = async () => {
    if (!token) return;
    setAutoBusy(true);
    setMothMood("organizing");
    try {
      const res = await apiRequest<{ folders_created: number; items_added: number; links_added: number }>(
        "/api/canvas/auto-organize",
        token,
        { method: "POST" }
      );
      await fetchLibrary();
      notify(
        `Tự động sắp xếp xong: +${res.folders_created} thư mục, +${res.items_added} phim vào nhóm, +${res.links_added} liên kết.`,
        undefined,
        "celebrate"
      );
    } catch (err) {
      notify(`Lỗi tự động sắp xếp: ${(err as Error).message}`, undefined, "oops");
    } finally {
      setAutoBusy(false);
    }
  };

  const handleUndo = async (actionLogId: string) => {
    try {
      await apiRequest(`/api/ai/canvas/undo/${actionLogId}`, token, { method: "POST" });
      await fetchLibrary();
      notify("Đã hoàn tác thay đổi của AI thành công!", undefined, "celebrate");
    } catch (err) {
      notify(`Không thể hoàn tác: ${(err as Error).message}`, undefined, "oops");
    }
  };

  const toggleStatusQuick = async (um: UserMovie) => {
    const nextStatus = um.status === "watched" ? "watchlist" : "watched";
    await apiRequest(`/api/movies/${um.id}`, token, {
      method: "PATCH",
      body: JSON.stringify({ status: nextStatus }),
    });
    await fetchLibrary();
    notify(
      `Đã chuyển "${um.movie.title_vi}" sang ${nextStatus === "watched" ? "Đã xem" : "Muốn xem"}.`,
      undefined,
      "sparkle"
    );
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

  const effectiveMood: MothMood = autoBusy
    ? "organizing"
    : loading
    ? "curious"
    : selectedMovie
    ? "diary"
    : activeTab === "recommend"
    ? "curious"
    : libraryData.movies.length === 0
    ? "sleepy"
    : mothMood;

  if (!authReady) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", background: "#0f1020", color: "#f5f3ff" }}>
        Đang đánh thức đài quan sát NOCTARA...
      </div>
    );
  }

  if (!session) {
    return <AuthGate />;
  }

  const watchlistMovies = filteredMovies.filter((m) => m.status === "watchlist");
  const watchedMovies = filteredMovies.filter((m) => m.status === "watched");
  const movieById = new Map(filteredMovies.map((m) => [m.id, m]));

  const handleCardPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--my", `${e.clientY - rect.top}px`);
  };

  const renderPosterCard = (um: UserMovie) => (
    <article key={um.id} className="poster-card" onPointerMove={handleCardPointerMove}>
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

  const breadcrumbLabel = selectedMovie
    ? `Đài quan sát / Nhật ký / ${selectedMovie.movie.title_vi}`
    : activeTab === "recommend"
    ? "Đài quan sát / Tối nay xem gì?"
    : viewMode === "canvas"
    ? "Đài quan sát / Bản đồ Canvas"
    : "Đài quan sát / Thư viện phim";

  return (
    <LazyMotion features={domAnimation}>
      <NoctaraMothSprite />
      <div className="noctara-atmosphere" aria-hidden="true">
        <div className="noctara-stardust" />
      </div>

      <div className={`observatory-shell ${sidebarCollapsed ? "sidebar-collapsed" : ""}`}>
        {/* Floating Glass Sidebar */}
        <aside
          className={`floating-sidebar ${mobileMenuOpen ? "mobile-open" : ""}`}
          aria-label="Thanh điều hướng không gian"
        >
          <div className="sidebar-brand">
            <NoctaraMoth mood="logo" size={44} title="Logo NOCTARA" />
            {!sidebarCollapsed && (
              <div>
                <div className="brand-wordmark">NOCTARA</div>
                <div className="brand-tagline">Chòm ký ức điện ảnh</div>
              </div>
            )}
          </div>

          <nav className="sidebar-nav-group" aria-label="Điều hướng chính">
            <button
              type="button"
              className={`sidebar-nav-item ${activeTab === "library" && viewMode === "rail" && !selectedMovie ? "active" : ""}`}
              onClick={() => {
                setSelectedMovieId(null);
                setActiveTab("library");
                setViewMode("rail");
                setMobileMenuOpen(false);
              }}
              aria-label="Thư viện"
            >
              <span>✦</span>
              {!sidebarCollapsed && <span>Thư viện ({libraryData.movies.length})</span>}
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${activeTab === "library" && viewMode === "canvas" && !selectedMovie ? "active" : ""}`}
              onClick={() => {
                setSelectedMovieId(null);
                setActiveTab("library");
                setViewMode("canvas");
                setMobileMenuOpen(false);
              }}
              aria-label="Bản đồ Canvas"
            >
              <span>◈</span>
              {!sidebarCollapsed && <span>Bản đồ Canvas</span>}
            </button>

            <button
              type="button"
              className={`sidebar-nav-item ${activeTab === "recommend" && !selectedMovie ? "active" : ""}`}
              onClick={() => {
                setSelectedMovieId(null);
                setActiveTab("recommend");
                setMobileMenuOpen(false);
              }}
              aria-label="Tối nay xem gì?"
            >
              <span>☾</span>
              {!sidebarCollapsed && <span>Tối nay xem gì?</span>}
            </button>
          </nav>

          {!sidebarCollapsed && libraryData.folders.length > 0 && (
            <div className="sidebar-folders-scroll">
              <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)", padding: "4px 8px", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                Thư mục ({libraryData.folders.length})
              </div>
              {libraryData.folders.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className="btn-ghost"
                  style={{ textAlign: "left", fontSize: "0.84rem", padding: "6px 10px", justifyContent: "flex-start" }}
                  onClick={() => {
                    setSelectedMovieId(null);
                    setActiveTab("library");
                    setRecFolderId(f.id);
                    setMobileMenuOpen(false);
                  }}
                >
                  ◇ {f.name}
                </button>
              ))}
            </div>
          )}

          {/* Nocturne Moth Interactive Sanctuary Corner */}
          <div className="sidebar-moth-sanctuary">
            <NoctaraMoth mood={effectiveMood} size={sidebarCollapsed ? 42 : 68} title="Trạng thái Bướm Đêm" />
            {!sidebarCollapsed && (
              <>
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                  {autoBusy
                    ? "Bướm Đêm đang gom chòm phim..."
                    : libraryData.movies.length === 0
                    ? "Thư viện đang ngủ yên — dán vài tên phim nhé."
                    : "Sẵn sàng dẫn đường ký ức."}
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ width: "100%", fontSize: "0.8rem", minHeight: 32 }}
                  disabled={autoBusy || libraryData.movies.length === 0}
                  onClick={() => void handleAutoOrganize()}
                >
                  {autoBusy ? "Đang tự gom nhóm..." : "Tự động sắp xếp"}
                </button>
              </>
            )}
          </div>
        </aside>

        {/* Sticky Glass Header */}
        <header className="top-nav">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="btn-ghost mobile-menu-btn"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Mở menu điều hướng"
            >
              ☰
            </button>
            <button
              type="button"
              className="btn-ghost"
              onClick={() => setSidebarCollapsed((v) => !v)}
              aria-label={sidebarCollapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
              title={sidebarCollapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
            >
              {sidebarCollapsed ? "»" : "«"}
            </button>
            <span style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>{breadcrumbLabel}</span>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <input
              type="search"
              className="command-pill"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onCompositionStart={() => setIsComposing(true)}
              onCompositionEnd={() => setIsComposing(false)}
              placeholder="Tìm phim, phân cảnh không dấu..."
              aria-label="Tìm phim trong thư viện"
            />
            <button type="button" className="btn-primary" onClick={() => setShowCapture(true)}>
              + Thêm phim
            </button>
            <button type="button" className="btn-ghost" onClick={() => void supabase.auth.signOut()}>
              Đăng xuất
            </button>
          </div>
        </header>

        {/* Main Stage */}
        <main className="main-container">
          <m.div
            key={selectedMovie ? `movie-${selectedMovie.id}` : `${activeTab}-${viewMode}`}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          >
            {selectedMovie ? (
              <MovieDetailCanvas
                token={token}
                userMovie={selectedMovie}
                allMovies={libraryData.movies}
                onBack={() => setSelectedMovieId(null)}
                onJumpMovie={(um) => setSelectedMovieId(um.id)}
                onRefresh={fetchLibrary}
                onNotify={(msg) => notify(msg, undefined, "diary")}
              />
            ) : activeTab === "recommend" ? (
              <RecommendTonightView
                token={token}
                folders={libraryData.folders}
                initialFolderId={recFolderId}
                onCaptured={(msg) => {
                  notify(msg, undefined, "sparkle");
                  void fetchLibrary();
                }}
              />
            ) : (
              <>
                <section className="spotlight-banner">
                  <div>
                    <h1 className="font-display" style={{ margin: "0 0 4px", fontSize: "1.75rem", lineHeight: 1.2 }}>
                      Đài quan sát ký ức điện ảnh của bạn
                    </h1>
                    <p style={{ margin: 0, color: "var(--text-secondary)", fontSize: "0.92rem" }}>
                      Tự động gom nhóm &amp; nối dây cảm xúc — bạn luôn giữ toàn quyền chỉnh tay hoặc nhờ AI hỗ trợ.
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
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
                  <div style={{ padding: 48, textAlign: "center", color: "var(--text-secondary)" }}>
                    <NoctaraMoth mood="curious" size={76} />
                    <div style={{ marginTop: 12 }}>Đang thắp sáng thư viện phim của bạn...</div>
                  </div>
                ) : libraryData.movies.length === 0 ? (
                  <section
                    style={{
                      background: "var(--bg-glass)",
                      border: "1px dashed var(--border-control)",
                      borderRadius: "var(--radius-lg)",
                      padding: 40,
                      textAlign: "center",
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <NoctaraMoth mood="sleepy" size={96} title="Thư viện đang trống" />
                    <h2 className="font-display" style={{ margin: 0, fontSize: "1.65rem" }}>
                      Thư viện đang ngủ yên — đánh thức trong 10 giây
                    </h2>
                    <p style={{ color: "var(--text-secondary)", maxWidth: 520, margin: 0 }}>
                      Không cần nhập ngày xem hay chấm điểm. Chỉ cần dán vài tên phim bạn từng xem hoặc nhập file CSV,
                      NOCTARA sẽ tự điền poster, gom thư mục và dựng bản đồ ký ức.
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
                    onNotify={(msg, undoId) => notify(msg, undoId, "celebrate")}
                  />
                ) : (
                  <div>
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
          </m.div>
        </main>

        {/* Atmospheric Footer with Moth Filigree */}
        <footer className="tmdb-footer">
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <NoctaraMoth mood="idle" size={24} glow={false} />
            <span>
              <strong>NOCTARA</strong> — Mỗi thước phim, một chòm ký ức.
            </span>
          </div>
          <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
        </footer>
      </div>

      {showCapture && (
        <CaptureModal
          token={token}
          onClose={() => setShowCapture(false)}
          onCaptured={(msg) => {
            notify(msg, undefined, "celebrate");
            void fetchLibrary();
          }}
        />
      )}

      {toast && (
        <m.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="toast-bar"
          role="status"
          aria-live="polite"
        >
          <NoctaraMoth mood={toast.mood || "sparkle"} size={34} />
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
        </m.div>
      )}
    </LazyMotion>
  );
};
