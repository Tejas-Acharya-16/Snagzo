// Shapes returned by the Spring Boot ops-service (see ops-service/src/main/java/com/snagzo/ops).

export type Role = "OWNER" | "PACKER";

export type User = { id: string; email: string; name: string; role: Role };

export type TokenResponse = { accessToken: string; expiresInSeconds: number; user: User };

export type OrderStatus =
  | "pending_payment"
  | "paid"
  | "cod_placed"
  | "failed"
  | "cancelled"
  | "needs_refund"
  | "packed"
  | "shipped"
  | "delivered"
  | "refunded";

export type FulfilmentAction = "PACK" | "SHIP" | "DELIVER" | "MARK_REFUNDED";

export type OrderSummary = {
  id: string;
  createdAt: string;
  status: OrderStatus;
  payment: "prepaid" | "cod";
  total: number;
  pieces: number;
  customer: string;
  city: string;
  trackingNumber?: string;
};

export type Page<T> = { items: T[]; page: number; size: number; total: number };

export type OrderItem = { id: string; brand: string; title: string; size: string; price: number; fixJobs: string[] };

export type Contact = {
  name: string;
  phone: string;
  email: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  pincode: string;
  readable: boolean;
};

export type Shipment = {
  courier?: string;
  trackingNumber?: string;
  packedAt?: string;
  packedBy?: string;
  shippedAt?: string;
  deliveredAt?: string;
};

export type HistoryStep = { seq: number; type: string; status: OrderStatus; at: string; hash: string };

export type OrderHistory = { intact: boolean; verdict: string; brokenAt: number; steps: HistoryStep[] };

export type OrderDetail = {
  id: string;
  createdAt: string;
  status: OrderStatus;
  payment: "prepaid" | "cod";
  total: number;
  items: OrderItem[];
  contact: Contact;
  shipment?: Shipment;
  nextActions: FulfilmentAction[];
  history: OrderHistory;
};

export type ActionRequest = { action: FulfilmentAction; courier?: string; trackingNumber?: string };

export type DashboardDay = {
  day: string;
  orders: number;
  revenue: number;
  prepaidRevenue: number;
  codRevenue: number;
  pieces: number;
  shipped: number;
  refunds: number;
};

export type Totals = { orders: number; revenue: number; pieces: number };

export type Dashboard = {
  today: Totals;
  last7: Totals;
  last30: Totals;
  days: DashboardDay[];
  queue: { toPack: number; toShip: number; inTransit: number; refundsDue: number; reviewsPending: number; referralRewardsDue: number };
  eventLag: number;
};

export type ReviewStatus = "pending" | "approved" | "rejected";

export type Review = {
  id: string;
  orderId: string;
  piece: string;
  name: string;
  rating: number;
  text: string;
  status: ReviewStatus;
  createdAt: string;
  flags: string[];
};

export type ReviewCheck = { flags: string[]; aiLooksGenuine?: boolean; aiConcerns: string[]; aiAvailable: boolean };

export type Grade = "small" | "medium" | "large";

export type ListingRequest = {
  brand: string;
  item: string;
  size: string;
  colour: string;
  mrp: number;
  flawNotes: string[];
  grade: Grade | "";
};

export type ListingDraft = {
  title: string;
  description: string;
  grade: Grade;
  gradeReason: string;
  discountMin: number;
  discountMax: number;
  suggestedOff: number;
  priceAtSuggested: number;
  source: "ai" | "template";
  notes: string[];
};

export type PendingReferral = {
  orderId: string;
  code: string;
  friendOrderStatus: OrderStatus;
  referrerPhone: string;
  rewardDue: boolean;
  usedAt: string;
};

export type NewUser = { email: string; name: string; password: string; role: Role };

/** RFC 9457 problem detail, as every ops-service error is returned. */
export type Problem = { title?: string; status?: number; detail?: string; requestId?: string; fields?: Record<string, string> };
