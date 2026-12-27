export interface MovieCatalog {
  id: string;
  tmdb_id: number;
  media_type: string;
  title_vi: string;
  original_title: string;
  release_year: number | null;
  runtime_minutes: number | null;
  overview_vi: string | null;
  poster_url: string | null;
  backdrop_url: string | null;
  genres: Array<{ id: number; name: string }>;
  countries: string[];
  directors: string[];
  cast_top: string[];
  keywords: string[];
  collection_id: number | null;
  collection_name: string | null;
  vote_average: number | null;
}

export interface UserMovie {
  id: string;
  movie_id: string;
  status: "watched" | "watchlist";
  rating: number | null;
  watched_at: string | null;
  quick_note: string | null;
  discovery_url: string | null;
  watch_url: string | null;
  ai_signals: {
    liked_aspects?: string[];
    disliked_aspects?: string[];
    avoidances?: string[];
    mood_tags?: string[];
    user_locked?: boolean;
  };
  note_revision: number;
  created_at: string;
  updated_at: string;
  movie: MovieCatalog;
}

export interface Folder {
  id: string;
  name: string;
  description: string | null;
  origin: string;
  auto_rule_key: string | null;
  manual_renamed: boolean;
  collapsed: boolean;
  pos_x: number;
  pos_y: number;
  width: number;
  height: number;
  pinned: boolean;
}

export interface FolderItem {
  id: string;
  folder_id: string;
  user_movie_id: string;
  source: string;
  reason: string | null;
  pos_x: number;
  pos_y: number;
  pinned: boolean;
}

export interface MovieLink {
  id: string;
  source_user_movie_id: string;
  target_user_movie_id: string;
  link_source: "metadata" | "user_note" | "ai_inferred";
  label: string;
  evidence: string | null;
  hidden: boolean;
}

export interface CanvasBlock {
  id: string;
  user_movie_id: string;
  block_type: "note" | "scene" | "link" | "movie_ref" | "quote";
  title: string | null;
  content: string;
  linked_user_movie_id: string | null;
  pos_x: number;
  pos_y: number;
}

export interface LibraryCanvasPayload {
  revision: number;
  movies: UserMovie[];
  folders: Folder[];
  folder_items: FolderItem[];
  links: MovieLink[];
  blocks_search_index?: Record<string, string>;
}

export interface TmdbSearchItem {
  tmdb_id: number;
  title_vi: string;
  original_title: string;
  release_year: number | null;
  overview_vi: string;
  poster_url: string | null;
  vote_average: number | null;
}

export interface PendingImportItem {
  id: string;
  raw_input: string;
  target_status: "watched" | "watchlist";
  discovery_url: string | null;
  candidates: TmdbSearchItem[];
}

export interface PatchPreviewResponse {
  base_revision: number;
  model_used: string;
  summary_vi: string;
  operations: Array<Record<string, unknown>>;
  warnings: string[];
}

export interface RecommendationPick {
  tmdb_id: number;
  title_vi: string;
  original_title: string;
  release_year: number | null;
  runtime_minutes: number | null;
  poster_url: string | null;
  genres: Array<{ id: number; name: string }>;
  vote_average: number | null;
  badge: string;
  reason_vi: string;
  evidence_quote: string | null;
  score: number;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string) || "http://127.0.0.1:8000";

export async function apiRequest<T>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  if (res.status === 204) {
    return undefined as T;
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = data?.detail || `Lỗi máy chủ (${res.status})`;
    throw new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }
  return data as T;
}
