import React, { useEffect, useMemo, useState } from "react";
import { Background, Controls, Node, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { apiRequest, CanvasBlock, UserMovie } from "../lib/api";
import { isSafeHttpUrl } from "../lib/viText";
import { NoctaraMoth } from "./NoctaraMoth";

interface MovieDetailCanvasProps {
  token: string;
  userMovie: UserMovie;
  allMovies: UserMovie[];
  onBack: () => void;
  onJumpMovie: (um: UserMovie) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

export const MovieDetailCanvas: React.FC<MovieDetailCanvasProps> = ({
  token,
  userMovie,
  allMovies,
  onBack,
  onJumpMovie,
  onRefresh,
  onNotify,
}) => {
  const [status, setStatus] = useState<"watched" | "watchlist">(userMovie.status);
  const [rating, setRating] = useState<string>(userMovie.rating != null ? String(userMovie.rating) : "");
  const [quickNote, setQuickNote] = useState(userMovie.quick_note || "");
  const [discoveryUrl, setDiscoveryUrl] = useState(userMovie.discovery_url || "");
  const [watchUrl, setWatchUrl] = useState(userMovie.watch_url || "");
  const [saving, setSaving] = useState(false);

  const draftKey = `cinecanvas:draft:${userMovie.id}`;
  const [blocks, setBlocks] = useState<CanvasBlock[]>([]);
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [editingBlockText, setEditingBlockText] = useState("");
  const [newBlockType, setNewBlockType] = useState<CanvasBlock["block_type"]>("scene");
  const [newBlockTitle, setNewBlockTitle] = useState("");
  const [newBlockContent, setNewBlockContent] = useState("");
  const [linkedMovieId, setLinkedMovieId] = useState("");

  useEffect(() => {
    setStatus(userMovie.status);
    setRating(userMovie.rating != null ? String(userMovie.rating) : "");
    // Restore unsaved local draft if present (Audit #10)
    let initialNote = userMovie.quick_note || "";
    try {
      const savedDraft = localStorage.getItem(draftKey);
      if (savedDraft !== null && savedDraft !== initialNote) {
        initialNote = savedDraft;
      }
    } catch {
      // ignore
    }
    setQuickNote(initialNote);
    setDiscoveryUrl(userMovie.discovery_url || "");
    setWatchUrl(userMovie.watch_url || "");
    const ctrl = new AbortController();
    void loadBlocks(ctrl.signal);
    return () => ctrl.abort();
  }, [userMovie.id]);

  const loadBlocks = async (signal?: AbortSignal) => {
    try {
      const data = await apiRequest<CanvasBlock[]>(`/api/movies/${userMovie.id}/canvas`, token, { signal });
      if (!signal?.aborted) setBlocks(data);
    } catch {
      // ignore aborted/transient
    }
  };

  const handleQuickNoteChange = (val: string) => {
    setQuickNote(val);
    try {
      localStorage.setItem(draftKey, val);
    } catch {
      // ignore
    }
  };

  const handleSaveDiary = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const rNum = rating.trim() ? Number(rating) : null;
      await apiRequest(`/api/movies/${userMovie.id}`, token, {
        method: "PATCH",
        body: JSON.stringify({
          status,
          rating: rNum,
          clear_rating: rating.trim() === "",
          quick_note: quickNote,
          discovery_url: discoveryUrl,
          watch_url: watchUrl,
        }),
      });
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
      await onRefresh();
      onNotify("Đã lưu nhật ký phim! AI đang tự động trích xuất cảm xúc & liên kết nền.");
    } catch (err) {
      onNotify(`Lỗi lưu nhật ký: ${(err as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBlockEdit = async (blockId: string) => {
    if (!editingBlockText.trim()) return;
    await apiRequest(`/api/movies/${userMovie.id}/canvas/blocks/${blockId}`, token, {
      method: "PATCH",
      body: JSON.stringify({ content: editingBlockText.trim() }),
    });
    setEditingBlockId(null);
    setEditingBlockText("");
    await loadBlocks();
    await onRefresh();
    onNotify("Đã cập nhật nội dung thẻ Canvas!");
  };

  const handleRemoveAiSignal = async (field: "liked_aspects" | "disliked_aspects" | "avoidances" | "mood_tags", val: string) => {
    const nextSignals = {
      ...(userMovie.ai_signals || {}),
      [field]: (userMovie.ai_signals?.[field] || []).filter((x) => x !== val),
      user_locked: true,
    };
    await apiRequest(`/api/movies/${userMovie.id}`, token, {
      method: "PATCH",
      body: JSON.stringify({ ai_signals: nextSignals }),
    });
    await onRefresh();
    onNotify("Đã cập nhật lại cách AI hiểu cảm nhận của bạn.");
  };

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlockContent.trim()) return;
    try {
      await apiRequest(`/api/movies/${userMovie.id}/canvas/blocks`, token, {
        method: "POST",
        body: JSON.stringify({
          block_type: newBlockType,
          title: newBlockTitle.trim() || undefined,
          content: newBlockContent.trim(),
          linked_user_movie_id: newBlockType === "movie_ref" && linkedMovieId ? linkedMovieId : undefined,
          pos_x: 340 + (blocks.length % 2) * 260,
          pos_y: 40 + Math.floor(blocks.length / 2) * 160,
        }),
      });
      setNewBlockTitle("");
      setNewBlockContent("");
      setLinkedMovieId("");
      await loadBlocks();
      await onRefresh();
      onNotify("Đã thêm thẻ vào Canvas riêng của phim!");
    } catch (err) {
      onNotify(`Lỗi thêm thẻ: ${(err as Error).message}`);
    }
  };

  const handleDeleteBlock = async (blockId: string) => {
    await apiRequest(`/api/movies/${userMovie.id}/canvas/blocks/${blockId}`, token, { method: "DELETE" });
    await loadBlocks();
  };

  const flowNodes = useMemo<Node[]>(() => {
    const base: Node[] = [
      {
        id: "core-movie",
        position: { x: 24, y: 36 },
        data: {
          label: (
            <div style={{ width: 240, textAlign: "left" }}>
              <div style={{ fontWeight: 700 }}>{userMovie.movie.title_vi}</div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                {userMovie.movie.release_year || ""} · {userMovie.movie.directors.join(", ") || "Điện ảnh"}
              </div>
              {userMovie.quick_note && (
                <p style={{ margin: "8px 0 0", fontSize: "0.82rem", fontStyle: "italic" }}>
                  “{userMovie.quick_note.slice(0, 140)}”
                </p>
              )}
            </div>
          ),
        },
        style: {
          background: "#1b1d33",
          color: "#f5f3ff",
          border: "2px solid #b8a1ff",
          borderRadius: 12,
          padding: 12,
          width: 264,
          boxShadow: "0 0 24px rgba(184, 161, 255, 0.22)",
        },
      },
    ];

    blocks.forEach((b) => {
      const linked = b.linked_user_movie_id ? allMovies.find((m) => m.id === b.linked_user_movie_id) : null;
      base.push({
        id: `block-${b.id}`,
        position: { x: b.pos_x, y: b.pos_y },
        data: {
          label: (
            <div style={{ width: 220, textAlign: "left" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span className="badge badge-neutral">{b.block_type}</span>
                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: 24, padding: "0 6px", fontSize: "0.74rem" }}
                    onClick={() => {
                      setEditingBlockId(b.id);
                      setEditingBlockText(b.content);
                    }}
                  >
                    Sửa
                  </button>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ minHeight: 24, padding: "0 6px" }}
                    onClick={() => void handleDeleteBlock(b.id)}
                  >
                    ×
                  </button>
                </div>
              </div>
              {b.title && <div style={{ fontWeight: 600, marginTop: 4 }}>{b.title}</div>}
              {editingBlockId === b.id ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 6 }}>
                  <textarea
                    className="text-area"
                    rows={3}
                    value={editingBlockText}
                    onChange={(e) => setEditingBlockText(e.target.value)}
                    aria-label="Sửa nội dung thẻ"
                  />
                  <div style={{ display: "flex", gap: 6 }}>
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ minHeight: 26, fontSize: "0.75rem", padding: "2px 8px" }}
                      onClick={() => void handleSaveBlockEdit(b.id)}
                    >
                      Lưu
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ minHeight: 26, fontSize: "0.75rem" }}
                      onClick={() => setEditingBlockId(null)}
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ fontSize: "0.82rem", marginTop: 4, whiteSpace: "pre-wrap" }}>
                  {b.block_type === "link" && isSafeHttpUrl(b.content) ? (
                    <a href={b.content} target="_blank" rel="noopener noreferrer" style={{ color: "#93c5fd" }}>
                      {b.content}
                    </a>
                  ) : (
                    b.content
                  )}
                </div>
              )}
              {linked && (
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ marginTop: 8, width: "100%", minHeight: 28, fontSize: "0.78rem" }}
                  onClick={() => onJumpMovie(linked)}
                >
                  Mở phim: {linked.movie.title_vi} →
                </button>
              )}
            </div>
          ),
        },
        style: {
          background: "#232642",
          color: "#f5f3ff",
          border: "1px solid rgba(127, 224, 214, 0.45)",
          borderRadius: 12,
          padding: 10,
          width: 244,
        },
      });
    });

    return base;
  }, [userMovie, blocks, allMovies, editingBlockId, editingBlockText]);

  const flowEdges = useMemo(
    () =>
      blocks.map((b) => ({
        id: `e-core-${b.id}`,
        source: "core-movie",
        target: `block-${b.id}`,
        style: { stroke: b.block_type === "movie_ref" ? "#fbbf24" : "#8b8d98" },
      })),
    [blocks]
  );

  const handleDragStop = async (_e: unknown, node: Node) => {
    if (!node.id.startsWith("block-")) return;
    const bid = node.id.replace("block-", "");
    await apiRequest(`/api/movies/${userMovie.id}/canvas/blocks/${bid}`, token, {
      method: "PATCH",
      body: JSON.stringify({ pos_x: node.position.x, pos_y: node.position.y }),
    });
  };

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Dreamy Backdrop Sanctuary Header */}
      <div
        style={{
          position: "relative",
          overflow: "hidden",
          borderRadius: "var(--radius-lg)",
          border: "1px solid var(--border-control)",
          padding: "20px 24px",
          background: userMovie.movie.backdrop_url
            ? `linear-gradient(90deg, rgba(15,16,32,0.95) 0%, rgba(15,16,32,0.78) 60%, rgba(27,29,51,0.92) 100%), url(${userMovie.movie.backdrop_url}) center/cover no-repeat`
            : "var(--bg-glass)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
          <button type="button" className="btn-secondary" onClick={onBack}>
            ← Quay lại Thư viện
          </button>
          <div>
            <h1 className="font-display" style={{ margin: 0, fontSize: "1.85rem", lineHeight: 1.2 }}>
              {userMovie.movie.title_vi}{" "}
              <span style={{ color: "var(--text-secondary)", fontWeight: 400, fontSize: "1.25rem" }}>
                ({userMovie.movie.release_year || "?"})
              </span>
            </h1>
            <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
              {userMovie.movie.runtime_minutes && (
                <span className="badge badge-neutral">{userMovie.movie.runtime_minutes} phút</span>
              )}
              {userMovie.movie.directors.length > 0 && (
                <span className="badge badge-meta">{userMovie.movie.directors.join(", ")}</span>
              )}
            </div>
          </div>
        </div>
        <NoctaraMoth mood={saving ? "organizing" : "diary"} size={64} title="Bướm Đêm Nhật Ký" />
      </div>

      {/* Diary & Links Editor (Comfortable Reading/Writing) */}
      <form
        onSubmit={handleSaveDiary}
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
          gap: 16,
          background: "var(--bg-surface)",
          padding: 20,
          borderRadius: "var(--radius-lg)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
            <select
              className="text-input"
              value={status}
              onChange={(e) => setStatus(e.target.value as "watched" | "watchlist")}
              aria-label="Trạng thái xem"
            >
              <option value="watched">Đã xem</option>
              <option value="watchlist">Muốn xem</option>
            </select>
            <input
              type="number"
              step="0.5"
              min="0"
              max="10"
              className="text-input"
              style={{ width: 140 }}
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              placeholder="Điểm (0–10)"
            />
          </div>

          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Bạn nhớ gì về phim này? (1 câu cảm nhận hoặc nhật ký tiếng Việt)</span>
            <textarea
              className="text-area"
              rows={4}
              value={quickNote}
              onChange={(e) => handleQuickNoteChange(e.target.value)}
              placeholder="VD: Đoạn hai người đứng chờ xe làm mình nhớ đến In the Mood for Love. Không thích kết buồn."
            />
          </label>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Nguồn khiến bạn muốn xem phim này (URL bài review / giới thiệu)</span>
            <input
              type="url"
              className="text-input"
              value={discoveryUrl}
              onChange={(e) => setDiscoveryUrl(e.target.value)}
              placeholder="https://..."
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <span>Link trang web đã / sẽ mở xem phim</span>
            <input
              type="url"
              className="text-input"
              value={watchUrl}
              onChange={(e) => setWatchUrl(e.target.value)}
              placeholder="https://..."
            />
          </label>
          <div style={{ display: "flex", gap: 8, marginTop: "auto" }}>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Đang lưu..." : "Lưu nhật ký & Link"}
            </button>
            {isSafeHttpUrl(watchUrl) && (
              <a
                href={watchUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary"
                style={{ textDecoration: "none", display: "inline-flex", alignItems: "center" }}
              >
                Mở link xem ↗
              </a>
            )}
          </div>
        </div>
      </form>

      {/* AI-Understood Signals (Editable by User) */}
      {(userMovie.ai_signals?.liked_aspects?.length ||
        userMovie.ai_signals?.avoidances?.length ||
        userMovie.ai_signals?.mood_tags?.length) ? (
        <div
          style={{
            background: "var(--bg-surface)",
            padding: 14,
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--border-subtle)",
            display: "flex",
            gap: 8,
            flexWrap: "wrap",
            alignItems: "center",
          }}
        >
          <span style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            AI hiểu từ nhật ký (bấm × nếu AI hiểu sai):
          </span>
          {(userMovie.ai_signals.liked_aspects || []).map((t) => (
            <button
              key={`like-${t}`}
              type="button"
              className="badge badge-pos"
              style={{ border: "none", minHeight: 26 }}
              onClick={() => void handleRemoveAiSignal("liked_aspects", t)}
            >
              Thích: {t} ×
            </button>
          ))}
          {(userMovie.ai_signals.avoidances || []).map((t) => (
            <button
              key={`av-${t}`}
              type="button"
              className="badge"
              style={{ background: "var(--danger-bg)", color: "var(--danger-fg)", border: "none", minHeight: 26 }}
              onClick={() => void handleRemoveAiSignal("avoidances", t)}
            >
              Tránh: {t} ×
            </button>
          ))}
          {(userMovie.ai_signals.mood_tags || []).map((t) => (
            <button
              key={`mood-${t}`}
              type="button"
              className="badge badge-ai"
              style={{ border: "none", minHeight: 26 }}
              onClick={() => void handleRemoveAiSignal("mood_tags", t)}
            >
              Không khí: {t} ×
            </button>
          ))}
        </div>
      ) : null}

      {/* Add Card Form for Movie Detail Canvas */}
      <form
        onSubmit={handleAddBlock}
        style={{
          display: "flex",
          gap: 8,
          flexWrap: "wrap",
          alignItems: "center",
          background: "var(--bg-surface)",
          padding: 12,
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <select
          className="text-input"
          value={newBlockType}
          onChange={(e) => setNewBlockType(e.target.value as CanvasBlock["block_type"])}
          aria-label="Loại thẻ"
        >
          <option value="scene">Phân cảnh đáng nhớ</option>
          <option value="note">Ghi chú cảm nhận</option>
          <option value="quote">Lời thoại / Trích dẫn</option>
          <option value="link">Link bài phân tích</option>
          <option value="movie_ref">Liên kết sang phim khác</option>
        </select>
        <input
          type="text"
          className="text-input"
          value={newBlockTitle}
          onChange={(e) => setNewBlockTitle(e.target.value)}
          placeholder="Tiêu đề ngắn (tùy chọn)"
          style={{ width: 180 }}
        />
        <input
          type="text"
          className="text-input"
          style={{ flex: "1 1 220px" }}
          value={newBlockContent}
          onChange={(e) => setNewBlockContent(e.target.value)}
          placeholder={newBlockType === "link" ? "https://..." : "Nội dung phân cảnh / cảm nhận..."}
        />
        {newBlockType === "movie_ref" && (
          <select
            className="text-input"
            value={linkedMovieId}
            onChange={(e) => setLinkedMovieId(e.target.value)}
            aria-label="Chọn phim liên kết"
          >
            <option value="">-- Chọn phim trong thư viện --</option>
            {allMovies
              .filter((m) => m.id !== userMovie.id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.movie.title_vi} ({m.movie.release_year || "?"})
                </option>
              ))}
          </select>
        )}
        <button type="submit" className="btn-primary">
          + Thêm thẻ Canvas
        </button>
      </form>

      {/* Pre-built Interactive Movie Detail Canvas */}
      <div className="canvas-shell" style={{ height: 420, minHeight: 380 }}>
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          fitView
          onNodeDragStop={handleDragStop}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="#2a2a38" gap={18} />
          <Controls />
        </ReactFlow>
      </div>
    </section>
  );
};
