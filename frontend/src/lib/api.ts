/** Thin client for the REST API (NFR03). The web app authenticates with the httpOnly cookie. */

export type AnswerType = "STARS" | "LIKE";
export type QueryStatus = "WAITING" | "ANSWERED" | "AI_EVALUATED";

export interface Me {
  id: string;
  email: string;
  username: string;
  country: string;
  languages: string[];
  available: boolean;
  priorityPoints: number;
  createdAt: string;
}

export interface PublicConfig {
  waitingTimesMinutes: number[];
  defaultWaitingMinutes: number;
  descriptionMaxLength: number;
  commentMaxLength: number;
  languages: string[];
  countries: string[];
}

export interface Stats {
  count: number;
  average: number | null;
  likes: number;
  dislikes: number;
  comments: number;
}

export interface OwnerQuery {
  id: string;
  photoUrl: string;
  description: string | null;
  language: string;
  answerType: AnswerType;
  waitingMinutes: number;
  status: QueryStatus;
  createdAt: string;
  deadlineAt: string;
  stats: Stats;
  recommendations: { id: string; rating: number | null; comment: string | null; createdAt: string }[];
  aiEvaluations: { id: string; rating: number; advice: string; isAi: true; createdAt: string }[];
}

export interface FeedItem {
  id: string;
  photoUrl: string;
  description: string | null;
  language: string;
  answerType: AnswerType;
  createdAt: string;
  commentAllowed: boolean;
  match: "language" | "any" | "fallback";
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const init: RequestInit = { method, credentials: "same-origin", headers: {} };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) {
    init.body = JSON.stringify(body);
    (init.headers as Record<string, string>)["Content-Type"] = "application/json";
  }
  const res = await fetch(url, init);
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "error");
  return data as T;
}

export const api = {
  config: () => request<PublicConfig>("GET", "/api/config"),
  me: () => request<Me>("GET", "/api/me"),
  register: (b: { email: string; password: string; username: string; country: string; languages: string[] }) =>
    request<{ user: Me }>("POST", "/api/auth/register", b),
  login: (email: string, password: string) => request<{ user: Me }>("POST", "/api/auth/login", { email, password }),
  logout: () => request<void>("POST", "/api/auth/logout"),
  updateMe: (b: Partial<Pick<Me, "username" | "country" | "languages">>) => request<Me>("PATCH", "/api/me", b),
  setAvailability: (available: boolean) => request<Me>("PUT", "/api/me/availability", { available }),
  points: () => request<{ balance: number; history: { amount: number; reason: string; createdAt: string }[] }>("GET", "/api/me/points"),
  deleteAccount: (password: string) => request<void>("DELETE", "/api/me", { password }),

  createQuery: (form: FormData) => request<OwnerQuery>("POST", "/api/queries", form),
  myQueries: () => request<OwnerQuery[]>("GET", "/api/queries/mine"),
  query: (id: string) => request<OwnerQuery>("GET", `/api/queries/${id}`),
  deleteQuery: (id: string) => request<void>("DELETE", `/api/queries/${id}`),

  feed: () => request<{ available: boolean; items: FeedItem[] }>("GET", "/api/feed"),
  rate: (id: string, b: { rating: number | null; comment: string | null }) =>
    request<{ pointsAwarded: number; priorityPoints: number }>("POST", `/api/queries/${id}/recommendations`, b),
  report: (recommendationId: string) => request<void>("POST", `/api/recommendations/${recommendationId}/report`),
};
