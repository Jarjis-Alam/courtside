export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";
export const SOCKET_URL = process.env.NEXT_PUBLIC_SOCKET_URL || API;
export const AUCTION_ID = "courtside-demo-auction";

export const POSITIONS = ["PG", "SG", "SF", "PF", "C"] as const;
export type PlayerPosition = (typeof POSITIONS)[number];
export type PlayerStatus = "PENDING" | "LIVE" | "SOLD" | "UNSOLD";

export const POSITION_LABEL: Record<PlayerPosition, string> = {
  PG: "Point Guard",
  SG: "Shooting Guard",
  SF: "Small Forward",
  PF: "Power Forward",
  C: "Center",
};

export type AuthUser = {
  id: string;
  name: string;
  email: string;
  role: "ADMIN" | "CAPTAIN";
  teamId: string | null;
};

export type TeamSummary = {
  id: string;
  name: string;
  shortName: string;
  logoUrl?: string | null;
  purse: number;
  users?: { id: string; name: string }[];
  _count?: { purchases: number };
};

export type PlayerRecord = {
  id: string;
  auctionId?: string;
  name: string;
  jerseyNo: number | null;
  position: PlayerPosition;
  secondaryPosition: PlayerPosition | null;
  heightCm: number | null;
  photoUrl: string | null;
  basePrice: number;
  status: PlayerStatus;
  purchases?: { id: string; amount: number; createdAt?: string; team: { id: string; name: string; shortName: string } }[];
  bids?: BidRecord[];
  _count?: { bids: number };
};

export type BidRecord = {
  id: string;
  auctionId: string;
  playerId: string;
  teamId: string;
  amount: number;
  createdAt: string;
  team?: { id: string; name: string; shortName: string };
};

export type AuctionSnapshot = {
  id: string;
  name: string;
  status: string;
  serverTime?: string;
  startingPurse: number;
  squadLimit: number;
  minPlayers: number;
  bidIncrement: number;
  bidDurationSeconds: number;
  lateBidWindow: number;
  lateBidExtension: number;
  currentPlayerId: string | null;
  currentBid: number | null;
  currentLeaderId: string | null;
  deadline: string | null;
  currentPlayer: PlayerRecord | null;
  leader: { id: string; name: string; shortName: string; _count?: { purchases: number } } | null;
  teams: TeamSummary[];
  players: PlayerRecord[];
  recentBids?: BidRecord[];
  stats?: {
    totalPlayers: number;
    soldCount: number;
    unsoldCount: number;
    pendingCount: number;
    lotNumber: number;
  };
};

export type TeamDetailResponse = {
  serverTime?: string;
  auction: {
    id: string;
    name: string;
    status: string;
    startingPurse: number;
    squadLimit: number;
    minPlayers: number;
    bidIncrement: number;
  };
  team: {
    id: string;
    name: string;
    shortName: string;
    logoUrl: string | null;
    purse: number;
    users: { id: string; name: string; email: string }[];
    purchases: { id: string; amount: number; createdAt: string; player: PlayerRecord }[];
  };
  totalSpent: number;
  byPosition: Record<PlayerPosition, number>;
  reserveRequired?: number;
  maxLegalBid?: number;
  bidHistory?: {
    id: string;
    amount: number;
    createdAt: string;
    outcome: "WON" | "LEADING" | "OUTBID";
    player: {
      id: string;
      name: string;
      jerseyNo: number | null;
      position: PlayerPosition;
      status: PlayerStatus;
    };
  }[];
};

export type ResultsResponse = {
  serverTime?: string;
  auction: {
    id: string;
    name: string;
    status: string;
    startingPurse: number;
    squadLimit: number;
  };
  sold: {
    id: string;
    amount: number;
    createdAt: string;
    player: PlayerRecord;
    team: { id: string; name: string; shortName: string };
  }[];
  unsold: PlayerRecord[];
  teamSummaries: {
    id: string;
    name: string;
    shortName: string;
    purse: number;
    captainName: string | null;
    playerCount: number;
    totalSpent: number;
    roster: {
      purchaseId: string;
      playerId: string;
      name: string;
      jerseyNo: number | null;
      position: PlayerPosition;
      amount: number;
    }[];
  }[];
  totalSpent: number;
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
  options: RequestInit = {},
  token?: string
): Promise<T> {
  const isFormData = options.body instanceof FormData;
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (!isFormData && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(`${API}${path}`, { ...options, headers, cache: "no-store" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export function formatRelativeTime(iso: string): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 5) return "Just now";
  if (diffSec < 60) return `${diffSec}s ago`;
  const min = Math.floor(diffSec / 60);
  if (min < 60) return `${min}m ago`;
  return `${Math.floor(min / 60)}h ago`;
}
