import { useSession } from "@/auth/SessionProvider";
import type { ShopPhoto } from "@abonten/types/shopType";
import { File, Paths } from "expo-file-system";
import { useCallback, useEffect, useSyncExternalStore } from "react";

// The buyer's cart: one shop per cart (an order is one shop's), kept in
// memory for the screens that share it (shop page, item, cart) and on disk
// per account, so closing the app does not empty it. It is a note of what
// the person picked, nothing more: names and prices here are for the list
// only, and the order is priced again by the server (quote, then
// shop_order_create). Not the React Query persister: it is not a server
// answer. A cart left alone for two weeks is dropped.

export type CartLine = {
  productId: string;
  optionId: string | null;
  quantity: number;
  name: string;
  optionName: string | null;
  unitMinor: number;
  photo: ShopPhoto | null;
  /** The most that may be ordered (max per order, stock), when known. */
  maxQuantity: number | null;
};

export type CartShop = {
  shopId: string;
  shopSlug: string;
  shopName: string;
  currency: string;
};

export type Cart = CartShop & { lines: CartLine[]; updatedAt: string };

const MAX_LINES = 50;
const MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const GUEST = "guest";

const carts = new Map<string, Cart | null>();
const loaded = new Set<string>();
const listeners = new Set<() => void>();

function emit() {
  for (const l of listeners) l();
}

function fileFor(owner: string): File {
  return new File(Paths.document, `shop-cart-${owner}.json`);
}

function sanitize(raw: unknown): Cart | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Partial<Cart>;
  if (
    typeof r.shopId !== "string" ||
    typeof r.shopSlug !== "string" ||
    typeof r.shopName !== "string" ||
    typeof r.currency !== "string" ||
    !Array.isArray(r.lines)
  ) {
    return null;
  }
  const at = typeof r.updatedAt === "string" ? Date.parse(r.updatedAt) : 0;
  if (!Number.isFinite(at) || Date.now() - at > MAX_AGE_MS) return null;
  const lines: CartLine[] = [];
  for (const item of r.lines) {
    const l = item as Partial<CartLine> | null;
    if (
      !l ||
      typeof l.productId !== "string" ||
      typeof l.name !== "string" ||
      typeof l.quantity !== "number" ||
      !Number.isInteger(l.quantity) ||
      l.quantity < 1 ||
      typeof l.unitMinor !== "number"
    ) {
      continue;
    }
    lines.push({
      productId: l.productId,
      optionId: typeof l.optionId === "string" ? l.optionId : null,
      quantity: Math.min(l.quantity, 100),
      name: l.name,
      optionName: typeof l.optionName === "string" ? l.optionName : null,
      unitMinor: l.unitMinor,
      photo:
        l.photo && typeof l.photo.publicId === "string"
          ? { publicId: l.photo.publicId, version: l.photo.version ?? null }
          : null,
      maxQuantity: typeof l.maxQuantity === "number" ? l.maxQuantity : null,
    });
    if (lines.length >= MAX_LINES) break;
  }
  if (lines.length === 0) return null;
  return {
    shopId: r.shopId,
    shopSlug: r.shopSlug,
    shopName: r.shopName,
    currency: r.currency,
    lines,
    updatedAt: r.updatedAt as string,
  };
}

async function readFile(owner: string): Promise<Cart | null> {
  try {
    const file = fileFor(owner);
    if (!file.exists) return null;
    return sanitize(JSON.parse(await file.text()));
  } catch {
    return null;
  }
}

function writeFile(owner: string, cart: Cart | null): void {
  try {
    const file = fileFor(owner);
    if (!cart) {
      if (file.exists) file.delete();
      return;
    }
    file.write(JSON.stringify(cart));
  } catch {
    // Losing the copy on disk only means the cart is gone after a restart.
  }
}

