import { useSession } from "@/auth/SessionProvider";
import { api } from "@/lib/api";
import { EnvelopeError, settleEnvelope } from "@/lib/envelope";
import type { ShopBrowseQuery, ShopCheckoutBody } from "@abonten/api-client";
import type {
  ShopBuyerOrder,
  ShopCartLineInput,
  ShopFulfilment,
  ShopOrderPage,
  ShopProductPage,
} from "@abonten/types/shopType";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

// The buyer's side of the Shop for the app (docs/architecture/shop.md).
// Every read and write goes through /api/mobile/shop (the shop
// tables are service-role only). Keys carry the signed-in user, and none of
// them is in the persisted-query allowlist: orders are money, and a shop's
// stock and prices must never be shown from a stale cache file.

export const SHOP_KEY = ["mobile", "shop"] as const;

function useUserId(): string | null {
  const { session } = useSession();
  return session?.user.id ?? null;
}

/** A page of a list, or a thrown error: a list has nothing to say about a
 * definite refusal except that it could not be read. */
function pageOrThrow<T>(res: {
  status: number;
  message?: string;
  data?: T;
}): T {
  if (res.status === 200 && res.data !== undefined) return res.data;
  throw new EnvelopeError(res.status, res.message);
}

/** Whether the Shop is on for this person, and its limits. */
export function useShopProgram() {
  const userId = useUserId();
  return useQuery({
    queryKey: [...SHOP_KEY, "program", userId],
    queryFn: async () => settleEnvelope(await api.shop.program()),
    staleTime: 5 * 60_000,
  });
}

/** True only once the server said the Shop is on for this person. */
export function useShopEnabled(): boolean {
  const program = useShopProgram();
  return program.data?.status === 200 && program.data.data.enabled === true;
}

export type ShopBrowseFilter = Pick<
  ShopBrowseQuery,
  "category" | "query" | "lat" | "lng" | "countryCode"
>;

/** Products across shops (Explore › Shop), nearest first. */
export function useShopBrowse(filter: ShopBrowseFilter, enabled = true) {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: [...SHOP_KEY, "browse", userId, filter],
    enabled,
    initialPageParam: null as string | null,
    getNextPageParam: (last: ShopProductPage) => last.nextCursor,
    queryFn: async ({ pageParam }) =>
      pageOrThrow(
        settleEnvelope(
          await api.shop.products({
            ...filter,
            cursor: pageParam,
            limit: 24,
          }),
        ),
      ),
  });
}

/** A shop's page by its slug, with its first products. */
export function useShopPage(slug: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...SHOP_KEY, "page", userId, slug],
    enabled: !!slug,
    queryFn: async () => settleEnvelope(await api.shop.page(slug as string)),
    staleTime: 30_000,
  });
}

/** A shop's items after the first page its page brought (the page call
 * takes a cursor; the products call lists across shops). */
export function useShopMoreProducts(
  slug: string | undefined,
  firstCursor: string | null | undefined,
  /** Asked for ("Show more" pressed, or the list's end reached). */
  wanted: boolean,
) {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: [...SHOP_KEY, "more", userId, slug, firstCursor],
    enabled: wanted && !!slug && !!firstCursor,
    initialPageParam: firstCursor ?? null,
    getNextPageParam: (last: ShopProductPage) => last.nextCursor,
    queryFn: async ({ pageParam }) =>
      pageOrThrow(
        settleEnvelope(await api.shop.page(slug as string, pageParam)),
      ).products,
  });
}

/** A place's shop or menu (data null: nothing to show there). */
export function usePlaceShop(placeId: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...SHOP_KEY, "place", userId, placeId],
    enabled: !!placeId,
    queryFn: async () =>
      settleEnvelope(await api.shop.place(placeId as string)),
    staleTime: 60_000,
  });
}

