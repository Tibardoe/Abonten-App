import { QueryUnavailable } from "@/components/app/QueryUnavailable";
import { SellerOrderDetail } from "@/features/shop/seller/SellerOrderDetail";
import { useSellerOrder } from "@/features/shop/seller/useSellerShop";
import { TeamRoleBlocked } from "@/features/teams/ManagingAs";
import { useActingTeams } from "@/features/teams/useTeams";
import { useQueryView } from "@/lib/useQueryView";
import { EmptyState, Refresher } from "@abonten/ui-native";
import { useTranslations } from "@abonten/ui-native/i18n";
import { Stack, useLocalSearchParams } from "expo-router";
import { ScrollView, View } from "react-native";

// One shop order for its seller (the "New order" notice opens this).
export default function SellerShopOrderScreen() {
  const t = useTranslations("shopAppSeller");
  const { code } = useLocalSearchParams<{ code: string }>();
  const orderCode = (code ?? "").toUpperCase();
  const { current, can } = useActingTeams();
  const q = useSellerOrder(orderCode);
  const view = useQueryView(q);
  const order = q.data?.status === 200 ? q.data.data : null;

  if (current && !can("orders.fulfil")) return <TeamRoleBlocked />;

  return (
    <View className="flex-1 bg-background">
      <Stack.Screen options={{ title: t("orders.title") }} />
      {q.data && q.data.status !== 200 ? (
        <EmptyState
          icon="receipt-outline"
          title={
            q.data.status === 404
              ? t("orders.notFound")
              : t("orders.couldNotLoadOne")
          }
          description={
            q.data.status === 404 ? t("orders.notFoundBody") : q.data.message
          }
          actionLabel={t("retry")}
          onAction={() => q.refetch()}
        />
      ) : !order ? (
        <QueryUnavailable
          view={view}
          subject={t("orders.subjectOne")}
          onRetry={() => q.refetch()}
        />
      ) : (
        <ScrollView
          contentContainerClassName="gap-4 p-4 pb-16"
          refreshControl={<Refresher onRefresh={() => q.refetch()} />}
        >
          <SellerOrderDetail order={order} />
        </ScrollView>
      )}
    </View>
  );
}
