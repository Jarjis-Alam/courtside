export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
export const AUCTION_ID = "courtside-demo-auction";

export const POSITIONS = ["PG", "SG", "SF", "PF", "C"] as const;
export type PlayerPosition = (typeof POSITIONS)[number];
export type PlayerStatus = "PENDING" | "LIVE" | "SOLD" | "UNSOLD";

export type AdminUser = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "CAPTAIN";
  teamId: string | null;
};

export type AuctionSnapshot = {
  id: string;
  name: string;
  status: string;
  startingPurse: number;
  squadLimit: number;
  minPlayers: number;
  bidIncrement: number;
  bidDurationSeconds: number;
  lateBidWindow: number;
  lateBidExtension: number;
  currentPlayerId: string | null;
  currentBid: number | null;
  leader: { id: string; name: string; shortName: string } | null;
  currentPlayer: PlayerRecord | null;
  teams: { id: string; name: string; shortName: string; logoUrl?: string | null; purse: number; _count?: { purchases: number } }[];
  players: PlayerRecord[];
};

export type PlayerRecord = {
  id: string;
  name: string;
  jerseyNo: number | null;
  position: PlayerPosition;
  secondaryPosition: PlayerPosition | null;
  heightCm: number | null;
  photoUrl: string | null;
  basePrice: number;
  status: PlayerStatus;
  purchases?: { id: string; amount: number; team: { id: string; name: string; shortName: string } }[];
  _count?: { bids: number };
};

export type TeamRecord = {
  id: string;
  name: string;
  shortName: string;
  logoUrl: string | null;
  purse: number;
  users: { id: string; name: string; email: string; role: string }[];
  _count: { purchases: number; bids: number };
};

export type CaptainRecord = {
  id: string;
  name: string;
  email: string;
  role: string;
  teamId: string | null;
  team: { id: string; name: string; shortName: string } | null;
  createdAt: string;
};

export function formatMoney(amount: number | null | undefined): string {
  if (amount === null || amount === undefined) return "—";
  return `${amount.toLocaleString("en-US")} CR`;
}

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  if (url.startsWith("/images/")) return url;
  return `${API}${url.startsWith("/") ? url : `/${url}`}`;
}

export async function apiFetch<T = any>(
  path: string,
  token: string,
  options: RequestInit = {}
): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    ...(options.headers as Record<string, string> | undefined),
  };
  if (!isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${API}${path}`, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}
