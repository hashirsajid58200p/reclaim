import { Image } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export const MAX_AVATAR_BYTES = 10 * 1024 * 1024;
export const MIN_CROP_ZOOM = 1;
export const MAX_CROP_ZOOM = 4;

export type AvatarUploadSource = "camera" | "gallery" | "files";

export interface PickCustomAvatarResult {
  success: boolean;
  uri?: string;
  error?: string;
  canceled?: boolean;
}

export interface PickedAvatarDraft {
  success: boolean;
  uri?: string;
  width?: number;
  height?: number;
  error?: string;
  canceled?: boolean;
}

export interface SquareCropInput {
  imageWidth: number;
  imageHeight: number;
  viewportSize: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
}

export interface ComputedSquareCrop {
  zoom: number;
  offsetX: number;
  offsetY: number;
  maxOffsetX: number;
  maxOffsetY: number;
  displayWidth: number;
  displayHeight: number;
  crop: {
    originX: number;
    originY: number;
    width: number;
    height: number;
  };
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

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function computeSquareCropRect(input: SquareCropInput): ComputedSquareCrop {
  const safeImgW = Math.max(1, Math.round(input.imageWidth || 1));
  const safeImgH = Math.max(1, Math.round(input.imageHeight || 1));
  const safeViewport = Math.max(1, input.viewportSize || 280);
  const zoom = clamp(input.zoom || 1, MIN_CROP_ZOOM, MAX_CROP_ZOOM);

  const baseScale = Math.max(safeViewport / safeImgW, safeViewport / safeImgH);
  const totalScale = baseScale * zoom;
  const displayWidth = safeImgW * totalScale;
  const displayHeight = safeImgH * totalScale;

  const maxOffsetX = Math.max(0, (displayWidth - safeViewport) / 2);
  const maxOffsetY = Math.max(0, (displayHeight - safeViewport) / 2);
  const offsetX = clamp(input.offsetX || 0, -maxOffsetX, maxOffsetX);
  const offsetY = clamp(input.offsetY || 0, -maxOffsetY, maxOffsetY);

  const imgLeft = (safeViewport - displayWidth) / 2 + offsetX;
  const imgTop = (safeViewport - displayHeight) / 2 + offsetY;

  const rawSide = Math.round(safeViewport / totalScale);
  const maxSquareSide = Math.min(safeImgW, safeImgH);
  const side = clamp(rawSide, 1, maxSquareSide);

  const originX = clamp(Math.round(-imgLeft / totalScale), 0, Math.max(0, safeImgW - side));
  const originY = clamp(Math.round(-imgTop / totalScale), 0, Math.max(0, safeImgH - side));

  return {
    zoom,
    offsetX,
    offsetY,
    maxOffsetX,
    maxOffsetY,
    displayWidth,
    displayHeight,
    crop: {
      originX,
      originY,
      width: side,
      height: side,
    },
  };
}

async function resolveByteSize(uri: string, fallbackSize?: number): Promise<number | undefined> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && typeof info.size === "number") {
      return info.size;
    }
  } catch {
    // Fall back to reported asset size.
  }
  return fallbackSize;
}

const resolveImageDimensions = (uri: string): Promise<{ width: number; height: number } | null> =>
  new Promise((resolve) => {
    if (typeof Image?.getSize !== "function") {
      resolve(null);
      return;
    }
    Image.getSize(
      uri,
      (width, height) => {
        if (width > 0 && height > 0) {
          resolve({ width, height });
        } else {
          resolve(null);
        }
      },
      () => resolve(null)
    );
  });

export async function cleanupAvatarDraftFile(uri?: string): Promise<void> {
  try {
    if (!uri || !FileSystem.cacheDirectory) return;
    if (!uri.startsWith(FileSystem.cacheDirectory)) return;
    await FileSystem.deleteAsync(uri, { idempotent: true });
  } catch {
    // Cleanup is best-effort and must never throw.
  }
}

