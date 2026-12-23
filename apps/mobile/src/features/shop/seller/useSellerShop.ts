import { useSession } from "@/auth/SessionProvider";
import { api } from "@/lib/api";
import { settleEnvelope } from "@/lib/envelope";
import type { ShopSellerActionBody } from "@abonten/api-client";
import type {
  ShopProductSaveInput,
  ShopSaveInput,
} from "@abonten/types/shopType";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

// The seller's side of the Shop in the app (docs/architecture/shop.md).
// Every call goes through /api/mobile/shop/manage/** for the account chosen
// in "Managing as" (the x-abonten-team header, lib/api.ts); the server
// re-checks the role each time. The keys sit under the organizer prefix so
// switching team resets them (resetAccountQueries), and none is in the
// persisted-query allowlist: orders carry buyers' details and money.

export const SELLER_SHOP_KEY = ["mobile", "organizer", "shop"] as const;

export type SellerOrderView = "open" | "done" | "all";

/** Whether the Shop is on for the signed-in person (fails closed). */
export function useShopSellerEntry(): boolean {
  const { session } = useSession();
  const userId = session?.user.id ?? null;
  const q = useQuery({
    queryKey: [...SELLER_SHOP_KEY, "program", userId],
    enabled: !!userId,
    queryFn: async () => settleEnvelope(await api.shop.program()),
    staleTime: 5 * 60_000,
  });
  return q.data?.status === 200 && q.data.data.enabled;
}

export function useSellerHome() {
  return useQuery({
    queryKey: [...SELLER_SHOP_KEY, "home"],
    queryFn: async () => settleEnvelope(await api.shop.manage.home()),
    staleTime: 15_000,
  });
}

export function useSellerShopDetail(shopId: string) {
  return useQuery({
    queryKey: [...SELLER_SHOP_KEY, "detail", shopId],
    enabled: !!shopId,
    queryFn: async () => settleEnvelope(await api.shop.manage.shop(shopId)),
    staleTime: 15_000,
  });
}

function useInvalidateShop() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: SELLER_SHOP_KEY });
}

/** Opens a shop (no shopId) or saves its details. */
export function useSaveShop() {
  const invalidate = useInvalidateShop();
  return useMutation({
    mutationFn: (body: ShopSaveInput & { shopId?: string | null }) =>
      api.shop.manage.saveShop(body),
    onSuccess: (res) => {
      if (res.status === 200) invalidate();
    },
  });
}

export function useSetShopStatus() {
  const invalidate = useInvalidateShop();
  return useMutation({
    mutationFn: (vars: {
      shopId: string;
      status: "open" | "paused" | "closed";
    }) => api.shop.manage.setStatus(vars.shopId, vars.status),
    onSuccess: (res) => {
      if (res.status === 200) invalidate();
    },
  });
}

export function useSellerProducts(shopId: string) {
  return useQuery({
    queryKey: [...SELLER_SHOP_KEY, "products", shopId],
    enabled: !!shopId,
    queryFn: async () => settleEnvelope(await api.shop.manage.products(shopId)),
    staleTime: 10_000,
  });
}

export function useSaveProduct(shopId: string) {
  const invalidate = useInvalidateShop();
  return useMutation({
    mutationFn: (body: ShopProductSaveInput & { productId?: string | null }) =>
      api.shop.manage.saveProduct(shopId, body),
    onSuccess: (res) => {
      if (res.status === 200) invalidate();
    },
  });
}

export function useSetProductStatus() {
  const invalidate = useInvalidateShop();
  return useMutation({
    mutationFn: (vars: {
      productId: string;
      status: "active" | "hidden" | "archived";
    }) => api.shop.manage.setProductStatus(vars.productId, vars.status),
    onSuccess: (res) => {
      if (res.status === 200) invalidate();
    },
  });
}

export function useReorderProducts(shopId: string) {
  const invalidate = useInvalidateShop();
  return useMutation({
    mutationFn: (productIds: string[]) =>
      api.shop.manage.reorderProducts(shopId, productIds),
    onSettled: () => invalidate(),
  });
}

export function useSellerOrders(shopId: string, view: SellerOrderView) {
  return useInfiniteQuery({
    queryKey: [...SELLER_SHOP_KEY, "orders", shopId, view],
    enabled: !!shopId,
    initialPageParam: null as string | null,
    queryFn: async ({ pageParam }) =>
      settleEnvelope(
        await api.shop.manage.orders({ shopId, view, cursor: pageParam }),
      ),
    getNextPageParam: (last) =>
      last.status === 200 ? last.data.nextCursor : null,
    staleTime: 10_000,
  });
}

export function useSellerOrder(code: string) {
  return useQuery({
    queryKey: [...SELLER_SHOP_KEY, "order", code],
    enabled: !!code,
    queryFn: async () => settleEnvelope(await api.shop.manage.order(code)),
    staleTime: 5_000,
  });
}

/** Moves an order on (accept, ready, on its way, hand over, decline, cancel). */
export function useSellerOrderAction() {
  const invalidate = useInvalidateShop();
  return useMutation({
    mutationFn: (vars: { code: string; body: ShopSellerActionBody }) =>
      api.shop.manage.act(vars.code, vars.body),
    // A refusal can still mean the order moved meanwhile (the buyer
    // cancelled): refresh either way.
    onSettled: () => invalidate(),
  });
}

/** The open pickup orders a buyer's 6-digit code opens. */
export function usePickupLookup(shopId: string) {
  return useMutation({
    mutationFn: (pickupCode: string) =>
      api.shop.manage.pickup(shopId, pickupCode),
  });
}

export function useShopInsights(shopId: string, days: number) {
  return useQuery({
    queryKey: [...SELLER_SHOP_KEY, "insights", shopId, days],
    enabled: !!shopId,
    queryFn: async () =>
      settleEnvelope(await api.shop.manage.insights(shopId, days)),
    staleTime: 60_000,
  });
}
