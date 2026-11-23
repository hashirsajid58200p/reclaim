import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";

export const MAX_AVATAR_BYTES = 10 * 1024 * 1024;

export interface PickCustomAvatarResult {
  success: boolean;
  uri?: string;
  error?: string;
  canceled?: boolean;
}

const SUPPORTED_IMAGE_EXTENSIONS = new Set([
  "jpg",
  "jpeg",
  "png",
  "webp",
  "gif",
  "heic",
  "heif",
  "bmp",
  "avif",
]);

const MIME_TO_EXTENSION: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/bmp": "bmp",
  "image/avif": "avif",
};

const resolveImageExtension = (
  name?: string,
  uri?: string,
  mimeType?: string
): string => {
  for (const candidate of [name, uri]) {
    if (!candidate) continue;
    const match = candidate.match(/\.([a-zA-Z0-9]+)(?:\?.*)?$/);
    if (match) {
      const ext = match[1].toLowerCase();
      if (SUPPORTED_IMAGE_EXTENSIONS.has(ext)) {
        return ext === "jpeg" ? "jpg" : ext;
      }
    }
  }
  if (mimeType) {
    const mapped = MIME_TO_EXTENSION[mimeType.toLowerCase()];
    if (mapped) return mapped;
  }
  return "jpg";
};

export async function pickAndStoreCustomAvatar(): Promise<PickCustomAvatarResult> {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: "image/*",
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return { success: false, canceled: true };
    }

    const asset = result.assets[0];
    const info = await FileSystem.getInfoAsync(asset.uri);
    const sizeBytes =
      info.exists && typeof info.size === "number" ? info.size : asset.size;

    if (typeof sizeBytes === "number" && sizeBytes > MAX_AVATAR_BYTES) {
      return { success: false, error: "Image must be 10 MB or smaller." };
    }

    if (!FileSystem.documentDirectory) {
      return { success: false, error: "Local storage is unavailable." };
    }

    const ext = resolveImageExtension(asset.name, asset.uri, asset.mimeType);
    const destinationUri = `${FileSystem.documentDirectory}profile_avatar_${Date.now()}.${ext}`;
    await FileSystem.copyAsync({
      from: asset.uri,
      to: destinationUri,
    });

    return { success: true, uri: destinationUri };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Could not load selected image.",
    };
  }
}

export async function deleteCustomAvatarFile(uri?: string): Promise<void> {
  try {
    if (!uri || !FileSystem.documentDirectory) return;
    if (!uri.startsWith(FileSystem.documentDirectory)) return;
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Cleanup is best-effort and must never throw.
  }
}
