export type SelectionMethod = "fcfs" | "manual";
export type DeliveryMethod = "pickup" | "courier";
export type ListingStatus = "available" | "locked" | "in_transit" | "delivered";
export type ClaimStatus =
  | "pending"
  | "locked"
  | "paid"
  | "pickup_confirmed"
  | "in_transit"
  | "delivered"
  | "story_shared";

export interface DemoUser {
  id: string;
  name: string;
  email: string;
  password: string;
  phone?: string;
  karmaPoints: number;
  createdAt: string;
}

export interface Listing {
  id: string;
  /** Registered donors have an account id; guest donors list without signing up. */
  donorId?: string;
  donorName: string;
  /**
   * Guest donors provide contact details on the listing itself.
   * Only returned to the donor themselves and to admins — never on the
   * public listing endpoints. See `ListingView` in `src/lib/mappers.ts`.
   */
  donorPhone?: string;
  donorEmail?: string;
  title: string;
  description: string;
  category: string;
  location: string;
  originStory: string;
  photos: string[];
  condition: Condition;
  estimatedValue: number;
  valueCurrency: CurrencyCode;
  selectionMethod: SelectionMethod;
  status: ListingStatus;
  needsReview: boolean;
  lockedClaimId?: string;
  lockedByName?: string;
  /**
   * Handover code shown by the donor at pickup / courier handover.
   * Owner + admin only — omitted from public listing responses so it cannot be
   * harvested and used to spoof a handover.
   */
  deliveryCode?: string;
  createdAt: string;
}

export interface Claim {
  id: string;
  listingId: string;
  /**
   * The signed-in person who claimed the item. Unset when that account has been
   * deleted: the claim is the proof of the handover and outlives the recipient
   * (see 20250115000000), so it survives with `recipientName` and
   * `recipientPhone` — the snapshots taken at claim time — and no live user id.
   */
  recipientId?: string;
  recipientName: string;
  /**
   * Title of the claimed listing, embedded by the claim *list* endpoints.
   * Optional because single-claim responses (create / state change) do not
   * join the listing — a card should fall back to a generic label, not "Item"
   * forever: without this the recipient's dashboard could only look the title
   * up among their *own* listings and never found the item they claimed.
   */
  listingTitle?: string;
  deliveryMethod: DeliveryMethod;
  status: ClaimStatus;
  isChosen: boolean;
  arrangedDate: string | null;
  adminNotes: string;
  releasedAt: string | null;
  createdAt: string;
}

/**
 * What a guest sees when they come back with the 6-digit code from their
 * success screen. Guests have no account, so this is their only handle on the
 * submission they made — see GET /api/guest/submission.
 *
 * `live` means an admin approved it and `listingId` points at the public
 * listing. There is deliberately no contact detail here: the code proves you
 * submitted something, not who you are.
 */
export interface GuestSubmissionStatus {
  code: string;
  title: string;
  category: string;
  location: string;
  status: "pending" | "live" | "rejected";
  submittedAt: string;
  reviewedAt: string | null;
  /** The public listing created on approval, or null while pending/rejected. */
  listingId: string | null;
}

export interface ThankStory {
  id: string;
  listingId: string;
  listingTitle: string;
  donorName: string;
  recipientName: string;
  note: string;
  photo: string;
  createdAt: string;
}

export const CONDITIONS = ["Like New", "Good", "Fair", "Poor"] as const;
export type Condition = typeof CONDITIONS[number];

export const CURRENCIES = [
  { code: "NGN", symbol: "₦" },
  { code: "USD", symbol: "$" },
  { code: "GBP", symbol: "£" },
  { code: "EUR", symbol: "€" },
  { code: "GHS", symbol: "₵" },
  { code: "KES", symbol: "KSh" },
  { code: "ZAR", symbol: "R" },
] as const;
export type CurrencyCode = typeof CURRENCIES[number]["code"];

export const CATEGORIES = [
  "Furniture",
  "Clothes",
  "Kids & Baby",
  "Electronics",
  "Kitchen",
  "Books",
  "Shoes & Bags",
  "Other",
];
