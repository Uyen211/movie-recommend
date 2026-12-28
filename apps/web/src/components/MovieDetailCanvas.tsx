import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Background,
  Controls,
  Edge,
  MiniMap,
  Node,
  ReactFlow,
  ReactFlowProvider,
  useNodesState,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { apiRequest, CanvasBlock, MovieLink, UserMovie } from "../lib/api";
import { isSafeHttpUrl } from "../lib/viText";
import { NoctaraMoth } from "./NoctaraMoth";

interface MovieDetailCanvasProps {
  token: string;
  userMovie: UserMovie;
  allMovies: UserMovie[];
  links: MovieLink[];
  onBack: () => void;
  onJumpMovie: (um: UserMovie) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const BLOCK_TYPE_LABELS: Record<CanvasBlock["block_type"], string> = {
  scene: "Phân cảnh đáng nhớ",
  quote: "Lời thoại / Trích dẫn",
  link: "Link bài phân tích",
  note: "Ghi chú cảm nhận",
  movie_ref: "Liên kết sang phim khác",
};

const MovieDetailCanvasInner: React.FC<MovieDetailCanvasProps> = ({
  token,
  userMovie,
  allMovies,
  links,
  onBack,
  onJumpMovie,
  onRefresh,
  onNotify,
}) => {
  const { fitView } = useReactFlow();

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

  // Floating composer state (triggered from Floating Bottom Dock)
  const [composerType, setComposerType] = useState<CanvasBlock["block_type"] | null>(null);
  const [newBlockTitle, setNewBlockTitle] = useState("");
  const [newBlockContent, setNewBlockContent] = useState("");
  const [linkedMovieId, setLinkedMovieId] = useState("");
  const [newSignalText, setNewSignalText] = useState("");
  const [newSignalField, setNewSignalField] = useState<"liked_aspects" | "avoidances" | "mood_tags">("liked_aspects");

  // Local positions for system cards so user can drag them around freely
  const [pinnedPos, setPinnedPos] = useState<Record<string, { x: number; y: number }>>({});

  useEffect(() => {
    setStatus(userMovie.status);
    setRating(userMovie.rating != null ? String(userMovie.rating) : "");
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
    setPinnedPos({});
    setComposerType(null);
    setEditingBlockId(null);

    const ctrl = new AbortController();
    void loadBlocks(ctrl.signal);
    return () => ctrl.abort();
  }, [userMovie.id]);

  const loadBlocks = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const data = await apiRequest<CanvasBlock[]>(`/api/movies/${userMovie.id}/canvas`, token, { signal });
        if (!signal?.aborted) setBlocks(data);
      } catch {
        // ignore transient/abort
      }
    },
    [userMovie.id, token]
  );

  const handleQuickNoteChange = useCallback(
    (val: string) => {
      setQuickNote(val);
      try {
        localStorage.setItem(draftKey, val);
      } catch {
        // ignore
      }
    },
    [draftKey]
  );

  const handleSaveDiary = useCallback(async () => {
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
  }, [userMovie.id, token, status, rating, quickNote, discoveryUrl, watchUrl, draftKey, onRefresh, onNotify]);

  const handleRemoveAiSignal = useCallback(
    async (field: "liked_aspects" | "disliked_aspects" | "avoidances" | "mood_tags", val: string) => {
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
    },
    [userMovie.id, userMovie.ai_signals, token, onRefresh, onNotify]
  );

  const handleAddAiSignal = useCallback(async () => {
    const clean = newSignalText.trim();
    if (!clean) return;
    const current = userMovie.ai_signals?.[newSignalField] || [];
    if (current.includes(clean)) {
      setNewSignalText("");
      return;
    }
    const nextSignals = {
      ...(userMovie.ai_signals || {}),
      [newSignalField]: [...current, clean],
      user_locked: true,
    };
    await apiRequest(`/api/movies/${userMovie.id}`, token, {
      method: "PATCH",
      body: JSON.stringify({ ai_signals: nextSignals }),
    });
    setNewSignalText("");
    await onRefresh();
    onNotify("Đã bổ sung tín hiệu để AI hiểu đúng gu của bạn hơn.");
  }, [newSignalText, newSignalField, userMovie.id, userMovie.ai_signals, token, onRefresh, onNotify]);

  const handleSaveBlockEdit = useCallback(
    async (blockId: string) => {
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
    },
    [editingBlockText, userMovie.id, token, loadBlocks, onRefresh, onNotify]
  );

  const handleDeleteBlock = useCallback(
    async (blockId: string) => {
      await apiRequest(`/api/movies/${userMovie.id}/canvas/blocks/${blockId}`, token, { method: "DELETE" });
      await loadBlocks();
      await onRefresh();
    },
    [userMovie.id, token, loadBlocks, onRefresh]
  );

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!composerType || !newBlockContent.trim()) return;
    try {
      await apiRequest(`/api/movies/${userMovie.id}/canvas/blocks`, token, {
        method: "POST",
        body: JSON.stringify({
          block_type: composerType,
          title: newBlockTitle.trim() || undefined,
          content: newBlockContent.trim(),
          linked_user_movie_id: composerType === "movie_ref" && linkedMovieId ? linkedMovieId : undefined,
          pos_x: 390 + (blocks.length % 2) * 280,
          pos_y: 340 + Math.floor(blocks.length / 2) * 185,
        }),
      });
      setNewBlockTitle("");
      setNewBlockContent("");
      setLinkedMovieId("");
      setComposerType(null);
      await loadBlocks();
      await onRefresh();
      onNotify("Đã đặt thẻ mới lên Canvas của phim!");
    } catch (err) {
      onNotify(`Lỗi thêm thẻ: ${(err as Error).message}`);
    }
  };

  // Related movies from Library links (metadata, user_note, ai_inferred)
  const relatedLinks = useMemo(() => {
    const movieMap = new Map(allMovies.map((m) => [m.id, m]));
    const items: Array<{ link: MovieLink; other: UserMovie }> = [];
    const seen = new Set<string>();
    for (const l of links) {
      if (l.hidden) continue;
      let otherId: string | null = null;
      if (l.source_user_movie_id === userMovie.id) otherId = l.target_user_movie_id;
      else if (l.target_user_movie_id === userMovie.id) otherId = l.source_user_movie_id;
      if (!otherId || seen.has(otherId)) continue;
      const other = movieMap.get(otherId);
      if (other) {
        seen.add(otherId);
        items.push({ link: l, other });
      }
    }
    return items.slice(0, 6);
  }, [links, allMovies, userMovie.id]);

  // Build rich pre-populated nodes
  const computedNodes = useMemo<Node[]>(() => {
    const pos = (id: string, fallback: { x: number; y: number }) => pinnedPos[id] || fallback;
    const result: Node[] = [];

    // 1. Center Hero Poster Movie Node
    result.push({
      id: "core-movie",
      position: pos("core-movie", { x: 400, y: 76 }),
      data: {
        label: (
          <div className="mc-node mc-node--hero" style={{ width: 292 }}>
            <div style={{ display: "flex", gap: 12, padding: 14 }}>
              <div
                style={{
                  width: 92,
                  height: 138,
                  borderRadius: 10,
                  overflow: "hidden",
                  flexShrink: 0,
                  background: "#232642",
                  boxShadow: "0 10px 24px rgba(0,0,0,0.5)",
                }}
              >
                {userMovie.movie.poster_url ? (
                  <img
                    src={userMovie.movie.poster_url}
                    alt={userMovie.movie.title_vi}
                    style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                  />
                ) : (
                  <div className="poster-fallback">{userMovie.movie.title_vi}</div>
                )}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: 1, minWidth: 0 }}>
                <div className="font-display" style={{ fontSize: "1.3rem", fontWeight: 700, lineHeight: 1.18 }}>
                  {userMovie.movie.title_vi}
                </div>
                <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                  {userMovie.movie.release_year || "?"}
                  {userMovie.movie.runtime_minutes ? ` · ${userMovie.movie.runtime_minutes}p` : ""}
                </div>
                {userMovie.movie.directors.length > 0 && (
                  <div style={{ fontSize: "0.78rem", color: "var(--accent-mint)" }}>
                    {userMovie.movie.directors.slice(0, 2).join(", ")}
                  </div>
                )}
                <div className="nodrag nopan" style={{ display: "flex", gap: 6, marginTop: "auto" }}>
                  <select
                    className="text-input"
                    style={{ flex: 1, padding: "4px 6px", fontSize: "0.76rem", minHeight: 30 }}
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
                    style={{ width: 64, padding: "4px 6px", fontSize: "0.76rem", minHeight: 30 }}
                    value={rating}
                    onChange={(e) => setRating(e.target.value)}
                    placeholder="Điểm"
                    aria-label="Điểm phim"
                  />
                </div>
              </div>
            </div>
          </div>
        ),
      },
      style: { background: "transparent", border: "none", padding: 0, width: 292 },
    });

    // 2. Left Diary Card (Inline editable!)
    result.push({
      id: "diary-card",
      position: pos("diary-card", { x: 24, y: 56 }),
      data: {
        label: (
          <div className="mc-node mc-node--diary" style={{ width: 320 }}>
            <div className="mc-node-header">
              <span>✎ Nhật ký &amp; Cảm nhận</span>
              <span style={{ color: "var(--accent-mint)", fontSize: "0.7rem" }}>
                {saving ? "Đang lưu..." : "Sửa tại chỗ"}
              </span>
            </div>
            <div className="mc-node-body nodrag nopan" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <textarea
                className="text-area"
                rows={4}
                style={{ width: "100%", fontSize: "0.85rem", resize: "vertical" }}
                value={quickNote}
                onChange={(e) => handleQuickNoteChange(e.target.value)}
                placeholder="VD: Đoạn hai người đứng chờ xe làm mình nhớ đến In the Mood for Love. Không thích kết buồn."
                aria-label="Nhật ký cảm nhận phim"
              />
              <button
                type="button"
                className="btn-primary"
                style={{ width: "100%", minHeight: 34, fontSize: "0.82rem" }}
                disabled={saving}
                onClick={() => void handleSaveDiary()}
              >
                {saving ? "Đang lưu..." : "Lưu nhật ký & Link"}
              </button>
            </div>
          </div>
        ),
      },
      style: { background: "transparent", border: "none", padding: 0, width: 320 },
    });

    // 3. Bottom-Left Links Card (Discovery URL + Watch URL)
    result.push({
      id: "links-card",
      position: pos("links-card", { x: 24, y: 318 }),
      data: {
        label: (
          <div className="mc-node" style={{ width: 320 }}>
            <div className="mc-node-header">
              <span>↗ Nguồn &amp; Link xem</span>
            </div>
            <div className="mc-node-body nodrag nopan" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                <span>Nguồn khiến muốn xem (review / bài viết)</span>
                <input
                  type="url"
                  className="text-input"
                  style={{ fontSize: "0.8rem", padding: "6px 8px" }}
                  value={discoveryUrl}
                  onChange={(e) => setDiscoveryUrl(e.target.value)}
                  placeholder="https://..."
                />
              </label>
              <label style={{ display: "flex", flexDirection: "column", gap: 3, fontSize: "0.76rem", color: "var(--text-secondary)" }}>
                <span>Link mở xem phim</span>
                <input
                  type="url"
                  className="text-input"
                  style={{ fontSize: "0.8rem", padding: "6px 8px" }}
                  value={watchUrl}
                  onChange={(e) => setWatchUrl(e.target.value)}
                  placeholder="https://..."
                />
              </label>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {isSafeHttpUrl(discoveryUrl) && (
                  <a
                    href={discoveryUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="badge badge-ai"
                    style={{ textDecoration: "none" }}
                  >
                    Mở nguồn bài ↗
                  </a>
                )}
                {isSafeHttpUrl(watchUrl) && (
                  <a
                    href={watchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="badge badge-pos"
                    style={{ textDecoration: "none" }}
                  >
                    Mở link xem ↗
                  </a>
                )}
              </div>
            </div>
          </div>
        ),
      },
      style: { background: "transparent", border: "none", padding: 0, width: 320 },
    });

    // 4. Top-Right AI Signals Card
    const hasSignals = Boolean(
      userMovie.ai_signals?.liked_aspects?.length ||
        userMovie.ai_signals?.disliked_aspects?.length ||
        userMovie.ai_signals?.avoidances?.length ||
        userMovie.ai_signals?.mood_tags?.length
    );
    result.push({
      id: "ai-signals-card",
      position: pos("ai-signals-card", { x: 748, y: 40 }),
      data: {
        label: (
          <div className="mc-node" style={{ width: 296 }}>
            <div className="mc-node-header">
              <span>✦ AI hiểu từ nhật ký</span>
              <span style={{ fontSize: "0.68rem", color: "var(--accent-lavender)" }}>Thêm / xóa tự do</span>
            </div>
            <div className="mc-node-body nodrag nopan" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {!hasSignals ? (
                  <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
                    Ghi 1 câu cảm nhận bên trái — AI sẽ tự hiểu gu, không khí và điều bạn muốn tránh.
                  </div>
                ) : (
                  <>
                    {(userMovie.ai_signals.liked_aspects || []).map((t) => (
                      <button
                        key={`like-${t}`}
                        type="button"
                        className="badge badge-pos"
                        style={{ border: "none", minHeight: 24 }}
                        onClick={() => void handleRemoveAiSignal("liked_aspects", t)}
                      >
                        Thích: {t} ×
                      </button>
                    ))}
                    {(userMovie.ai_signals.disliked_aspects || []).map((t) => (
                      <button
                        key={`dis-${t}`}
                        type="button"
                        className="badge badge-neutral"
                        style={{ minHeight: 24 }}
                        onClick={() => void handleRemoveAiSignal("disliked_aspects", t)}
                      >
                        Chưa ưng: {t} ×
                      </button>
                    ))}
                    {(userMovie.ai_signals.avoidances || []).map((t) => (
                      <button
                        key={`av-${t}`}
                        type="button"
                        className="badge"
                        style={{ background: "var(--danger-bg)", color: "var(--danger-fg)", border: "none", minHeight: 24 }}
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
                        style={{ border: "none", minHeight: 24 }}
                        onClick={() => void handleRemoveAiSignal("mood_tags", t)}
                      >
                        {t} ×
                      </button>
                    ))}
                  </>
                )}
              </div>
              <div style={{ display: "flex", gap: 5 }}>
                <select
                  className="text-input"
                  style={{ width: 82, padding: "4px 6px", fontSize: "0.74rem", minHeight: 30 }}
                  value={newSignalField}
                  onChange={(e) => setNewSignalField(e.target.value as "liked_aspects" | "avoidances" | "mood_tags")}
                  aria-label="Loại tín hiệu AI"
                >
                  <option value="liked_aspects">Thích</option>
                  <option value="avoidances">Tránh</option>
                  <option value="mood_tags">Không khí</option>
                </select>
                <input
                  type="text"
                  className="text-input"
                  style={{ flex: 1, minWidth: 0, padding: "4px 8px", fontSize: "0.76rem", minHeight: 30 }}
                  value={newSignalText}
                  onChange={(e) => setNewSignalText(e.target.value)}
                  placeholder="Thêm tag..."
                  aria-label="Thêm tín hiệu AI"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handleAddAiSignal();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  style={{ minHeight: 30, padding: "2px 10px", fontSize: "0.78rem" }}
                  onClick={() => void handleAddAiSignal()}
                >
                  +
                </button>
              </div>
            </div>
          </div>
        ),
      },
      style: { background: "transparent", border: "none", padding: 0, width: 296 },
    });

    // 5. Right Linked Movies Constellation (clickable to jump to that movie's canvas!)
    relatedLinks.forEach(({ link, other }, idx) => {
      const nid = `linked-${other.id}`;
      const badgeClass =
        link.link_source === "user_note"
          ? "badge-ai"
          : link.link_source === "metadata"
          ? "badge-meta"
          : "badge-neutral";
      const sourceText =
        link.link_source === "user_note"
          ? "Bạn từng liên hệ"
          : link.link_source === "metadata"
          ? "Dữ kiện phim"
          : "AI gợi ý liên hệ";

      result.push({
        id: nid,
        position: pos(nid, { x: 748 + (idx % 2) * 280, y: 224 + Math.floor(idx / 2) * 165 }),
        data: {
          label: (
            <div className="mc-node mc-node--linked" style={{ width: 260 }}>
              <div style={{ display: "flex", gap: 10, padding: 11 }}>
                <div
                  style={{
                    width: 50,
                    height: 74,
                    borderRadius: 8,
                    overflow: "hidden",
                    flexShrink: 0,
                    background: "#232642",
                  }}
                >
                  {other.movie.poster_url ? (
                    <img
                      src={other.movie.poster_url}
                      alt={other.movie.title_vi}
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    />
                  ) : (
                    <div className="poster-fallback" style={{ fontSize: "0.7rem" }}>
                      {other.movie.title_vi}
                    </div>
                  )}
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1, minWidth: 0 }}>
                  <span className={`badge ${badgeClass}`} style={{ alignSelf: "flex-start", fontSize: "0.68rem" }}>
                    {sourceText}
                  </span>
                  <div style={{ fontWeight: 700, fontSize: "0.88rem", lineHeight: 1.25 }}>{other.movie.title_vi}</div>
                  {link.evidence && (
                    <button
                      type="button"
                      className="btn-ghost nodrag nopan"
                      style={{
                        textAlign: "left",
                        padding: "2px 0",
                        minHeight: 24,
                        fontSize: "0.74rem",
                        color: "var(--text-secondary)",
                        fontStyle: "italic",
                      }}
                      onClick={() => onJumpMovie(other)}
                    >
                      “{link.evidence.slice(0, 80)}”
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-ghost nodrag nopan"
                    style={{
                      alignSelf: "flex-start",
                      minHeight: 24,
                      padding: "2px 6px",
                      fontSize: "0.74rem",
                      color: "var(--accent-mint)",
                    }}
                    onClick={() => onJumpMovie(other)}
                  >
                    Mở Canvas phim →
                  </button>
                </div>
              </div>
            </div>
          ),
        },
        style: { background: "transparent", border: "none", padding: 0, width: 260 },
      });
    });

    // 6. User Freeform Memory Blocks (Scene, Quote, Link, Note, Movie Ref)
    blocks.forEach((b, idx) => {
      const linked = b.linked_user_movie_id ? allMovies.find((m) => m.id === b.linked_user_movie_id) : null;
      const defaultX = 380 + (idx % 3) * 276;
      const defaultY = 350 + Math.floor(idx / 3) * 188;
      result.push({
        id: `block-${b.id}`,
        position: pinnedPos[`block-${b.id}`] || { x: b.pos_x || defaultX, y: b.pos_y || defaultY },
        data: {
          label: (
            <div className="mc-node" style={{ width: 256 }}>
              <div className="mc-node-header">
                <span className="badge badge-ai" style={{ fontSize: "0.68rem", textTransform: "none" }}>
                  {BLOCK_TYPE_LABELS[b.block_type] || b.block_type}
                </span>
                <div className="nodrag nopan" style={{ display: "flex", gap: 4 }}>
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
                    aria-label="Xóa thẻ"
                    onClick={() => void handleDeleteBlock(b.id)}
                  >
                    ×
                  </button>
                </div>
              </div>
              <div className="mc-node-body nodrag nopan">
                {b.title && <div style={{ fontWeight: 700, marginBottom: 4, fontSize: "0.9rem" }}>{b.title}</div>}
                {editingBlockId === b.id ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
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
                        style={{ minHeight: 28, fontSize: "0.76rem", padding: "2px 10px" }}
                        onClick={() => void handleSaveBlockEdit(b.id)}
                      >
                        Lưu
                      </button>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ minHeight: 28, fontSize: "0.76rem" }}
                        onClick={() => setEditingBlockId(null)}
                      >
                        Hủy
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    style={{
                      fontSize: "0.84rem",
                      whiteSpace: "pre-wrap",
                      lineHeight: 1.5,
                      fontStyle: b.block_type === "quote" ? "italic" : "normal",
                    }}
                  >
                    {b.block_type === "link" && isSafeHttpUrl(b.content) ? (
                      <a href={b.content} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-mint)" }}>
                        {b.content} ↗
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
                    style={{ marginTop: 10, width: "100%", minHeight: 30, fontSize: "0.78rem" }}
                    onClick={() => onJumpMovie(linked)}
                  >
                    Mở phim: {linked.movie.title_vi} →
                  </button>
                )}
              </div>
            </div>
          ),
        },
        style: { background: "transparent", border: "none", padding: 0, width: 256 },
      });
    });

    return result;
  }, [
    userMovie,
    status,
    rating,
    quickNote,
    discoveryUrl,
    watchUrl,
    saving,
    blocks,
    allMovies,
    relatedLinks,
    editingBlockId,
    editingBlockText,
    newSignalText,
    newSignalField,
    pinnedPos,
    handleQuickNoteChange,
    handleSaveDiary,
    handleRemoveAiSignal,
    handleAddAiSignal,
    handleSaveBlockEdit,
    handleDeleteBlock,
    onJumpMovie,
  ]);

  const [nodes, setNodes, onNodesChange] = useNodesState(computedNodes);

  useEffect(() => {
    setNodes(computedNodes);
  }, [computedNodes, setNodes]);

  const flowEdges = useMemo<Edge[]>(() => {
    const edges: Edge[] = [
      {
        id: "e-diary-core",
        source: "diary-card",
        target: "core-movie",
        style: { stroke: "rgba(127, 224, 214, 0.55)", strokeWidth: 1.5 },
      },
      {
        id: "e-links-core",
        source: "links-card",
        target: "core-movie",
        style: { stroke: "rgba(184, 161, 255, 0.35)", strokeDasharray: "4 4" },
      },
      {
        id: "e-core-ai",
        source: "core-movie",
        target: "ai-signals-card",
        style: { stroke: "rgba(184, 161, 255, 0.55)", strokeWidth: 1.5 },
      },
    ];

    relatedLinks.forEach(({ link, other }) => {
      edges.push({
        id: `e-rel-${other.id}`,
        source: "core-movie",
        target: `linked-${other.id}`,
        label: link.label || (link.link_source === "user_note" ? "Bạn từng liên hệ" : "Liên quan"),
        animated: link.link_source === "user_note",
        labelStyle: { fill: "#f5f3ff", fontSize: 11, fontWeight: 600 },
        labelBgStyle: { fill: "#1b1d33", fillOpacity: 0.92 },
        style: {
          stroke:
            link.link_source === "user_note"
              ? "#b8a1ff"
              : link.link_source === "metadata"
              ? "#7fe0d6"
              : "rgba(167, 169, 190, 0.5)",
          strokeWidth: link.link_source === "user_note" ? 2.2 : 1.6,
          strokeDasharray: link.link_source === "ai_inferred" ? "5 5" : undefined,
        },
      });
    });

    blocks.forEach((b) => {
      edges.push({
        id: `e-core-block-${b.id}`,
        source: "core-movie",
        target: `block-${b.id}`,
        style: {
          stroke: b.block_type === "movie_ref" ? "#b8a1ff" : "rgba(127, 224, 214, 0.5)",
          strokeWidth: 1.5,
        },
      });
    });

    return edges;
  }, [relatedLinks, blocks]);

  const handleDragStop = async (_e: unknown, node: Node) => {
    setPinnedPos((prev) => ({ ...prev, [node.id]: node.position }));
    if (!node.id.startsWith("block-")) return;
    const bid = node.id.replace("block-", "");
    await apiRequest(`/api/movies/${userMovie.id}/canvas/blocks/${bid}`, token, {
      method: "PATCH",
      body: JSON.stringify({ pos_x: node.position.x, pos_y: node.position.y }),
    });
  };

  return (
    <section className="movie-canvas-stage" aria-label={`Canvas riêng của phim ${userMovie.movie.title_vi}`}>
      {/* Ambient Blurred Film Backdrop */}
      {(userMovie.movie.backdrop_url || userMovie.movie.poster_url) && (
        <div
          className="movie-canvas-backdrop"
          style={{ backgroundImage: `url(${userMovie.movie.backdrop_url || userMovie.movie.poster_url})` }}
          aria-hidden="true"
        />
      )}

      {/* Floating Glass Top Bar */}
      <div className="movie-canvas-topbar">
        <div className="movie-canvas-pill">
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 32, padding: "4px 10px", color: "var(--text-primary)" }}
            onClick={onBack}
          >
            ← Quay lại Thư viện
          </button>
          <span style={{ color: "var(--border-control)" }}>|</span>
          <span className="font-display" style={{ fontSize: "1.2rem", fontWeight: 700 }}>
            {userMovie.movie.title_vi}
          </span>
          <span style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
            ({userMovie.movie.release_year || "?"})
          </span>
        </div>

        <div className="movie-canvas-pill">
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 30, fontSize: "0.8rem" }}
            onClick={() => {
              setPinnedPos({});
              window.setTimeout(() => fitView({ padding: 0.16, duration: 360 }), 40);
            }}
          >
            Căn lại bố cục
          </button>
          <NoctaraMoth mood={saving ? "organizing" : "diary"} size={36} title="Bướm Đêm Nhật Ký" />
        </div>
      </div>

      {/* Full-Viewport Interactive React Flow Canvas */}
      <ReactFlow
        nodes={nodes}
        edges={flowEdges}
        onNodesChange={onNodesChange}
        onNodeDragStop={handleDragStop}
        fitView
        fitViewOptions={{ padding: 0.22 }}
        minZoom={0.4}
        maxZoom={1.6}
        proOptions={{ hideAttribution: true }}
        style={{ position: "relative", zIndex: 1 }}
      >
        <Background color="rgba(184, 161, 255, 0.14)" gap={24} size={1.2} />
        <Controls position="bottom-left" />
        <MiniMap
          position="bottom-right"
          nodeColor="#b8a1ff"
          maskColor="rgba(15, 16, 32, 0.72)"
          style={{ background: "rgba(27, 29, 51, 0.85)", border: "1px solid rgba(184, 161, 255, 0.28)", borderRadius: 10 }}
        />
      </ReactFlow>

      {/* Floating Glass Composer Popover (above Bottom Dock) */}
      {composerType && (
        <form className="movie-canvas-composer" onSubmit={handleAddBlock}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <strong style={{ fontSize: "0.92rem", color: "var(--accent-mint)" }}>
              + Thêm {BLOCK_TYPE_LABELS[composerType]}
            </strong>
            <button
              type="button"
              className="btn-ghost"
              style={{ minHeight: 28, padding: "0 8px" }}
              onClick={() => setComposerType(null)}
              aria-label="Đóng hộp thêm thẻ"
            >
              ×
            </button>
          </div>
          <input
            type="text"
            className="text-input"
            value={newBlockTitle}
            onChange={(e) => setNewBlockTitle(e.target.value)}
            placeholder="Tiêu đề ngắn (tùy chọn)"
          />
          <input
            type="text"
            className="text-input"
            value={newBlockContent}
            onChange={(e) => setNewBlockContent(e.target.value)}
            placeholder={
              composerType === "link"
                ? "https://..."
                : composerType === "quote"
                ? "Nhập câu thoại hoặc trích dẫn..."
                : "Nội dung phân cảnh / cảm nhận..."
            }
            autoFocus
          />
          {composerType === "movie_ref" && (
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
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button type="button" className="btn-ghost" onClick={() => setComposerType(null)}>
              Hủy
            </button>
            <button type="submit" className="btn-primary">
              + Thêm thẻ Canvas
            </button>
          </div>
        </form>
      )}

      {/* Floating Glass Bottom Dock (Obsidian Canvas / Milanote inspired) */}
      <div className="movie-canvas-dock" role="toolbar" aria-label="Công cụ thêm thẻ lên Canvas phim">
        <button
          type="button"
          className={`dock-btn ${composerType === "scene" ? "active" : ""}`}
          onClick={() => setComposerType((c) => (c === "scene" ? null : "scene"))}
        >
          ✦ Phân cảnh
        </button>
        <button
          type="button"
          className={`dock-btn ${composerType === "quote" ? "active" : ""}`}
          onClick={() => setComposerType((c) => (c === "quote" ? null : "quote"))}
        >
          ❝ Trích dẫn
        </button>
        <button
          type="button"
          className={`dock-btn ${composerType === "link" ? "active" : ""}`}
          onClick={() => setComposerType((c) => (c === "link" ? null : "link"))}
        >
          ↗ Link phân tích
        </button>
        <button
          type="button"
          className={`dock-btn ${composerType === "movie_ref" ? "active" : ""}`}
          onClick={() => setComposerType((c) => (c === "movie_ref" ? null : "movie_ref"))}
        >
          ◈ Nối phim khác
        </button>
        <button
          type="button"
          className={`dock-btn ${composerType === "note" ? "active" : ""}`}
          onClick={() => setComposerType((c) => (c === "note" ? null : "note"))}
        >
          ✎ Ghi chú
        </button>
      </div>
    </section>
  );
};

export const MovieDetailCanvas: React.FC<MovieDetailCanvasProps> = (props) => (
  <ReactFlowProvider>
    <MovieDetailCanvasInner {...props} />
  </ReactFlowProvider>
);
