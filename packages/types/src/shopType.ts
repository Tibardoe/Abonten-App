// The Shop (docs/architecture/shop.md): what the services return and take.
// Amounts on the wire are integer minor units with their currency, like
// every other money value the apps format with formatMoney.

export type ShopCategory =
  | "food"
  | "drinks"
  | "clothing"
  | "accessories"
  | "beauty"
  | "home"
  | "art"
  | "books"
  | "merch"
  | "electronics"
  | "sports"
  | "kids"
  | "other";

export type ShopStatus = "open" | "paused" | "closed";

export type ShopFulfilment = "pickup" | "delivery";

export type ShopProductStatus = "active" | "hidden" | "archived";

export type ShopReviewState = "waiting" | "approved" | "rejected";

export type ShopOrderStatus =
  | "pending_payment"
  | "paid"
  | "accepted"
  | "ready"
  | "out_for_delivery"
  | "completed"
  | "cancelled"
  | "expired";

export type ShopRefundStatus =
  | "none"
  | "planned"
  | "requesting"
  | "requested"
  | "refunded"
  | "failed";

export type ShopCancelReason =
  | "buyer_changed_mind"
  | "out_of_stock"
  | "cannot_fulfil"
  | "not_collected"
  | "not_accepted"
  | "shop_closed"
  | "problem_refund"
  | "staff"
  | "unpaid"
  | "other";

/** What a seller may do to an order (shop_order_transition). */
export type ShopSellerAction =
  | "accept"
  | "ready"
  | "out_for_delivery"
  | "complete"
  | "decline"
  | "cancel_seller";

export type ShopPhoto = { publicId: string; version?: string | null };

/** The programme as one person sees it. */
export type ShopProgram = {
  /** The Shop is on for this person (programme on, in its audience). */
  enabled: boolean;
  /** Orders can be placed (else shops are menus only). */
  sellingEnabled: boolean;
  deliveryEnabled: boolean;
  holdMinutes: number;
  acceptWithinHours: number;
  uncollectedCancelDays: number;
  settleHours: number;
  maxProductsPerShop: number;
  maxPhotosPerProduct: number;
  maxLinesPerOrder: number;
};

export type ShopOptionView = {
  id: string;
  name: string;
  /** Null = the product's price. */
  priceMinor: number | null;
  /** Null = unlimited. */
  stock: number | null;
  inStock: boolean;
};

/** A product as buyers see it. */
export type ShopProductView = {
  id: string;
  shopId: string;
  shopName: string;
  shopSlug: string;
  placeId: string | null;
  name: string;
  description: string | null;
  category: ShopCategory;
  priceMinor: number;
  /** The lowest price among its options (the "from" price). */
  minPriceMinor: number;
  currency: string;
  photos: ShopPhoto[];
  /** False: a menu item, shown with its price and never ordered. */
  sellOnline: boolean;
  inStock: boolean;
  hasOptions: boolean;
  options?: ShopOptionView[];
  maxPerOrder: number | null;
  eventId: string | null;
  pickupAtEvent: boolean;
  soldCount: number;
  /** Whole kilometres from the reader, when they gave a position. */
  distanceKm: number | null;
  createdAt: string;
};

export type ShopProductPage = {
  items: ShopProductView[];
  nextCursor: string | null;
};

/** A shop as buyers see it. */
export type ShopPublic = {
  id: string;
  slug: string;
  name: string;
  about: string | null;
  image: ShopPhoto | null;
  accountId: string;
  /** The seller's public name (a person's or a team's). */
  sellerName: string | null;
  sellerUsername: string | null;
  placeId: string | null;
  placeName: string | null;
  placeSlug: string | null;
  countryCode: string;
  currency: string;
  timezone: string;
  status: ShopStatus;
  pickupEnabled: boolean;
  pickupAddress: string | null;
  pickupInstructions: string | null;
  deliveryEnabled: boolean;
  deliveryFeeMinor: number;
  deliveryAreas: string | null;
  deliveryNote: string | null;
  readyMinutes: number | null;
  /** Orders can be placed now (programme selling on, shop open). */
  takingOrders: boolean;
  /** The service-fee rate a buyer pays on top (BT1), e.g. 0.05. */
  serviceFeeRate: number;
};

/** A product as its seller sees it. */
export type ShopProductManage = ShopProductView & {
  status: ShopProductStatus;
  reviewState: ShopReviewState;
  reviewReason: string | null;
  moderationState: string;
  stock: number | null;
  position: number;
  options: ShopOptionView[];
};