async function load(owner: string): Promise<void> {
  if (loaded.has(owner)) return;
  loaded.add(owner);
  let cart = await readFile(owner);
  // Picked before signing in: the cart follows the person into their
  // account when the account has none of its own.
  if (!cart && owner !== GUEST) {
    const guest = carts.get(GUEST) ?? (await readFile(GUEST));
    if (guest) {
      cart = guest;
      carts.set(GUEST, null);
      writeFile(GUEST, null);
      writeFile(owner, cart);
    }
  }
  // Something may have been added while the file was read.
  if (!carts.get(owner)) carts.set(owner, cart);
  emit();
}

function save(owner: string, cart: Cart | null): void {
  const next = cart && cart.lines.length > 0 ? cart : null;
  carts.set(owner, next);
  writeFile(owner, next);
  emit();
}

function sameLine(a: CartLine, productId: string, optionId: string | null) {
  return a.productId === productId && a.optionId === optionId;
}

function clampQuantity(quantity: number, max: number | null): number {
  const top = Math.min(max ?? 100, 100);
  return Math.max(1, Math.min(quantity, top));
}

export type AddResult = "added" | "other_shop";

export function useShopCart() {
  const { session } = useSession();
  const owner = session?.user.id ?? GUEST;

  useEffect(() => {
    void load(owner);
  }, [owner]);

  const cart = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => carts.get(owner) ?? null,
  );

  /** Adds a line; "other_shop" when the cart holds another shop's items. */
  const add = useCallback(
    (shop: CartShop, line: CartLine): AddResult => {
      const current = carts.get(owner) ?? null;
      if (current && current.shopId !== shop.shopId) return "other_shop";
      const lines = [...(current?.lines ?? [])];
      const i = lines.findIndex((l) =>
        sameLine(l, line.productId, line.optionId),
      );
      if (i >= 0) {
        const existing = lines[i] as CartLine;
        lines[i] = {
          ...line,
          quantity: clampQuantity(
            existing.quantity + line.quantity,
            line.maxQuantity,
          ),
        };
      } else {
        if (lines.length >= MAX_LINES) return "added";
        lines.push({
          ...line,
          quantity: clampQuantity(line.quantity, line.maxQuantity),
        });
      }
      save(owner, { ...shop, lines, updatedAt: new Date().toISOString() });
      return "added";
    },
    [owner],
  );

  /** Empties the cart and starts it again with this shop's line. */
  const replaceWith = useCallback(
    (shop: CartShop, line: CartLine) => {
      save(owner, {
        ...shop,
        lines: [
          { ...line, quantity: clampQuantity(line.quantity, line.maxQuantity) },
        ],
        updatedAt: new Date().toISOString(),
      });
    },
    [owner],
  );

  const setQuantity = useCallback(
    (productId: string, optionId: string | null, quantity: number) => {
      const current = carts.get(owner) ?? null;
      if (!current) return;
      const lines = current.lines
        .map((l) =>
          sameLine(l, productId, optionId)
            ? { ...l, quantity: clampQuantity(quantity, l.maxQuantity) }
            : l,
        )
        .filter((l) => !(sameLine(l, productId, optionId) && quantity < 1));
      save(owner, { ...current, lines, updatedAt: new Date().toISOString() });
    },
    [owner],
  );

  const remove = useCallback(
    (productId: string, optionId: string | null) => {
      const current = carts.get(owner) ?? null;
      if (!current) return;
      save(owner, {
        ...current,
        lines: current.lines.filter((l) => !sameLine(l, productId, optionId)),
        updatedAt: new Date().toISOString(),
      });
    },
    [owner],
  );

  const clear = useCallback(() => save(owner, null), [owner]);

  const count = cart?.lines.reduce((n, l) => n + l.quantity, 0) ?? 0;
  const subtotalMinor =
    cart?.lines.reduce((n, l) => n + l.unitMinor * l.quantity, 0) ?? 0;

  return {
    cart,
    count,
    subtotalMinor,
    add,
    replaceWith,
    setQuantity,
    remove,
    clear,
  };
}
