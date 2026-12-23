import { BottomBar, Button } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { useRouter } from "expo-router";
import { useShopCart } from "./cart";
import { useSayMoney } from "./shopBits";

// "View cart" at the foot of a shop's page and its items' screens, while
// the cart holds this shop's items.

export function CartBar({ shopId }: { shopId: string }) {
  const t = useTranslations("shopApp");
  const router = useRouter();
  const { cart, count, subtotalMinor } = useShopCart();
  const say = useSayMoney(cart?.currency);
  if (!cart || cart.shopId !== shopId || count === 0) return null;
  return (
    <BottomBar>
      <Button
        title={t("viewCart", { count, total: say(subtotalMinor) })}
        leftIcon="bag-handle-outline"
        fullWidth
        onPress={() =>
          router.push({
            pathname: "/(app)/shop/[slug]/cart",
            params: { slug: cart.shopSlug },
          })
        }
      />
    </BottomBar>
  );
}