/** The seller's shop settings. */
export type ShopManage = ShopPublic & {
  autoAccept: boolean;
  contactPhone: string | null;
  trusted: boolean;
  moderationState: string;
  pausedReason: string | null;
  location: { lat: number; lng: number } | null;
  productCount: number;
  waitingCount: number;
  /** Orders waiting for the seller (paid, accepted, ready, on the way). */
  openOrderCount: number;
};

export type ShopOrderLine = {
  id: string;
  productId: string | null;
  optionId: string | null;
  name: string;
  optionName: string | null;
  photo: ShopPhoto | null;
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
};

export type ShopOrderView = {
  id: string;
  code: string;
  shopId: string;
  shopName: string;
  shopSlug: string;
  shopImage: ShopPhoto | null;
  placeId: string | null;
  status: ShopOrderStatus;
  fulfilment: ShopFulfilment;
  eventId: string | null;
  eventTitle: string | null;
  /** The shop's IANA zone: show the order's times in it. */
  timezone: string;
  currency: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  serviceFeeMinor: number;
  totalMinor: number;
  lines: ShopOrderLine[];
  pickupAddress: string | null;
  pickupInstructions: string | null;
  deliveryAddress: string | null;
  deliveryPhone: string | null;
  deliveryNote: string | null;
  buyerNote: string | null;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
  acceptBy: string | null;
  acceptedAt: string | null;
  readyAt: string | null;
  outForDeliveryAt: string | null;
  completedAt: string | null;
  settlesAt: string | null;
  cancelledAt: string | null;
  cancelledBy: "buyer" | "seller" | "staff" | "system" | null;
  cancelReason: ShopCancelReason | null;
  cancelNote: string | null;
  refundStatus: ShopRefundStatus;
  problemReportedAt: string | null;
  problemResolvedAt: string | null;
  problemResolution: "dismissed" | "refunded" | null;
};

/** What the buyer sees: their pickup code only while it can be used. */
export type ShopBuyerOrder = ShopOrderView & {
  pickupCode: string | null;
  canCancel: boolean;
  canReportProblem: boolean;
};

/** What the seller sees: who to give it to, and what they may do now. */
export type ShopSellerOrder = ShopOrderView & {
  buyerName: string | null;
  actions: ShopSellerAction[];
  /** "Not collected" may be chosen from this time (BT13). */
  notCollectedFrom: string | null;
};

export type ShopOrderPage<T> = { items: T[]; nextCursor: string | null };

export type ShopCartLineInput = {
  productId: string;
  optionId?: string | null;
  quantity: number;
};

export type ShopDeliveryInput = {
  address: string;
  phone: string;
  note?: string | null;
};

export type ShopCheckoutInput = {
  shopId: string;
  lines: ShopCartLineInput[];
  fulfilment: ShopFulfilment;
  delivery?: ShopDeliveryInput | null;
  buyerNote?: string | null;
};

export type ShopQuote = {
  currency: string;
  subtotalMinor: number;
  deliveryFeeMinor: number;
  serviceFeeMinor: number;
  totalMinor: number;
  serviceFeeRate: number;
};

export type ShopSaveInput = {
  /** A place's shop; absent = the account's own shop. */
  placeId?: string | null;
  name: string;
  about?: string | null;
  image?: ShopPhoto | null;
  pickupEnabled: boolean;
  pickupAddress?: string | null;
  pickupInstructions?: string | null;
  location?: { lat: number; lng: number } | null;
  deliveryEnabled: boolean;
  deliveryFeeMinor?: number;
  deliveryAreas?: string | null;
  deliveryNote?: string | null;
  readyMinutes?: number | null;
  autoAccept?: boolean;
  contactPhone?: string | null;
};

export type ShopProductOptionInput = {
  id?: string | null;
  name: string;
  priceMinor?: number | null;
  stock?: number | null;
};

export type ShopProductSaveInput = {
  name: string;
  description?: string | null;
  category: ShopCategory;
  priceMinor: number;
  photos: ShopPhoto[];
  stock?: number | null;
  maxPerOrder?: number | null;
  sellOnline: boolean;
  status?: "active" | "hidden";
  eventId?: string | null;
  pickupAtEvent?: boolean;
  options?: ShopProductOptionInput[];
};

export type ShopBrowseFilter = {
  /** One shop's products only. */
  shopId?: string | null;
  /** One event's Extras only. */
  eventId?: string | null;
  category?: ShopCategory | null;
  query?: string | null;
  lat?: number | null;
  lng?: number | null;
  countryCode?: string | null;
  cursor?: string | null;
  limit?: number;
};

/** The seller's figures (Insights › Shop). */
export type ShopInsights = {
  currency: string;
  days: number;
  orders: number;
  completedOrders: number;
  cancelledOrders: number;
  salesMinor: number;
  pickupOrders: number;
  deliveryOrders: number;
  topProducts: {
    productId: string | null;
    name: string;
    quantity: number;
    salesMinor: number;
  }[];
};

