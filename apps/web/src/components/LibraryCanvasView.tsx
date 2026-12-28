import React, { useMemo, useState } from "react";
import {
  Background,
  Controls,
  Edge,
  MiniMap,
  Node,
  ReactFlow,
  NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import {
  apiRequest,
  Folder,
  FolderItem,
  LibraryCanvasPayload,
  PatchPreviewResponse,
  UserMovie,
} from "../lib/api";

interface LibraryCanvasViewProps {
  token: string;
  data: LibraryCanvasPayload;
  focusFolderId?: string | null;
  onRefresh: () => Promise<void>;
  onOpenMovie: (um: UserMovie) => void;
  onNotify: (msg: string, undoLogId?: string) => void;
}

const MoviePosterNode: React.FC<NodeProps> = ({ data }) => {
  const d = data as {
    userMovie: UserMovie;
    pinned: boolean;
    reason?: string | null;
    onOpen: () => void;
    onRemove?: () => void;
  };
  return (
    <div
      style={{
        width: 152,
        background: "var(--bg-surface)",
        border: d.pinned ? "2px solid #fbbf24" : "1px solid var(--border-control)",
        borderRadius: 8,
        overflow: "hidden",
        color: "var(--text-primary)",
      }}
    >
      <div style={{ height: 118, background: "var(--bg-elevated)", overflow: "hidden" }}>
        {d.userMovie.movie.poster_url ? (
          <img
            src={d.userMovie.movie.poster_url}
            alt={d.userMovie.movie.title_vi}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <div className="poster-fallback">{d.userMovie.movie.title_vi}</div>
        )}
      </div>
      <div style={{ padding: "6px 8px" }}>
        <div style={{ fontWeight: 600, fontSize: "0.78rem", lineHeight: 1.3 }}>
          {d.userMovie.movie.title_vi}
        </div>
        <div style={{ fontSize: "0.7rem", color: "var(--text-secondary)" }}>
          {d.userMovie.movie.release_year || ""} {d.pinned ? "· Đã ghim" : ""}
        </div>
        <div style={{ display: "flex", gap: 4, marginTop: 6 }}>
          <button
            type="button"
            className="btn-secondary"
            style={{ minHeight: 26, fontSize: "0.72rem", padding: "2px 6px", flex: 1 }}
            onClick={(e) => {
              e.stopPropagation();
              d.onOpen();
            }}
          >
            Mở phim
          </button>
          {d.onRemove && (
            <button
              type="button"
              className="btn-ghost"
              style={{ minHeight: 26, fontSize: "0.72rem", padding: "2px 6px" }}
              title="Bỏ khỏi thư mục (Auto-Organize sẽ không thêm lại)"
              onClick={(e) => {
                e.stopPropagation();
                d.onRemove?.();
              }}
            >
              ×
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const FolderGroupNode: React.FC<NodeProps> = ({ data }) => {
  const d = data as { folder: Folder; count: number; onRename: () => void; onDelete: () => void };
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        background: "rgba(23, 23, 31, 0.72)",
        border: d.folder.pinned ? "2px solid #fbbf24" : "1px solid var(--border-control)",
        borderRadius: 12,
        padding: 10,
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <div>
          <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>{d.folder.name}</span>{" "}
          <span className="badge badge-neutral">{d.count} phim</span>{" "}
          <span className={`badge ${d.folder.origin === "auto_semantic" ? "badge-ai" : "badge-meta"}`}>
            {d.folder.origin === "manual"
              ? "Thủ công"
              : d.folder.origin === "ai_patch"
              ? "AI đã duyệt"
              : d.folder.origin === "auto_semantic"
              ? "AI ngữ nghĩa"
              : "Metadata"}
          </span>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 28, fontSize: "0.76rem" }}
            onClick={(e) => {
              e.stopPropagation();
              d.onRename();
            }}
          >
            Đổi tên
          </button>
          <button
            type="button"
            className="btn-ghost"
            style={{ minHeight: 28, fontSize: "0.76rem", color: "var(--danger-fg)" }}
            onClick={(e) => {
              e.stopPropagation();
              d.onDelete();
            }}
          >
            Xóa
          </button>
        </div>
      </div>
    </div>
  );
};

const nodeTypes = {
  moviePoster: MoviePosterNode,
  folderGroup: FolderGroupNode,
};

export const LibraryCanvasView: React.FC<LibraryCanvasViewProps> = ({
  token,
  data,
  onRefresh,
  onOpenMovie,
  onNotify,
}) => {
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [aiPrompt, setAiPrompt] = useState("");
  const [isComposing, setIsComposing] = useState(false);
  const [preview, setPreview] = useState<PatchPreviewResponse | null>(null);
  const [previewIdemKey, setPreviewIdemKey] = useState<string>("");
  const [aiBusy, setAiBusy] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");
  const [assignFolderId, setAssignFolderId] = useState("");
  const [assignMovieId, setAssignMovieId] = useState("");
  const [linkSrcId, setLinkSrcId] = useState("");
  const [linkTgtId, setLinkTgtId] = useState("");
  const [linkLabel, setLinkLabel] = useState("");

  const movieMap = useMemo(() => new Map(data.movies.map((m) => [m.id, m])), [data.movies]);

  const handleRenameFolder = async (folder: Folder) => {
    const next = window.prompt("Nhập tên thư mục mới:", folder.name);
    if (!next || !next.trim() || next.trim() === folder.name) return;
    await apiRequest(`/api/folders/${folder.id}`, token, {
      method: "PATCH",
      body: JSON.stringify({ name: next.trim() }),
    });
    await onRefresh();
    onNotify(`Đã đổi tên thư mục thành "${next.trim()}" (được bảo toàn trước Auto-Organize).`);
  };

  const handleDeleteFolder = async (folder: Folder) => {
    await apiRequest(`/api/folders/${folder.id}`, token, { method: "DELETE" });
    await onRefresh();
    onNotify(`Đã xóa thư mục "${folder.name}".`);
  };

  const handleRemoveFromFolder = async (folderId: string, userMovieId: string) => {
    await apiRequest(`/api/folders/${folderId}/items/${userMovieId}`, token, { method: "DELETE" });
    await onRefresh();
    onNotify("Đã bỏ phim khỏi thư mục (lần tự động sắp xếp sau sẽ không thêm lại).");
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    await apiRequest("/api/folders", token, {
      method: "POST",
      body: JSON.stringify({ name: newFolderName.trim() }),
    });
    setNewFolderName("");
    await onRefresh();
    onNotify("Đã tạo thư mục mới!");
  };

  const handleAssignMovieToFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignFolderId || !assignMovieId) return;
    await apiRequest(`/api/folders/${assignFolderId}/items`, token, {
      method: "POST",
      body: JSON.stringify({ user_movie_id: assignMovieId }),
    });
    await onRefresh();
    onNotify("Đã thêm phim vào thư mục!");
  };

  const handleCreateManualLink = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkSrcId || !linkTgtId || linkSrcId === linkTgtId || !linkLabel.trim()) return;
    await apiRequest("/api/links", token, {
      method: "POST",
      body: JSON.stringify({
        source_user_movie_id: linkSrcId,
        target_user_movie_id: linkTgtId,
        label: linkLabel.trim(),
      }),
    });
    setLinkLabel("");
    await onRefresh();
    onNotify("Đã tạo liên kết thủ công giữa 2 phim!");
  };

  const handleHideSelectedEdge = async () => {
    if (!selectedEdgeId) return;
    const rawId = selectedEdgeId.replace("edge-", "");
    await apiRequest(`/api/links/${rawId}/hide`, token, { method: "POST" });
    setSelectedEdgeId(null);
    await onRefresh();
    onNotify("Đã ẩn liên kết (Auto-Organize sẽ không hiện lại).");
  };

  const { nodes, edges } = useMemo(() => {
    const nList: Node[] = [];
    const itemsByFolder = new Map<string, FolderItem[]>();
    const assignedMovies = new Set<string>();

    for (const fi of data.folder_items) {
      assignedMovies.add(fi.user_movie_id);
      const arr = itemsByFolder.get(fi.folder_id) || [];
      arr.push(fi);
      itemsByFolder.set(fi.folder_id, arr);
    }

    const firstNodeIdByMovie = new Map<string, string>();

    for (const folder of data.folders) {
      const fItems = itemsByFolder.get(folder.id) || [];
      const rows = Math.max(1, Math.ceil(fItems.length / 3));
      const h = Math.max(folder.height, rows * 215 + 80);
      nList.push({
        id: `folder-${folder.id}`,
        type: "folderGroup",
        position: { x: folder.pos_x, y: folder.pos_y },
        style: { width: folder.width, height: h },
        data: {
          folder,
          count: fItems.length,
          onRename: () => void handleRenameFolder(folder),
          onDelete: () => void handleDeleteFolder(folder),
        },
      });

      fItems.forEach((fi, idx) => {
        const um = movieMap.get(fi.user_movie_id);
        if (!um) return;
        const nodeId = `item-${fi.id}`;
        if (!firstNodeIdByMovie.has(um.id)) firstNodeIdByMovie.set(um.id, nodeId);
        nList.push({
          id: nodeId,
          type: "moviePoster",
          parentId: `folder-${folder.id}`,
          extent: "parent",
          position: { x: fi.pos_x || (idx % 3) * 176 + 20, y: fi.pos_y || Math.floor(idx / 3) * 205 + 56 },
          data: {
            userMovie: um,
            pinned: fi.pinned,
            reason: fi.reason,
            folderItemId: fi.id,
            onOpen: () => onOpenMovie(um),
            onRemove: () => void handleRemoveFromFolder(folder.id, um.id),
          },
        });
      });
    }

    // Unassigned movies placed neatly below
    const unassigned = data.movies.filter((m) => !assignedMovies.has(m.id));
    unassigned.forEach((um, idx) => {
      const nodeId = `unassigned-${um.id}`;
      firstNodeIdByMovie.set(um.id, nodeId);
      nList.push({
        id: nodeId,
        type: "moviePoster",
        position: { x: (idx % 5) * 180 + 40, y: Math.max(1, Math.ceil(data.folders.length / 2)) * 460 + 60 },
        data: {
          userMovie: um,
          pinned: false,
          onOpen: () => onOpenMovie(um),
        },
      });
    });

    const eList: Edge[] = [];
    for (const lk of data.links) {
      const src = firstNodeIdByMovie.get(lk.source_user_movie_id);
      const tgt = firstNodeIdByMovie.get(lk.target_user_movie_id);
      if (!src || !tgt) continue;
      const isHighlighted =
        !selectedMovieId ||
        lk.source_user_movie_id === selectedMovieId ||
        lk.target_user_movie_id === selectedMovieId;
      const stroke =
        lk.link_source === "user_note"
          ? "#f5f3ff"
          : lk.link_source === "ai_inferred"
          ? "#b8a1ff"
          : "#7fe0d6";
      eList.push({
        id: `edge-${lk.id}`,
        source: src,
        target: tgt,
        label: lk.label,
        animated: lk.link_source === "ai_inferred" && isHighlighted,
        style: {
          stroke,
          strokeWidth: isHighlighted ? 2.4 : 1.1,
          strokeDasharray: lk.link_source === "ai_inferred" ? "6 4" : undefined,
          opacity: isHighlighted ? 1 : 0.24,
        },
        labelStyle: { fill: "#f5f3ff", fontSize: 11, fontWeight: 600 },
        labelBgStyle: { fill: "#1b1d33", fillOpacity: 0.92 },
      });
    }

    return { nodes: nList, edges: eList };
  }, [data, movieMap, selectedMovieId]);

  const handleNodeDragStop = async (_evt: unknown, node: Node) => {
    if (node.id.startsWith("folder-")) {
      const fid = node.id.replace("folder-", "");
      await apiRequest(`/api/folders/${fid}`, token, {
        method: "PATCH",
        body: JSON.stringify({ pos_x: node.position.x, pos_y: node.position.y, pinned: true }),
      });
      await onRefresh();
    } else if (node.id.startsWith("item-")) {
      const itemId = node.id.replace("item-", "");
      await apiRequest(`/api/folder-items/${itemId}`, token, {
        method: "PATCH",
        body: JSON.stringify({ pos_x: node.position.x, pos_y: node.position.y, pinned: true }),
      });
      await onRefresh();
    }
  };

  const handlePreviewAiPatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isComposing || !aiPrompt.trim()) return;
    setAiBusy(true);
    try {
      const res = await apiRequest<PatchPreviewResponse>("/api/ai/canvas/preview", token, {
        method: "POST",
        body: JSON.stringify({ prompt: aiPrompt.trim() }),
      });
      setPreview(res);
      setPreviewIdemKey(`ui-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    } catch (err) {
      onNotify(`Lỗi AI: ${(err as Error).message}`);
    } finally {
      setAiBusy(false);
    }
  };

  const handleApplyPatch = async () => {
    if (!preview || preview.operations.length === 0) return;
    setAiBusy(true);
    try {
      const res = await apiRequest<{ action_log_id: string; applied_count: number }>("/api/ai/canvas/apply", token, {
        method: "POST",
        body: JSON.stringify({
          prompt: aiPrompt.trim(),
          model_used: preview.model_used,
          base_revision: preview.base_revision,
          idempotency_key: previewIdemKey || `ui-${Date.now()}`,
          operations: preview.operations,
        }),
      });
      setPreview(null);
      setAiPrompt("");
      await onRefresh();
      onNotify(`AI đã áp dụng ${res.applied_count} thay đổi lên bản đồ.`, res.action_log_id);
    } catch (err) {
      onNotify(`Không thể áp dụng patch: ${(err as Error).message}`);
    } finally {
      setAiBusy(false);
    }
  };

  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {/* AI Command Bar + Quick Manual Folder */}
      <div
        style={{
          display: "flex",
          gap: 10,
          flexWrap: "wrap",
          alignItems: "center",
          background: "var(--bg-surface)",
          padding: 12,
          borderRadius: "var(--radius-md)",
          border: "1px solid var(--border-subtle)",
        }}
      >
        <form onSubmit={handlePreviewAiPatch} style={{ display: "flex", gap: 8, flex: "1 1 380px" }}>
          <input
            type="text"
            className="text-input"
            style={{ flex: 1 }}
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            placeholder="Nhờ AI chỉnh bản đồ (VD: Gom phim buồn vào thư mục 'Mưa & Cô Đơn', nối hai phim...)..."
          />
          <button type="submit" className="btn-primary" disabled={aiBusy || !aiPrompt.trim()}>
            {aiBusy ? "AI đang phân tích..." : "Xem trước lệnh AI"}
          </button>
        </form>

        <form onSubmit={handleCreateFolder} style={{ display: "flex", gap: 6 }}>
          <input
            type="text"
            className="text-input"
            value={newFolderName}
            onChange={(e) => setNewFolderName(e.target.value)}
            placeholder="Tên thư mục thủ công..."
            style={{ width: 190 }}
          />
          <button type="submit" className="btn-secondary">
            + Thư mục
          </button>
        </form>
      </div>

      {/* Preview Diff Panel (Human-in-the-loop) */}
      {preview && (
        <div
          role="region"
          aria-label="Xem trước thay đổi AI"
          style={{
            background: "var(--bg-elevated)",
            border: "1px solid var(--accent-primary)",
            borderRadius: "var(--radius-md)",
            padding: 14,
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ fontWeight: 700 }}>Xem trước thay đổi từ AI ({preview.model_used})</div>
          <div>{preview.summary_vi}</div>
          {preview.warnings.map((w, i) => (
            <div key={i} style={{ color: "#fbbf24", fontSize: "0.88rem" }}>
              Cảnh báo: {w}
            </div>
          ))}
          <ul style={{ margin: 0, paddingLeft: 20, fontSize: "0.88rem", color: "var(--text-secondary)" }}>
            {preview.operations.map((op, i) => (
              <li key={i}>
                <code>{String(op.op)}</code> — {JSON.stringify(op)}
              </li>
            ))}
          </ul>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="btn-primary"
              disabled={aiBusy || preview.operations.length === 0}
              onClick={handleApplyPatch}
            >
              Áp dụng thay đổi
            </button>
            <button type="button" className="btn-secondary" onClick={() => setPreview(null)}>
              Hủy
            </button>
          </div>
        </div>
      )}

      {/* Non-Drag Manual Controls (Accessibility + Full Human Control — Audit #8) */}
      {data.movies.length > 0 && (
        <div
          style={{
            display: "flex",
            gap: 10,
            flexWrap: "wrap",
            alignItems: "center",
            background: "var(--bg-surface)",
            padding: "10px 12px",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--border-subtle)",
            fontSize: "0.86rem",
          }}
        >
          {data.folders.length > 0 && (
            <form onSubmit={handleAssignMovieToFolder} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <select
                className="text-input"
                aria-label="Chọn phim để thêm vào thư mục"
                value={assignMovieId}
                onChange={(e) => setAssignMovieId(e.target.value)}
              >
                <option value="">Chọn phim...</option>
                {data.movies.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.movie.title_vi}
                  </option>
                ))}
              </select>
              <select
                className="text-input"
                aria-label="Chọn thư mục đích"
                value={assignFolderId}
                onChange={(e) => setAssignFolderId(e.target.value)}
              >
                <option value="">Vào thư mục...</option>
                {data.folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn-secondary">
                + Xếp vào nhóm
              </button>
            </form>
          )}

          {data.movies.length >= 2 && (
            <form onSubmit={handleCreateManualLink} style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <select
                className="text-input"
                aria-label="Phim nguồn liên kết"
                value={linkSrcId}
                onChange={(e) => setLinkSrcId(e.target.value)}
              >
                <option value="">Nối phim A...</option>
                {data.movies.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.movie.title_vi}
                  </option>
                ))}
              </select>
              <select
                className="text-input"
                aria-label="Phim đích liên kết"
                value={linkTgtId}
                onChange={(e) => setLinkTgtId(e.target.value)}
              >
                <option value="">với phim B...</option>
                {data.movies.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.movie.title_vi}
                  </option>
                ))}
              </select>
              <input
                type="text"
                className="text-input"
                style={{ width: 150 }}
                aria-label="Nhãn đường nối"
                value={linkLabel}
                onChange={(e) => setLinkLabel(e.target.value)}
                placeholder="Lý do nối..."
              />
              <button type="submit" className="btn-secondary">
                Nối 2 phim
              </button>
            </form>
          )}

          {selectedEdgeId && (
            <button type="button" className="btn-secondary" onClick={() => void handleHideSelectedEdge()}>
              Ẩn đường nối đang chọn
            </button>
          )}
        </div>
      )}

      {/* Legend */}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
        <span>Chú thích đường nối:</span>
        <span className="badge badge-meta">━━ Metadata (Đạo diễn / Loạt phim)</span>
        <span className="badge" style={{ background: "rgba(245, 243, 255, 0.12)", color: "#f5f3ff" }}>
          ━━ Nhật ký của bạn
        </span>
        <span className="badge badge-ai">- - AI gợi ý cùng không khí</span>
        <span>· Kéo thả node sẽ tự động ghim vị trí</span>
      </div>

      {/* Interactive React Flow Canvas */}
      <div className="canvas-shell">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          fitView
          onNodeClick={(_e, n) => {
            const um = (n.data as { userMovie?: UserMovie }).userMovie;
            setSelectedMovieId(um ? um.id : null);
            setSelectedEdgeId(null);
          }}
          onEdgeClick={(_e, edge) => setSelectedEdgeId(edge.id)}
          onNodeDragStop={handleNodeDragStop}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="rgba(184, 161, 255, 0.22)" gap={22} />
          <Controls />
          <MiniMap nodeColor="#b8a1ff" maskColor="rgba(15, 16, 32, 0.78)" />
        </ReactFlow>
      </div>
    </section>
  );
};
