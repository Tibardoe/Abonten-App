// React Query keys of the seller's Shop screens (/manage/shop). A switch of
// "Managing as" resets every query (useSwitchActingTeam), so the acting
// account is not part of the keys.
export const sellerShopKeys = {
  all: ["shop", "seller"] as const,
  home: () => [...sellerShopKeys.all, "home"] as const,
  shop: (shopId: string) => [...sellerShopKeys.all, "shop", shopId] as const,
  products: (shopId: string) =>
    [...sellerShopKeys.all, "products", shopId] as const,
  orders: (shopId: string | null, view: string) =>
    [...sellerShopKeys.all, "orders", shopId, view] as const,
  order: (code: string) => [...sellerShopKeys.all, "order", code] as const,
  insights: (shopId: string, days: number) =>
    [...sellerShopKeys.all, "insights", shopId, days] as const,
  events: () => [...sellerShopKeys.all, "events"] as const,
};
