import { buildCloudinaryUrl } from "@abonten/core/cloudinaryUrl";
import type { ShopPhoto } from "@abonten/types/shopType";
import { Icon } from "@abonten/ui-native";
import { Image } from "expo-image";
import { View } from "react-native";

/** A square shop or item photo, or a quiet placeholder when there is none. */
export function ShopThumb({
  photo,
  size = 56,
  radius = 10,
}: {
  photo: ShopPhoto | null | undefined;
  size?: number;
  radius?: number;
}) {
  if (!photo) {
    return (
      <View
        className="items-center justify-center bg-muted"
        style={{ width: size, height: size, borderRadius: radius }}
        accessible={false}
      >
        <Icon name="pricetag-outline" size={size / 2.6} tone="muted" />
      </View>
    );
  }
  return (
    <Image
      source={{
        uri: buildCloudinaryUrl(photo.publicId, photo.version ?? null, {
          width: size,
          height: size,
        }),
      }}
      style={{ width: size, height: size, borderRadius: radius }}
      contentFit="cover"
      transition={150}
      accessible={false}
    />
  );
}
