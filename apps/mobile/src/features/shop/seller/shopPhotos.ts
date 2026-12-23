import { uploadToCloudinary } from "@/lib/cloudinaryUpload";
import type { ShopPhoto } from "@abonten/types/shopType";
import * as ImagePicker from "expo-image-picker";

// Shop and item photos: picked from the library, sent straight to
// Cloudinary with a signature for the acting account's shop_photos folder
// (/api/mobile/uploads/signature, kind shop_photo, re-checked against
// shop.manage); the shop or item is then saved with their public ids and
// the server checks each new one sits in that account's folder.

export async function pickShopPhotos(limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return [];
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsMultipleSelection: limit > 1,
    selectionLimit: limit,
    quality: 0.8,
  });
  if (picked.canceled || !picked.assets?.length) return [];
  return picked.assets.slice(0, limit).map((a) => a.uri);
}

export async function uploadShopPhoto(
  uri: string,
  onProgress?: (fraction: number) => void,
): Promise<ShopPhoto> {
  const up = await uploadToCloudinary(uri, "shop_photo", { onProgress });
  return { publicId: up.publicId, version: String(up.version) };
}
