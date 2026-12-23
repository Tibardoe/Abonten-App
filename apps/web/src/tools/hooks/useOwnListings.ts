"use client";

import getOrganizerEvents from "@/actions/getOrganizerEvents";
import getOrganizerPlaces from "@/actions/getOrganizerPlaces";
import { getSellerShopHome } from "@/actions/shop/getSellerShopHome";
import { listSellerShopProducts } from "@/actions/shop/listSellerShopProducts";
import { productHref } from "@/shop/buyer/shopImages";
import { eventPath, placePath } from "@abonten/core/seo/paths";
import { useQuery } from "@tanstack/react-query";
import { toolKeys } from "../toolKeys";

export type OwnListing = {
  id: string;
  title: string;
  /** Its public page, when it has one. */
  path: string | null;
};

/**
 * The account's own events (not ended, not cancelled), places and shop
 * items, for pointing an update at one or choosing which page's links and
 * questions to edit. Each list is asked for only when wanted; one that
 * fails reads as empty (the choice is optional, and the service checks
 * ownership again either way).
 */
export function useOwnListings({
  events = true,
  places = true,
  products = false,
}: {
  events?: boolean;
  places?: boolean;
  products?: boolean;
} = {}) {
  const eventsQuery = useQuery({
    queryKey: toolKeys.ownEvents(),
    enabled: events,
    staleTime: 60_000,
    queryFn: async (): Promise<OwnListing[]> => {
      const res = await getOrganizerEvents({ pageSize: 50 });
      if (res.status !== 200) return [];
      const now = Date.now();
      return res.data
        .filter(
          (e) =>
            e.status !== "canceled" &&
            e.status !== "archived" &&
            !(e.ends_at && new Date(e.ends_at).getTime() < now),
        )
        .map((e) => ({
          id: e.id,
          title: e.title,
          path: e.event_code ? eventPath(e.event_code) : null,
        }));
    },
  });

  const placesQuery = useQuery({
    queryKey: toolKeys.ownPlaces(),
    enabled: places,
    staleTime: 60_000,
    queryFn: async (): Promise<OwnListing[]> => {
      const res = await getOrganizerPlaces({ pageSize: 50 });
      if (res.status !== 200) return [];
      return res.data
        .filter((p) => p.status !== "deleted")
        .map((p) => ({
          id: p.id,
          title: p.name,
          path: p.slug ? placePath(p.slug) : null,
        }));
    },
  });

  const productsQuery = useQuery({
    queryKey: toolKeys.ownProducts(),
    enabled: products,
    staleTime: 60_000,
    queryFn: async (): Promise<OwnListing[]> => {
      const home = await getSellerShopHome();
      if (home.status !== 200) return [];
      const lists = await Promise.all(
        home.data.shops
          .filter((shop) => shop.status !== "closed")
          .map((shop) => listSellerShopProducts({ shopId: shop.id })),
      );
      return lists.flatMap((list) =>
        list.status === 200
          ? list.data
              .filter((p) => p.status === "active")
              .map((p) => ({
                id: p.id,
                title: p.name,
                path: productHref(p.shopSlug, p.id),
              }))
          : [],
      );
    },
  });

  return {
    events: eventsQuery.data ?? [],
    places: placesQuery.data ?? [],
    products: productsQuery.data ?? [],
    isPending:
      (events && eventsQuery.isPending) ||
      (places && placesQuery.isPending) ||
      (products && productsQuery.isPending),
  };
}
