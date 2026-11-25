jest.mock("react-native", () => ({
  Image: {
    getSize: jest.fn(),
  },
  Platform: {
    OS: "android",
    select: jest.fn((obj) => obj.android || obj.default),
  },
}));

jest.mock("expo-document-picker", () => ({
  getDocumentAsync: jest.fn(),
}));

jest.mock("expo-image-picker", () => ({
  requestCameraPermissionsAsync: jest.fn(),
  requestMediaLibraryPermissionsAsync: jest.fn(),
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
}));

jest.mock("expo-image-manipulator", () => ({
  SaveFormat: { JPEG: "jpeg", PNG: "png", WEBP: "webp" },
  manipulateAsync: jest.fn(),
}));

import { Image } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as ImageManipulator from "expo-image-manipulator";
import {
  pickAvatarSourceAsset,
  cropAndStoreCustomAvatar,
  cleanupAvatarDraftFile,
} from "../services/profileAvatar";

describe("profileAvatar Service Hardening (Phase 2)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (FileSystem.getInfoAsync as jest.Mock).mockResolvedValue({ exists: true, size: 1024 });
    (FileSystem.copyAsync as jest.Mock).mockResolvedValue(undefined);
    (FileSystem.deleteAsync as jest.Mock).mockResolvedValue(undefined);
  });

  it("resolves real dimensions via Image.getSize instead of fabricating 1000x1000 when files normalization fails", async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///mock/cache/picked.png", size: 1024 }],
    });
    (ImageManipulator.manipulateAsync as jest.Mock).mockRejectedValueOnce(
      new Error("Manipulator unavailable")
    );
    (Image.getSize as jest.Mock).mockImplementationOnce((_uri, onSuccess) => onSuccess(400, 600));

    const result = await pickAvatarSourceAsset("files");

    expect(result.success).toBe(true);
    expect(result.width).toBe(400);
    expect(result.height).toBe(600);
    expect(result.width).not.toBe(1000);
  });

  it("returns clean error and cleans up cached draft if both normalization and Image.getSize fail", async () => {
    (DocumentPicker.getDocumentAsync as jest.Mock).mockResolvedValueOnce({
      canceled: false,
      assets: [{ uri: "file:///mock/cache/corrupt.png", size: 1024 }],
    });
    (ImageManipulator.manipulateAsync as jest.Mock).mockRejectedValueOnce(new Error("Bad format"));
    (Image.getSize as jest.Mock).mockImplementationOnce((_uri, _ok, onErr) =>
      onErr(new Error("Unreadable"))
    );

    const result = await pickAvatarSourceAsset("files");

    expect(result.success).toBe(false);
    expect(result.error).toBe("Unsupported or corrupted image file.");
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith("file:///mock/cache/corrupt.png", {
      idempotent: true,
    });
  });

  it("deletes temporary edited.uri after copyAsync succeeds or fails in cropAndStoreCustomAvatar", async () => {
    (ImageManipulator.manipulateAsync as jest.Mock).mockResolvedValueOnce({
      uri: "file:///mock/cache/edited_temp.jpg",
      width: 400,
      height: 400,
    });

    const okResult = await cropAndStoreCustomAvatar({
      uri: "file:///mock/cache/draft.jpg",
      imageWidth: 800,
      imageHeight: 600,
      viewportSize: 280,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    });

    expect(okResult).toEqual({
      success: true,
      uri: expect.stringMatching(/^file:\/\/\/mock\/documents\/profile_avatar_\d+\.jpg$/),
    });
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith("file:///mock/cache/edited_temp.jpg", {
      idempotent: true,
    });

    jest.clearAllMocks();
    (ImageManipulator.manipulateAsync as jest.Mock).mockResolvedValueOnce({
      uri: "file:///mock/cache/edited_temp_2.jpg",
      width: 400,
      height: 400,
    });
    (FileSystem.copyAsync as jest.Mock).mockRejectedValueOnce(new Error("Disk full"));

    const failResult = await cropAndStoreCustomAvatar({
      uri: "file:///mock/cache/draft.jpg",
      imageWidth: 800,
      imageHeight: 600,
      viewportSize: 280,
      zoom: 1,
      offsetX: 0,
      offsetY: 0,
    });

    expect(failResult.success).toBe(false);
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith("file:///mock/cache/edited_temp_2.jpg", {
      idempotent: true,
    });
  });

  it("cleanupAvatarDraftFile only deletes URIs inside cacheDirectory", async () => {
    await cleanupAvatarDraftFile("file:///mock/cache/draft_123.jpg");
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith("file:///mock/cache/draft_123.jpg", {
      idempotent: true,
    });

    jest.clearAllMocks();
    await cleanupAvatarDraftFile("file:///mock/documents/saved_avatar.jpg");
    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
  });
});
