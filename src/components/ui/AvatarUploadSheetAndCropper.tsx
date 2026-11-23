import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  PanResponder,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import {
  Camera,
  Check,
  FolderOpen,
  Images,
  RefreshCw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react-native";
import { ThemeColors } from "../../theme/tokens";
import { SpringPressable } from "./AnimatedPrimitives";
import { HapticsService } from "../../services/haptics";
import {
  AvatarUploadSource,
  computeSquareCropRect,
  cropAndStoreCustomAvatar,
  MAX_CROP_ZOOM,
  MIN_CROP_ZOOM,
  pickAvatarSourceAsset,
} from "../../services/profileAvatar";

interface DraftImage {
  uri: string;
  width: number;
  height: number;
}

export interface AvatarUploadSheetAndCropperProps {
  visible: boolean;
  hasCustomAvatar: boolean;
  isDark: boolean;
  tokens: ThemeColors;
  onClose: () => void;
  onRequestReplace?: () => void;
  onCropped: (uri: string) => void;
  onError: (message: string) => void;
  onRemoveCustomAvatar?: () => void;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const AvatarUploadSheetAndCropper: React.FC<AvatarUploadSheetAndCropperProps> = ({
  visible,
  hasCustomAvatar,
  isDark,
  tokens,
  onClose,
  onRequestReplace,
  onCropped,
  onError,
  onRemoveCustomAvatar,
}) => {
  const { width: windowWidth } = useWindowDimensions();
  const [isPickingSource, setIsPickingSource] = useState(false);
  const [isSavingCrop, setIsSavingCrop] = useState(false);
  const [draftImage, setDraftImage] = useState<DraftImage | null>(null);

  const [zoom, setZoom] = useState(MIN_CROP_ZOOM);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [sliderWidth, setSliderWidth] = useState(200);

  const cropSize = Math.min(276, Math.max(200, Math.round(windowWidth - 76)));
  const titleColor = tokens.textPrimary;
  const subtitleColor = tokens.textSecondary;
  const sheetBg = isDark ? "#252323" : tokens.surface;
  const cardBg = isDark ? "#1C1B1B" : tokens.surfaceRaised;
  const borderColor = isDark ? "#2E2B2A" : tokens.borderSubtle;

  const zoomRef = useRef(zoom);
  const offsetRef = useRef(offset);
  const draftRef = useRef(draftImage);
  const cropSizeRef = useRef(cropSize);
  const sliderWidthRef = useRef(sliderWidth);

  zoomRef.current = zoom;
  offsetRef.current = offset;
  draftRef.current = draftImage;
  cropSizeRef.current = cropSize;
  sliderWidthRef.current = sliderWidth;

  const gestureModeRef = useRef<"none" | "pan" | "pinch">("none");
  const panStartRef = useRef({ x: 0, y: 0 });
  const pinchStartDistRef = useRef(0);
  const pinchStartZoomRef = useRef(1);
  const sliderStartRatioRef = useRef(0);

  useEffect(() => {
    if (!visible && !draftImage) {
      setIsPickingSource(false);
      setIsSavingCrop(false);
    }
  }, [visible, draftImage]);

  const applyZoomAndOffset = (nextZoomRaw: number, nextXRaw: number, nextYRaw: number) => {
    const activeDraft = draftRef.current;
    if (!activeDraft) return;
    const computed = computeSquareCropRect({
      imageWidth: activeDraft.width,
      imageHeight: activeDraft.height,
      viewportSize: cropSizeRef.current,
      zoom: nextZoomRaw,
      offsetX: nextXRaw,
      offsetY: nextYRaw,
    });
    zoomRef.current = computed.zoom;
    offsetRef.current = { x: computed.offsetX, y: computed.offsetY };
    setZoom(computed.zoom);
    setOffset({ x: computed.offsetX, y: computed.offsetY });
  };

  const cropPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const touches = evt.nativeEvent.touches;
          if (touches && touches.length >= 2) {
            gestureModeRef.current = "pinch";
            const dx = touches[0].pageX - touches[1].pageX;
            const dy = touches[0].pageY - touches[1].pageY;
            pinchStartDistRef.current = Math.max(1, Math.hypot(dx, dy));
            pinchStartZoomRef.current = zoomRef.current;
          } else {
            gestureModeRef.current = "pan";
            panStartRef.current = {
              x: offsetRef.current.x,
              y: offsetRef.current.y,
            };
          }
        },
        onPanResponderMove: (evt, gestureState) => {
          const touches = evt.nativeEvent.touches;
          if (touches && touches.length >= 2) {
            const dx = touches[0].pageX - touches[1].pageX;
            const dy = touches[0].pageY - touches[1].pageY;
            const dist = Math.max(1, Math.hypot(dx, dy));
            if (gestureModeRef.current !== "pinch") {
              gestureModeRef.current = "pinch";
              pinchStartDistRef.current = dist;
              pinchStartZoomRef.current = zoomRef.current;
              return;
            }
            const nextZoom =
              pinchStartZoomRef.current * (dist / Math.max(1, pinchStartDistRef.current));
            applyZoomAndOffset(nextZoom, offsetRef.current.x, offsetRef.current.y);
            return;
          }

          if (gestureModeRef.current === "pinch") {
            return;
          }

          applyZoomAndOffset(
            zoomRef.current,
            panStartRef.current.x + gestureState.dx,
            panStartRef.current.y + gestureState.dy
          );
        },
        onPanResponderRelease: () => {
          gestureModeRef.current = "none";
        },
        onPanResponderTerminate: () => {
          gestureModeRef.current = "none";
        },
      }),
    []
  );

  const sliderPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (evt) => {
          const widthPx = Math.max(1, sliderWidthRef.current);
          const ratio = clamp(evt.nativeEvent.locationX / widthPx, 0, 1);
          sliderStartRatioRef.current = ratio;
          const nextZoom = MIN_CROP_ZOOM + ratio * (MAX_CROP_ZOOM - MIN_CROP_ZOOM);
          applyZoomAndOffset(nextZoom, offsetRef.current.x, offsetRef.current.y);
        },
        onPanResponderMove: (_evt, gestureState) => {
          const widthPx = Math.max(1, sliderWidthRef.current);
          const ratio = clamp(sliderStartRatioRef.current + gestureState.dx / widthPx, 0, 1);
          const nextZoom = MIN_CROP_ZOOM + ratio * (MAX_CROP_ZOOM - MIN_CROP_ZOOM);
          applyZoomAndOffset(nextZoom, offsetRef.current.x, offsetRef.current.y);
        },
      }),
    []
  );

  const handleChooseSource = async (source: AvatarUploadSource) => {
    if (isPickingSource || isSavingCrop) return;
    HapticsService.selection();
    setIsPickingSource(true);
    try {
      const picked = await pickAvatarSourceAsset(source);
      if (picked.canceled) {
        return;
      }
      if (!picked.success || !picked.uri || !picked.width || !picked.height) {
        onError(picked.error || "Could not load selected image.");
        onClose();
        return;
      }

      const nextDraft: DraftImage = {
        uri: picked.uri,
        width: picked.width,
        height: picked.height,
      };
      draftRef.current = nextDraft;
      zoomRef.current = MIN_CROP_ZOOM;
      offsetRef.current = { x: 0, y: 0 };
      setZoom(MIN_CROP_ZOOM);
      setOffset({ x: 0, y: 0 });
      setDraftImage(nextDraft);
      onClose();
    } catch {
      onError("Could not load selected image.");
      onClose();
    } finally {
      setIsPickingSource(false);
    }
  };

  const handleStepZoom = (delta: number) => {
    HapticsService.tick();
    applyZoomAndOffset(zoomRef.current + delta, offsetRef.current.x, offsetRef.current.y);
  };

  const handleResetCrop = () => {
    HapticsService.tick();
    applyZoomAndOffset(MIN_CROP_ZOOM, 0, 0);
  };

  const handleSaveCrop = async () => {
    if (!draftImage || isSavingCrop) return;
    setIsSavingCrop(true);
    try {
      const result = await cropAndStoreCustomAvatar({
        uri: draftImage.uri,
        imageWidth: draftImage.width,
        imageHeight: draftImage.height,
        viewportSize: cropSize,
        zoom: zoomRef.current,
        offsetX: offsetRef.current.x,
        offsetY: offsetRef.current.y,
      });

      if (!result.success || !result.uri) {
        onError(result.error || "Could not crop selected image.");
        setDraftImage(null);
        return;
      }

      setDraftImage(null);
      onCropped(result.uri);
    } catch {
      onError("Could not crop selected image.");
      setDraftImage(null);
    } finally {
      setIsSavingCrop(false);
    }
  };

  const computedCrop = draftImage
    ? computeSquareCropRect({
        imageWidth: draftImage.width,
        imageHeight: draftImage.height,
        viewportSize: cropSize,
        zoom,
        offsetX: offset.x,
        offsetY: offset.y,
      })
    : null;

  const zoomRatio = clamp((zoom - MIN_CROP_ZOOM) / (MAX_CROP_ZOOM - MIN_CROP_ZOOM), 0, 1);
  const hasEdits =
    zoom > MIN_CROP_ZOOM + 0.02 || Math.abs(offset.x) > 2 || Math.abs(offset.y) > 2;

  const cx = cropSize / 2;
  const circleRadius = cropSize / 2 - 4;
  const maskPath = `M 0 0 H ${cropSize} V ${cropSize} H 0 Z M ${cx} ${cx - circleRadius} A ${circleRadius} ${circleRadius} 0 1 0 ${cx} ${cx + circleRadius} A ${circleRadius} ${circleRadius} 0 1 0 ${cx} ${cx - circleRadius} Z`;

  return (
    <>
      {/* 1. Source Picker Modal: Camera / Photo Gallery / Files */}
      <Modal
        visible={visible && draftImage === null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isPickingSource) onClose();
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.62)",
            justifyContent: "flex-end",
            paddingHorizontal: 16,
            paddingBottom: 24,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 440,
              alignSelf: "center",
              backgroundColor: sheetBg,
              borderRadius: 22,
              borderWidth: 1,
              borderColor,
              padding: 18,
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 4,
              }}
            >
              <Text
                style={{
                  fontFamily: "Inter-Bold",
                  fontSize: 16.5,
                  lineHeight: 22,
                  includeFontPadding: false,
                  color: titleColor,
                }}
              >
                Upload Profile Photo
              </Text>
              <SpringPressable
                haptic="none"
                scaleTo={0.92}
                disabled={isPickingSource}
                onPress={onClose}
                accessibilityRole="button"
                accessibilityLabel="Close photo source picker"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: cardBg,
                  borderWidth: 1,
                  borderColor,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={15} color={subtitleColor} strokeWidth={2.2} />
              </SpringPressable>
            </View>

            <Text
              style={{
                fontFamily: "Inter-Regular",
                fontSize: 12.5,
                lineHeight: 17,
                includeFontPadding: false,
                color: subtitleColor,
                marginBottom: 14,
              }}
            >
              Choose where to pick your 1:1 avatar photo from
            </Text>

            <View style={{ gap: 10 }}>
              <SpringPressable
                haptic="tick"
                scaleTo={0.98}
                disabled={isPickingSource}
                onPress={() => handleChooseSource("camera")}
                accessibilityRole="button"
                accessibilityLabel="Take photo with camera"
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor,
                  backgroundColor: cardBg,
                }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: tokens.accentContainer,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Camera size={18} color={tokens.accentInk} strokeWidth={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 14.5,
                      lineHeight: 19,
                      includeFontPadding: false,
                      color: titleColor,
                    }}
                  >
                    Camera
                  </Text>
                  <Text
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      includeFontPadding: false,
                      color: subtitleColor,
                      marginTop: 2,
                    }}
                  >
                    Take a new photo
                  </Text>
                </View>
              </SpringPressable>

              <SpringPressable
                haptic="tick"
                scaleTo={0.98}
                disabled={isPickingSource}
                onPress={() => handleChooseSource("gallery")}
                accessibilityRole="button"
                accessibilityLabel="Choose photo from gallery"
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor,
                  backgroundColor: cardBg,
                }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: tokens.accentContainer,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Images size={18} color={tokens.accentInk} strokeWidth={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 14.5,
                      lineHeight: 19,
                      includeFontPadding: false,
                      color: titleColor,
                    }}
                  >
                    Photo Gallery
                  </Text>
                  <Text
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      includeFontPadding: false,
                      color: subtitleColor,
                      marginTop: 2,
                    }}
                  >
                    Select an image from your photos
                  </Text>
                </View>
              </SpringPressable>

              <SpringPressable
                haptic="tick"
                scaleTo={0.98}
                disabled={isPickingSource}
                onPress={() => handleChooseSource("files")}
                accessibilityRole="button"
                accessibilityLabel="Browse image files"
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  paddingHorizontal: 14,
                  paddingVertical: 12,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor,
                  backgroundColor: cardBg,
                }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 19,
                    backgroundColor: tokens.accentContainer,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <FolderOpen size={18} color={tokens.accentInk} strokeWidth={2} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 14.5,
                      lineHeight: 19,
                      includeFontPadding: false,
                      color: titleColor,
                    }}
                  >
                    Files
                  </Text>
                  <Text
                    style={{
                      fontFamily: "Inter-Regular",
                      fontSize: 12,
                      lineHeight: 16,
                      includeFontPadding: false,
                      color: subtitleColor,
                      marginTop: 2,
                    }}
                  >
                    Browse device folders
                  </Text>
                </View>
              </SpringPressable>

              {hasCustomAvatar && onRemoveCustomAvatar ? (
                <SpringPressable
                  haptic="tick"
                  scaleTo={0.98}
                  disabled={isPickingSource}
                  onPress={() => {
                    onRemoveCustomAvatar();
                    onClose();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Remove current custom photo"
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    paddingVertical: 11,
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: `${tokens.danger}55`,
                    backgroundColor: tokens.dangerContainer,
                  }}
                >
                  <Trash2 size={15} color={tokens.danger} strokeWidth={2} />
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 13.5,
                      lineHeight: 18,
                      includeFontPadding: false,
                      color: tokens.danger,
                    }}
                  >
                    Remove Custom Photo
                  </Text>
                </SpringPressable>
              ) : null}
            </View>

            {isPickingSource ? (
              <View
                style={{
                  marginTop: 12,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 8,
                }}
              >
                <ActivityIndicator size="small" color={tokens.accent} />
                <Text
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 12.5,
                    color: subtitleColor,
                  }}
                >
                  Opening picker...
                </Text>
              </View>
            ) : null}
          </View>
        </View>
      </Modal>

      {/* 2. Locked 1:1 Crop & Zoom Modal */}
      <Modal
        visible={draftImage !== null}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!isSavingCrop) setDraftImage(null);
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.72)",
            justifyContent: "center",
            alignItems: "center",
            paddingHorizontal: 18,
          }}
        >
          <View
            style={{
              width: "100%",
              maxWidth: 380,
              backgroundColor: sheetBg,
              borderRadius: 22,
              borderWidth: 1,
              borderColor,
              padding: 18,
            }}
          >
            {/* Header with pre-selected 1:1 aspect badge */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Text
                  style={{
                    fontFamily: "Inter-Bold",
                    fontSize: 16.5,
                    lineHeight: 22,
                    includeFontPadding: false,
                    color: titleColor,
                  }}
                >
                  Adjust Photo
                </Text>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 8,
                    backgroundColor: tokens.accentContainer,
                    borderWidth: 1,
                    borderColor: tokens.accent,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 11.5,
                      lineHeight: 15,
                      includeFontPadding: false,
                      color: tokens.accentInk,
                    }}
                  >
                    1:1
                  </Text>
                </View>
              </View>

              <SpringPressable
                haptic="none"
                scaleTo={0.92}
                disabled={isSavingCrop}
                onPress={() => setDraftImage(null)}
                accessibilityRole="button"
                accessibilityLabel="Cancel crop"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{
                  width: 30,
                  height: 30,
                  borderRadius: 15,
                  backgroundColor: cardBg,
                  borderWidth: 1,
                  borderColor,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <X size={15} color={subtitleColor} strokeWidth={2.2} />
              </SpringPressable>
            </View>

            {/* 1:1 Interactive Pan & Pinch Canvas */}
            <View style={{ alignItems: "center" }}>
              <View
                {...cropPanResponder.panHandlers}
                style={{
                  width: cropSize,
                  height: cropSize,
                  borderRadius: 16,
                  overflow: "hidden",
                  backgroundColor: "#0E0D0C",
                  borderWidth: 1,
                  borderColor,
                  position: "relative",
                }}
              >
                {draftImage && computedCrop ? (
                  <Image
                    source={{ uri: draftImage.uri }}
                    resizeMode="stretch"
                    style={{
                      position: "absolute",
                      width: computedCrop.displayWidth,
                      height: computedCrop.displayHeight,
                      left: (cropSize - computedCrop.displayWidth) / 2 + computedCrop.offsetX,
                      top: (cropSize - computedCrop.displayHeight) / 2 + computedCrop.offsetY,
                    }}
                  />
                ) : null}

                {/* Locked 1:1 circular crop overlay */}
                <View
                  pointerEvents="none"
                  style={{
                    position: "absolute",
                    top: 0,
                    left: 0,
                    width: cropSize,
                    height: cropSize,
                  }}
                >
                  <Svg width={cropSize} height={cropSize}>
                    <Path d={maskPath} fill="rgba(0,0,0,0.52)" fillRule="evenodd" />
                    <Rect
                      x={4}
                      y={4}
                      width={cropSize - 8}
                      height={cropSize - 8}
                      stroke="rgba(245,243,240,0.35)"
                      strokeWidth={1}
                      fill="none"
                    />
                    <Circle
                      cx={cx}
                      cy={cx}
                      r={circleRadius}
                      stroke={isDark ? "#F5F3F0" : "#FAF1EC"}
                      strokeWidth={2}
                      fill="none"
                    />
                  </Svg>
                </View>
              </View>
            </View>

            {/* Zoom Slider & Step Controls */}
            <View style={{ marginTop: 14 }}>
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: 8,
                }}
              >
                <Text
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 12,
                    lineHeight: 16,
                    includeFontPadding: false,
                    color: subtitleColor,
                  }}
                >
                  Drag to move · Zoom {zoom.toFixed(1)}x
                </Text>

                {hasEdits ? (
                  <SpringPressable
                    haptic="none"
                    scaleTo={0.95}
                    onPress={handleResetCrop}
                    accessibilityRole="button"
                    accessibilityLabel="Reset zoom and position"
                  >
                    <Text
                      style={{
                        fontFamily: "Inter-SemiBold",
                        fontSize: 12,
                        lineHeight: 16,
                        includeFontPadding: false,
                        color: tokens.accentInk,
                      }}
                    >
                      Reset
                    </Text>
                  </SpringPressable>
                ) : null}
              </View>

              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <SpringPressable
                  haptic="none"
                  scaleTo={0.92}
                  disabled={isSavingCrop || zoom <= MIN_CROP_ZOOM}
                  onPress={() => handleStepZoom(-0.3)}
                  accessibilityRole="button"
                  accessibilityLabel="Zoom out"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: cardBg,
                    borderWidth: 1,
                    borderColor,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: zoom <= MIN_CROP_ZOOM ? 0.45 : 1,
                  }}
                >
                  <ZoomOut size={16} color={titleColor} strokeWidth={2} />
                </SpringPressable>

                <View
                  {...sliderPanResponder.panHandlers}
                  onLayout={(e) => setSliderWidth(Math.max(80, e.nativeEvent.layout.width))}
                  accessibilityRole="adjustable"
                  accessibilityLabel="Avatar zoom level"
                  style={{
                    flex: 1,
                    height: 34,
                    justifyContent: "center",
                  }}
                >
                  <View
                    style={{
                      height: 6,
                      borderRadius: 3,
                      backgroundColor: cardBg,
                      borderWidth: 1,
                      borderColor,
                      overflow: "hidden",
                    }}
                  >
                    <View
                      style={{
                        width: `${Math.round(zoomRatio * 100)}%`,
                        height: "100%",
                        backgroundColor: tokens.accent,
                      }}
                    />
                  </View>
                  <View
                    pointerEvents="none"
                    style={{
                      position: "absolute",
                      left: `${Math.round(zoomRatio * 100)}%`,
                      marginLeft: -9,
                      width: 18,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: isDark ? "#F5F3F0" : "#181715",
                      borderWidth: 2,
                      borderColor: tokens.accent,
                    }}
                  />
                </View>

                <SpringPressable
                  haptic="none"
                  scaleTo={0.92}
                  disabled={isSavingCrop || zoom >= MAX_CROP_ZOOM}
                  onPress={() => handleStepZoom(0.3)}
                  accessibilityRole="button"
                  accessibilityLabel="Zoom in"
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    backgroundColor: cardBg,
                    borderWidth: 1,
                    borderColor,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: zoom >= MAX_CROP_ZOOM ? 0.45 : 1,
                  }}
                >
                  <ZoomIn size={16} color={titleColor} strokeWidth={2} />
                </SpringPressable>
              </View>
            </View>

            {/* Footer: Change / Save */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                gap: 10,
                marginTop: 18,
              }}
            >
              <SpringPressable
                haptic="tick"
                scaleTo={0.97}
                disabled={isSavingCrop}
                onPress={() => {
                  setDraftImage(null);
                  onRequestReplace?.();
                }}
                accessibilityRole="button"
                accessibilityLabel={onRequestReplace ? "Replace photo source" : "Cancel photo edit"}
                style={{
                  flex: 1,
                  height: 44,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor,
                  backgroundColor: cardBg,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <RefreshCw size={14} color={subtitleColor} strokeWidth={2} />
                <Text
                  style={{
                    fontFamily: "Inter-SemiBold",
                    fontSize: 13.5,
                    lineHeight: 18,
                    includeFontPadding: false,
                    color: titleColor,
                  }}
                >
                  {onRequestReplace ? "Replace" : "Cancel"}
                </Text>
              </SpringPressable>

              <SpringPressable
                haptic="stamp"
                scaleTo={0.97}
                disabled={isSavingCrop}
                onPress={handleSaveCrop}
                accessibilityRole="button"
                accessibilityLabel="Save 1:1 cropped avatar"
                style={{
                  flex: 1.3,
                  height: 44,
                  borderRadius: 12,
                  backgroundColor: tokens.accent,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                {isSavingCrop ? (
                  <ActivityIndicator size="small" color={tokens.onAccent} />
                ) : (
                  <>
                    <Check size={16} color={tokens.onAccent} strokeWidth={2.5} />
                    <Text
                      style={{
                        fontFamily: "Inter-SemiBold",
                        fontSize: 14,
                        lineHeight: 18,
                        includeFontPadding: false,
                        color: tokens.onAccent,
                      }}
                    >
                      Save Photo
                    </Text>
                  </>
                )}
              </SpringPressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
};