/** An event's Extras (its organizer's items picked up there). */
export function useEventExtras(eventId: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...SHOP_KEY, "extras", userId, eventId],
    enabled: !!eventId,
    queryFn: async () =>
      settleEnvelope(await api.shop.eventExtras(eventId as string)),
    staleTime: 60_000,
  });
}

/** One product with its options and shop. */
export function useShopProduct(productId: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...SHOP_KEY, "product", userId, productId],
    enabled: !!productId,
    queryFn: async () =>
      settleEnvelope(await api.shop.product(productId as string)),
    staleTime: 15_000,
  });
}

/** What the cart costs now: display only, the order is priced again. */
export function useShopQuote(
  input: {
    shopId: string;
    lines: ShopCartLineInput[];
    fulfilment: ShopFulfilment;
  } | null,
) {
  const userId = useUserId();
  return useQuery({
    queryKey: [...SHOP_KEY, "quote", userId, input],
    enabled: !!input && input.lines.length > 0,
    queryFn: async () =>
      settleEnvelope(
        await api.shop.quote({
          shopId: input?.shopId ?? "",
          lines: (input?.lines ?? []).map((l) => ({
            productId: l.productId,
            optionId: l.optionId ?? null,
            quantity: l.quantity,
          })),
          fulfilment: input?.fulfilment ?? "pickup",
        }),
      ),
    staleTime: 0,
    retry: 1,
  });
}

export function usePlaceShopOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: ShopCheckoutBody) => api.shop.placeOrder(body),
    onSuccess: (res) => {
      if (res.status === 200) {
        void qc.invalidateQueries({ queryKey: [...SHOP_KEY, "orders"] });
      }
    },
  });
}

/** The buyer's orders, newest first. */
export function useMyShopOrders(enabled = true) {
  const userId = useUserId();
  return useInfiniteQuery({
    queryKey: [...SHOP_KEY, "orders", userId],
    enabled: enabled && !!userId,
    initialPageParam: null as string | null,
    getNextPageParam: (last: ShopOrderPage<ShopBuyerOrder>) => last.nextCursor,
    queryFn: async ({ pageParam }) =>
      pageOrThrow(settleEnvelope(await api.shop.orders(pageParam))),
  });
}

export function shopOrderKey(userId: string | null, code: string) {
  return [...SHOP_KEY, "orders", userId, "one", code] as const;
}

/** One order; asks again every few seconds while it is moving. */
export function useMyShopOrder(code: string | undefined) {
  const userId = useUserId();
  return useQuery({
    queryKey: shopOrderKey(userId, code ?? ""),
    enabled: !!code && !!userId,
    queryFn: async () => settleEnvelope(await api.shop.order(code as string)),
    refetchInterval: (q) => {
      const res = q.state.data;
      if (res?.status !== 200) return false;
      // A refund on its way, or an order waiting for the shop: look again
      // now and then while the screen is open.
      const o = res.data;
      if (o.refundStatus === "planned" || o.refundStatus === "requesting") {
        return 15_000;
      }
      return o.status === "paid" ? 30_000 : false;
    },
  });
}

export function usePayShopOrder(code: string) {
  return useMutation({
    mutationFn: (body: {
      paymentMethodId?: string | null;
      method?: string | null;
    }) => api.shop.payOrder(code, body),
  });
}

export function useCancelShopOrder(code: string) {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: () => api.shop.cancelOrder(code),
    onSuccess: (res) => {
      if (res.status === 200) qc.setQueryData(shopOrderKey(userId, code), res);
      void qc.invalidateQueries({ queryKey: [...SHOP_KEY, "orders"] });
    },
  });
}

export function useReportShopProblem(code: string) {
  const qc = useQueryClient();
  const userId = useUserId();
  return useMutation({
    mutationFn: (note: string) => api.shop.reportProblem(code, note),
    onSuccess: (res) => {
      if (res.status === 200) qc.setQueryData(shopOrderKey(userId, code), res);
      void qc.invalidateQueries({ queryKey: [...SHOP_KEY, "orders"] });
    },
  });
}
