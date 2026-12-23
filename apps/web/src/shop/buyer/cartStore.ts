"use client";

import { useCurrentUser } from "@/hooks/useCurrentUser";
import type { ShopPhoto } from "@abonten/types/shopType";
import { useCallback, useEffect, useSyncExternalStore } from "react";

// The buyer's cart (docs/architecture/shop.md): one shop at a time,
// kept in this browser only. Each person has their own (the key carries
// their id; signed out it is "guest", and a guest cart is taken over by the
// first account that signs in here with an empty one). Prices shown from
// here are a reminder only: the order is priced again on the server.

export type CartLine = {
  productId: string;
  optionId: string | null;
  quantity: number;
  name: string;
  optionName: string | null;
  unitMinor: number;
  photo: ShopPhoto | null;
  maxPerOrder: number | null;
};

export type ShopCart = {
  shopId: string;
  shopSlug: string;
  shopName: string;
  currency: string;
  lines: CartLine[];
  updatedAt: number;
};

const PREFIX = "abn_shop_cart:";
const GUEST = "guest";
const CHANGED = "abn-shop-cart-changed";
// A cart nobody touched for a fortnight is stale (prices and stock moved).
const STALE_MS = 14 * 24 * 60 * 60 * 1000;

const keyFor = (person: string) => `${PREFIX}${person}`;

function read(person: string): ShopCart | null {
  try {
    const raw = window.localStorage.getItem(keyFor(person));
    if (!raw) return null;
    const cart = JSON.parse(raw) as ShopCart;
    if (
      !cart ||
      typeof cart.shopId !== "string" ||
      !Array.isArray(cart.lines) ||
      Date.now() - (cart.updatedAt ?? 0) > STALE_MS
    ) {
      return null;
    }
    return cart;
  } catch {
    return null;
  }
}

function write(person: string, cart: ShopCart | null): void {
  try {
    if (!cart || cart.lines.length === 0) {
      window.localStorage.removeItem(keyFor(person));
    } else {
      window.localStorage.setItem(keyFor(person), JSON.stringify(cart));
    }
  } catch {
    // Private mode or full storage: the cart lives for this page only.
  }
  window.dispatchEvent(new Event(CHANGED));
}

// useSyncExternalStore needs the same object while nothing changed.
const snapshots = new Map<
  string,
  { raw: string | null; cart: ShopCart | null }
>();

function snapshot(person: string): ShopCart | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(keyFor(person));
  } catch {
    raw = null;
  }
  const cached = snapshots.get(person);
  if (cached && cached.raw === raw) return cached.cart;
  const cart = raw ? read(person) : null;
  snapshots.set(person, { raw, cart });
  return cart;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export const sameLine = (
  a: Pick<CartLine, "productId" | "optionId">,
  b: Pick<CartLine, "productId" | "optionId">,
) =>
  a.productId === b.productId && (a.optionId ?? null) === (b.optionId ?? null);

export function cartCount(cart: ShopCart | null): number {
  return cart?.lines.reduce((n, l) => n + l.quantity, 0) ?? 0;
}

export function cartSubtotalMinor(cart: ShopCart | null): number {
  return cart?.lines.reduce((n, l) => n + l.unitMinor * l.quantity, 0) ?? 0;
}

export function useShopCart() {
  const { data: user, isPending } = useCurrentUser();
  const person = user?.id ?? GUEST;

  // A guest's cart goes with them when they sign in (unless they already
  // had one of their own).
  useEffect(() => {
    if (isPending || !user?.id) return;
    const guest = read(GUEST);
    if (!guest) return;
    if (!read(user.id)) write(user.id, guest);
    write(GUEST, null);
  }, [isPending, user?.id]);

  const cart = useSyncExternalStore(
    subscribe,
    () => snapshot(person),
    () => null,
  );

  /** Adds a line; false when the cart holds another shop's items. */
  const add = useCallback(
    (
      shop: Pick<ShopCart, "shopId" | "shopSlug" | "shopName" | "currency">,
      line: CartLine,
      { replace = false }: { replace?: boolean } = {},
    ): boolean => {
      const current = read(person);
      if (current && current.shopId !== shop.shopId && !replace) return false;
      const base: ShopCart =
        current && current.shopId === shop.shopId
          ? current
          : { ...shop, lines: [], updatedAt: Date.now() };
      const existing = base.lines.find((l) => sameLine(l, line));
      const lines = existing
        ? base.lines.map((l) =>
            sameLine(l, line)
              ? { ...line, quantity: l.quantity + line.quantity }
              : l,
          )
        : [...base.lines, line];
      write(person, {
        ...base,
        ...shop,
        lines: lines.map((l) => ({
          ...l,
          quantity:
            l.maxPerOrder != null
              ? Math.min(l.quantity, l.maxPerOrder)
              : Math.min(l.quantity, 100),
        })),
        updatedAt: Date.now(),
      });
      return true;
    },
    [person],
  );

  const setQuantity = useCallback(
    (line: Pick<CartLine, "productId" | "optionId">, quantity: number) => {
      const current = read(person);
      if (!current) return;
      write(person, {
        ...current,
        lines: current.lines
          .map((l) => (sameLine(l, line) ? { ...l, quantity } : l))
          .filter((l) => l.quantity > 0),
        updatedAt: Date.now(),
      });
    },
    [person],
  );

  const remove = useCallback(
    (line: Pick<CartLine, "productId" | "optionId">) => setQuantity(line, 0),
    [setQuantity],
  );

  const clear = useCallback(() => write(person, null), [person]);

  return { cart, add, setQuantity, remove, clear, ready: !isPending };
}
