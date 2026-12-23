"use client";

import type { ShopProductView } from "@abonten/types/shopType";
import ShopProductCard from "./ShopProductCard";

/** Products as a responsive grid of cards. */
export default function ShopProductGrid({
  products,
  showShop = false,
  priorityCount = 0,
}: {
  products: ShopProductView[];
  showShop?: boolean;
  /** How many of the first cards load their photo eagerly. */
  priorityCount?: number;
}) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {products.map((product, index) => (
        <li key={product.id} className="flex">
          <ShopProductCard
            product={product}
            showShop={showShop}
            priority={index < priorityCount}
          />
        </li>
      ))}
    </ul>
  );
}