export async function pickAvatarSourceAsset(
  source: AvatarUploadSource
): Promise<PickedAvatarDraft> {
  try {
    let rawUri: string | undefined;
    let fallbackSize: number | undefined;
    let fallbackWidth: number | undefined;
    let fallbackHeight: number | undefined;

    if (source === "camera") {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        return {
          success: false,
          error: "Camera permission is required to take a photo.",
        };
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 1,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) {
        return { success: false, canceled: true };
      }
      const asset = result.assets[0];
      rawUri = asset.uri;
      fallbackSize = asset.fileSize;
      fallbackWidth = asset.width;
      fallbackHeight = asset.height;
    } else if (source === "gallery") {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted && permission.accessPrivileges !== "limited") {
        return {
          success: false,
          error: "Photo library permission is required to choose a photo.",
        };
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 1,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) {
        return { success: false, canceled: true };
      }
      const asset = result.assets[0];
      rawUri = asset.uri;
      fallbackSize = asset.fileSize;
      fallbackWidth = asset.width;
      fallbackHeight = asset.height;
    } else {
      const result = await DocumentPicker.getDocumentAsync({
        type: "image/*",
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets || result.assets.length === 0) {
        return { success: false, canceled: true };
      }
      const asset = result.assets[0];
      rawUri = asset.uri;
      fallbackSize = asset.size;
    }

    if (!rawUri) {
      return { success: false, error: "Could not load selected image." };
    }

    const sizeBytes = await resolveByteSize(rawUri, fallbackSize);
    if (typeof sizeBytes === "number" && sizeBytes > MAX_AVATAR_BYTES) {
      return { success: false, error: "Image must be 10 MB or smaller." };
    }

    // Bake EXIF orientation once so preview coordinates and crop rect match upright pixels.
    let draftUri = rawUri;
    let width = fallbackWidth && fallbackWidth > 0 ? fallbackWidth : 0;
    let height = fallbackHeight && fallbackHeight > 0 ? fallbackHeight : 0;

    try {
      const normalized = await ImageManipulator.manipulateAsync(rawUri, [], {
        compress: 0.95,
        format: ImageManipulator.SaveFormat.JPEG,
      });
      if (normalized?.uri) {
        draftUri = normalized.uri;
        if (normalized.uri !== rawUri) {
          await cleanupAvatarDraftFile(rawUri);
        }
      }
      if (normalized?.width && normalized?.height) {
        width = normalized.width;
        height = normalized.height;
      }
    } catch {
      // Fall through to real dimension lookup when normalization fails.
    }

    if (width <= 0 || height <= 0) {
      const measured = await resolveImageDimensions(draftUri);
      if (!measured) {
        await cleanupAvatarDraftFile(draftUri);
        return {
          success: false,
          error: "Unsupported or corrupted image file.",
        };
      }
      width = measured.width;
      height = measured.height;
    }

    return {
      success: true,
      uri: draftUri,
      width,
      height,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Could not load selected image.",
    };
  }
}

export async function cropAndStoreCustomAvatar(params: {
  uri: string;
  imageWidth: number;
  imageHeight: number;
  viewportSize: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
}): Promise<PickCustomAvatarResult> {
  try {
    if (!FileSystem.documentDirectory) {
      return { success: false, error: "Local storage is unavailable." };
    }

    const { crop } = computeSquareCropRect({
      imageWidth: params.imageWidth,
      imageHeight: params.imageHeight,
      viewportSize: params.viewportSize,
      zoom: params.zoom,
      offsetX: params.offsetX,
      offsetY: params.offsetY,
    });

    const actions: ImageManipulator.Action[] = [{ crop }];
    if (crop.width > 1024) {
      actions.push({ resize: { width: 1024, height: 1024 } });
    }

    const edited = await ImageManipulator.manipulateAsync(params.uri, actions, {
      compress: 0.9,
      format: ImageManipulator.SaveFormat.JPEG,
    });

    try {
      const sizeBytes = await resolveByteSize(edited.uri);
      if (typeof sizeBytes === "number" && sizeBytes > MAX_AVATAR_BYTES) {
        return { success: false, error: "Image must be 10 MB or smaller." };
      }

      const destinationUri = `${FileSystem.documentDirectory}profile_avatar_${Date.now()}.jpg`;
      await FileSystem.copyAsync({
        from: edited.uri,
        to: destinationUri,
      });

      return { success: true, uri: destinationUri };
    } finally {
      if (edited?.uri) {
        await FileSystem.deleteAsync(edited.uri, { idempotent: true }).catch(() => {});
      }
    }
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Could not crop selected image.",
    };
  }
}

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
    const sizeBytes = await resolveByteSize(asset.uri, asset.size);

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