/** The seller's Shop home: their shops, and where they could open one. */
export type ShopSellerHome = {
  program: ShopProgram;
  shops: ShopManage[];
  /**
   * The account's places that have no open shop yet, with the currency a
   * shop there would sell in (its market's).
   */
  places: { id: string; name: string; slug: string | null; currency: string }[];
  /** No shop of the account's own (not tied to a place) yet. */
  canOpenOwnShop: boolean;
  /** The currency the account's own shop would sell in. */
  ownShopCurrency: string;
};

/** A shop's page: the shop and its first products. */
export type ShopPage = { shop: ShopPublic; products: ShopProductPage };

/** One product with its options and its shop. */
/** The event an Extra is picked up at, for the item's page. */
export type ShopProductEvent = {
  id: string;
  code: string;
  title: string;
  startsAt: string | null;
  timezone: string;
};

export type ShopProductDetail = {
  product: ShopProductView;
  shop: ShopPublic;
  /** Set when the item is picked up at an event that is still listed. */
  event: ShopProductEvent | null;
};

/** A step in an order's record, for the seller's and staff's timelines. */
export type ShopOrderHistoryEntry = {
  kind: string;
  at: string;
  /** Who did it: the buyer, the seller (or a team member), staff, Abonten. */
  by: "buyer" | "seller" | "staff" | "system";
};

// ── Admin › Shop ────────────────────────────────────────────────────

export type ShopAdminSettings = {
  enabled: boolean;
  audience: "staff" | "beta" | "all";
  beta_user_ids: string[];
  selling_enabled: boolean;
  delivery_enabled: boolean;
  hold_minutes: number;
  accept_within_hours: number;
  uncollected_cancel_days: number;
  settle_hours: number;
  max_products_per_shop: number;
  max_photos_per_product: number;
  max_lines_per_order: number;
  updated_at: string;
};

export type ShopAdminOverview = {
  shops: number;
  openShops: number;
  waitingProducts: number;
  openOrders: number;
  openProblems: number;
  refundsNeedingStaff: number;
  /** Paid orders in the last 30 days, per currency (never added up). */
  sales30d: {
    currency: string;
    orders: number;
    salesMinor: number;
    feesMinor: number;
  }[];
};

export type ShopAdminShopRow = {
  id: string;
  name: string;
  slug: string;
  status: ShopStatus;
  pausedReason: string | null;
  moderationState: string;
  trusted: boolean;
  accountId: string;
  sellerName: string | null;
  sellerUsername: string | null;
  isTeam: boolean;
  placeId: string | null;
  placeName: string | null;
  countryCode: string;
  currency: string;
  productCount: number;
  createdAt: string;
};

export type ShopAdminReviewItem = {
  productId: string;
  name: string;
  description: string | null;
  category: ShopCategory;
  priceMinor: number;
  currency: string;
  photos: ShopPhoto[];
  sellOnline: boolean;
  shopId: string;
  shopName: string;
  shopSlug: string;
  sellerName: string | null;
  createdAt: string;
};

export type ShopAdminOrderRow = ShopOrderView & {
  buyerId: string;
  buyerName: string | null;
  sellerAccountId: string;
  sellerName: string | null;
  problemNote: string | null;
  refundFailure: string | null;
  refundAttempts: number;
  transactionId: string | null;
};

export type ShopAdminOrderDetail = ShopAdminOrderRow & {
  history: (ShopOrderHistoryEntry & { detail: Record<string, unknown> })[];
};

/** One product in Admin › Shop › a shop (every state, archived last). */
export type ShopAdminProductRow = {
  id: string;
  name: string;
  description: string | null;
  category: ShopCategory;
  priceMinor: number;
  currency: string;
  photos: ShopPhoto[];
  sellOnline: boolean;
  status: ShopProductStatus;
  reviewState: ShopReviewState;
  reviewReason: string | null;
  moderationState: string;
  stock: number | null;
  soldCount: number;
  eventId: string | null;
  createdAt: string;
};

/** Admin › Shop › one shop: its settings and every product. */
export type ShopAdminShopDetail = ShopAdminShopRow & {
  about: string | null;
  image: ShopPhoto | null;
  timezone: string;
  pickupEnabled: boolean;
  pickupAddress: string | null;
  pickupInstructions: string | null;
  deliveryEnabled: boolean;
  deliveryFeeMinor: number;
  deliveryAreas: string | null;
  deliveryNote: string | null;
  readyMinutes: number | null;
  autoAccept: boolean;
  contactPhone: string | null;
  moderationReason: string | null;
  closedAt: string | null;
  products: ShopAdminProductRow[];
};
