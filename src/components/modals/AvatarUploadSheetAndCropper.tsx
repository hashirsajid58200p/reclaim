import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  Modal,
  PanResponder,
  ScrollView,
  Text,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import {
  ArrowsClockwiseIcon,
  CameraIcon,
  CheckIcon,
  FolderOpenIcon,
  ImagesIcon,
  MagnifyingGlassMinusIcon,
  MagnifyingGlassPlusIcon,
  TrashIcon,
  XIcon,
} from "phosphor-react-native";
import { ColorTheme } from "../../types";
import { getThemeSurfaces, resolveColorTheme, ThemeColors } from "../../theme/tokens";
import { SpringPressable } from "../ui/AnimatedPrimitives";
import { HapticsService } from "../../services/haptics";
import {
  AvatarUploadSource,
  clamp,
  cleanupAvatarDraftFile,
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
  colorTheme?: ColorTheme;
  tokens: ThemeColors;
  onClose: () => void;
  onRequestReplace?: () => void;
  onCropped: (uri: string) => void;
  onError: (message: string) => void;
  onRemoveCustomAvatar?: () => void;
}

export const AvatarUploadSheetAndCropper: React.FC<AvatarUploadSheetAndCropperProps> = ({
  visible,
  hasCustomAvatar,
  isDark,
  colorTheme = "glacier",
  tokens,
  onClose,
  onRequestReplace,
  onCropped,
  onError,
  onRemoveCustomAvatar,
}) => {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [isPickingSource, setIsPickingSource] = useState(false);
  const [isSavingCrop, setIsSavingCrop] = useState(false);
  const [draftImage, setDraftImage] = useState<DraftImage | null>(null);

  const [zoom, setZoom] = useState(MIN_CROP_ZOOM);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [sliderWidth, setSliderWidth] = useState(200);

  const cropSize = Math.min(276, Math.max(180, Math.min(Math.round(windowWidth - 76), Math.round(windowHeight * 0.36))));
  const surfaces = getThemeSurfaces(resolveColorTheme(colorTheme), isDark);
  const accentInk = isDark ? tokens.accent : tokens.accentInk;
  const titleColor = surfaces.textPrimary;
  const subtitleColor = surfaces.textSecondary;
  const sheetBg = surfaces.surface;
  const cardBg = surfaces.canvas;
  const borderColor = surfaces.border;

  const zoomRef = useRef(zoom);
  const offsetRef = useRef(offset);
  const draftRef = useRef(draftImage);
  const cropSizeRef = useRef(cropSize);
  const sliderWidthRef = useRef(sliderWidth);
  const animX = useRef(new Animated.Value(0)).current;
  const animY = useRef(new Animated.Value(0)).current;
  const animScale = useRef(new Animated.Value(MIN_CROP_ZOOM)).current;

  zoomRef.current = zoom;
  offsetRef.current = offset;
  draftRef.current = draftImage;
  cropSizeRef.current = cropSize;
  sliderWidthRef.current = sliderWidth;

  const isMountedRef = useRef(true);
  const gestureModeRef = useRef<"none" | "pan" | "pinch">("none");
  const panStartRef = useRef({ x: 0, y: 0 });
  const pinchStartDistRef = useRef(0);
  const pinchStartZoomRef = useRef(1);
  const sliderStartRatioRef = useRef(0);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      cleanupAvatarDraftFile(draftRef.current?.uri).catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (!draftRef.current) return;
    applyZoomAndOffset(zoomRef.current, offsetRef.current.x, offsetRef.current.y, true);
    // Re-clamp existing offset cleanly whenever viewport cropSize changes
  }, [cropSize]);

  useEffect(() => {
    if (!visible && !draftImage) {
      setIsPickingSource(false);
      setIsSavingCrop(false);
    }
  }, [visible, draftImage]);

  const applyZoomAndOffset = (
    nextZoomRaw: number,
    nextXRaw: number,
    nextYRaw: number,
    commitState: boolean = true
  ) => {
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
    animScale.setValue(computed.zoom);
    animX.setValue(computed.offsetX);
    animY.setValue(computed.offsetY);
    if (commitState) {
      setZoom(computed.zoom);
      setOffset({ x: computed.offsetX, y: computed.offsetY });
    }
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
            applyZoomAndOffset(nextZoom, offsetRef.current.x, offsetRef.current.y, false);
            return;
          }

          if (gestureModeRef.current === "pinch") {
            gestureModeRef.current = "pan";
            panStartRef.current = {
              x: offsetRef.current.x - gestureState.dx,
              y: offsetRef.current.y - gestureState.dy,
            };
          }

          applyZoomAndOffset(
            zoomRef.current,
            panStartRef.current.x + gestureState.dx,
            panStartRef.current.y + gestureState.dy,
            false
          );
        },
        onPanResponderRelease: () => {
          gestureModeRef.current = "none";
          setZoom(zoomRef.current);
          setOffset({ x: offsetRef.current.x, y: offsetRef.current.y });
        },
        onPanResponderTerminate: () => {
          gestureModeRef.current = "none";
          setZoom(zoomRef.current);
          setOffset({ x: offsetRef.current.x, y: offsetRef.current.y });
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
          applyZoomAndOffset(nextZoom, offsetRef.current.x, offsetRef.current.y, true);
        },
        onPanResponderMove: (_evt, gestureState) => {
          const widthPx = Math.max(1, sliderWidthRef.current);
          const ratio = clamp(sliderStartRatioRef.current + gestureState.dx / widthPx, 0, 1);
          const nextZoom = MIN_CROP_ZOOM + ratio * (MAX_CROP_ZOOM - MIN_CROP_ZOOM);
          applyZoomAndOffset(nextZoom, offsetRef.current.x, offsetRef.current.y, false);
        },
        onPanResponderRelease: () => {
          setZoom(zoomRef.current);
          setOffset({ x: offsetRef.current.x, y: offsetRef.current.y });
        },
      }),
    []
  );

  const discardDraftImage = (reopenPicker = false) => {
    const uriToClean = draftRef.current?.uri;
    draftRef.current = null;
    setDraftImage(null);
    cleanupAvatarDraftFile(uriToClean).catch(() => {});
    if (reopenPicker) {
      onRequestReplace?.();
    }
  };

  const handleChooseSource = async (source: AvatarUploadSource) => {
    if (isPickingSource || isSavingCrop) return;
    HapticsService.selection();
    setIsPickingSource(true);
    try {
      const picked = await pickAvatarSourceAsset(source);
      if (!isMountedRef.current) {
        if (picked.uri) cleanupAvatarDraftFile(picked.uri).catch(() => {});
        return;
      }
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
      animScale.setValue(MIN_CROP_ZOOM);
      animX.setValue(0);
      animY.setValue(0);
      setZoom(MIN_CROP_ZOOM);
      setOffset({ x: 0, y: 0 });
      setDraftImage(nextDraft);
      onClose();
    } catch {
      if (!isMountedRef.current) return;
      onError("Could not load selected image.");
      onClose();
    } finally {
      if (isMountedRef.current) {
        setIsPickingSource(false);
      }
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
    const currentDraft = draftImage;
    if (!currentDraft || isSavingCrop) return;
    setIsSavingCrop(true);
    try {
      const result = await cropAndStoreCustomAvatar({
        uri: currentDraft.uri,
        imageWidth: currentDraft.width,
        imageHeight: currentDraft.height,
        viewportSize: cropSize,
        zoom: zoomRef.current,
        offsetX: offsetRef.current.x,
        offsetY: offsetRef.current.y,
      });

      cleanupAvatarDraftFile(currentDraft.uri).catch(() => {});
      if (!isMountedRef.current) return;

      draftRef.current = null;
      setDraftImage(null);

      if (!result.success || !result.uri) {
        onError(result.error || "Could not crop selected image.");
        return;
      }

      onCropped(result.uri);
    } catch {
      cleanupAvatarDraftFile(currentDraft.uri).catch(() => {});
      if (!isMountedRef.current) return;
      draftRef.current = null;
      setDraftImage(null);
      onError("Could not crop selected image.");
    } finally {
      if (isMountedRef.current) {
        setIsSavingCrop(false);
      }
    }
  };

  const baseCrop = draftImage
    ? computeSquareCropRect({
        imageWidth: draftImage.width,
        imageHeight: draftImage.height,
        viewportSize: cropSize,
        zoom: MIN_CROP_ZOOM,
        offsetX: 0,
        offsetY: 0,
      })
    : null;

  if (!visible && draftImage === null) {
    return null;
  }

  const zoomRatio = clamp((zoom - MIN_CROP_ZOOM) / (MAX_CROP_ZOOM - MIN_CROP_ZOOM), 0, 1);
  const hasEdits =
    zoom > MIN_CROP_ZOOM + 0.02 || Math.abs(offset.x) > 2 || Math.abs(offset.y) > 2;

  const cx = cropSize / 2;
  const circleRadius = cropSize / 2 - 4;
  const maskPath = `M 0 0 H ${cropSize} V ${cropSize} H 0 Z M ${cx} ${cx - circleRadius} A ${circleRadius} ${circleRadius} 0 1 0 ${cx} ${cx + circleRadius} A ${circleRadius} ${circleRadius} 0 1 0 ${cx} ${cx - circleRadius} Z`;

  return (
    <Modal
      visible={visible || draftImage !== null}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={() => {
        if (draftImage !== null) {
          if (!isSavingCrop) discardDraftImage(false);
        } else if (!isPickingSource) {
          onClose();
        }
      }}
    >
      {draftImage === null ? (
        /* 1. Anchored Bottom Sheet: Camera / Photo Gallery / Files */
        <View
          style={{
            flex: 1,
            backgroundColor: "rgba(0,0,0,0.55)",
            justifyContent: "flex-end",
          }}
        >
          <TouchableWithoutFeedback
            onPress={() => {
              if (!isPickingSource) onClose();
            }}
            accessible={false}
          >
            <View style={{ flex: 1 }} />
          </TouchableWithoutFeedback>

          <View
            style={{
              width: "100%",
              maxWidth: 520,
              maxHeight: "88%",
              alignSelf: "center",
              backgroundColor: sheetBg,
              borderTopLeftRadius: 22,
              borderTopRightRadius: 22,
              borderTopWidth: 1,
              borderLeftWidth: 1,
              borderRightWidth: 1,
              borderColor,
              paddingTop: 10,
              paddingHorizontal: 20,
              paddingBottom: Math.max(insets.bottom, 20),
            }}
          >
            {/* Drag handle */}
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                backgroundColor: borderColor,
                alignSelf: "center",
                marginBottom: 14,
              }}
            />
            <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} bounces={false}>

            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 20,
              }}
            >
              <Text
                style={{
                  fontFamily: "Inter-Bold",
                  fontSize: 17,
                  lineHeight: 22,
                  includeFontPadding: false,
                  color: titleColor,
                }}
              >
                Upload profile photo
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
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: cardBg,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <XIcon size={16} color={subtitleColor} weight="bold" />
              </SpringPressable>
            </View>

            {/* 3-Column Rounded-Square Source Options */}
            <View
              style={{
                flexDirection: "row",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: 12,
                paddingVertical: 4,
              }}
            >
              <SpringPressable
                haptic="tick"
                scaleTo={0.95}
                disabled={isPickingSource}
                onPress={() => handleChooseSource("camera")}
                accessibilityRole="button"
                accessibilityLabel="Take photo with camera"
                style={{
                  flex: 1,
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 14,
                    backgroundColor: tokens.accent,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <CameraIcon size={22} color={tokens.onAccent} weight="fill" />
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 13,
                    lineHeight: 17,
                    textAlign: "center",
                    includeFontPadding: false,
                    color: titleColor,
                  }}
                >
                  Camera
                </Text>
              </SpringPressable>

              <SpringPressable
                haptic="tick"
                scaleTo={0.95}
                disabled={isPickingSource}
                onPress={() => handleChooseSource("gallery")}
                accessibilityRole="button"
                accessibilityLabel="Choose photo from gallery"
                style={{
                  flex: 1,
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 14,
                    backgroundColor: tokens.accent,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <ImagesIcon size={22} color={tokens.onAccent} weight="fill" />
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 13,
                    lineHeight: 17,
                    textAlign: "center",
                    includeFontPadding: false,
                    color: titleColor,
                  }}
                >
                  Photo Gallery
                </Text>
              </SpringPressable>

              <SpringPressable
                haptic="tick"
                scaleTo={0.95}
                disabled={isPickingSource}
                onPress={() => handleChooseSource("files")}
                accessibilityRole="button"
                accessibilityLabel="Browse image files"
                style={{
                  flex: 1,
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <View
                  style={{
                    width: 56,
                    height: 56,
                    borderRadius: 14,
                    backgroundColor: tokens.accent,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <FolderOpenIcon size={22} color={tokens.onAccent} weight="fill" />
                </View>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.78}
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 13,
                    lineHeight: 17,
                    textAlign: "center",
                    includeFontPadding: false,
                    color: titleColor,
                  }}
                >
                  Files
                </Text>
              </SpringPressable>
            </View>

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
                  marginTop: 18,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  minHeight: 44,
                  paddingVertical: 10,
                  paddingHorizontal: 14,
                  borderRadius: 12,
                  borderWidth: 1,
                  borderColor: `${tokens.danger}55`,
                  backgroundColor: tokens.dangerContainer,
                  gap: 8,
                }}
              >
                <TrashIcon size={16} color={tokens.danger} weight="fill" />
                <Text
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 13.5,
                    lineHeight: 18,
                    includeFontPadding: false,
                    color: tokens.danger,
                  }}
                >
                  Remove photo
                </Text>
              </SpringPressable>
            ) : null}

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
                <ActivityIndicator size="small" color={accentInk} />
                <Text
                  style={{
                    fontFamily: "Inter-Medium",
                    fontSize: 12.5,
                    color: subtitleColor,
                  }}
                >
                  Opening...
                </Text>
              </View>
            ) : null}
            </ScrollView>
          </View>
        </View>
      ) : (
        /* 2. Locked 1:1 Crop & Zoom View */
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
              maxWidth: 440,
              maxHeight: "90%",
              backgroundColor: sheetBg,
              borderRadius: 22,
              borderWidth: 1,
              borderColor,
              padding: 18,
            }}
          >
            <ScrollView style={{ flexShrink: 1 }} showsVerticalScrollIndicator={false} bounces={false}>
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
                    fontSize: 17,
                    lineHeight: 22,
                    includeFontPadding: false,
                    color: titleColor,
                  }}
                >
                  Adjust photo
                </Text>
                <View
                  style={{
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 8,
                    backgroundColor: tokens.accentContainer,
                    borderWidth: 1,
                    borderColor: accentInk,
                  }}
                >
                  <Text
                    style={{
                      fontFamily: "Inter-SemiBold",
                      fontSize: 11.5,
                      lineHeight: 15,
                      fontVariant: ["tabular-nums"],
                      includeFontPadding: false,
                      color: accentInk,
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
                onPress={() => discardDraftImage(false)}
                accessibilityRole="button"
                accessibilityLabel="Cancel crop"
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  backgroundColor: cardBg,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <XIcon size={16} color={subtitleColor} weight="bold" />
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
                  backgroundColor: isDark ? surfaces.canvas : "#141414",
                  borderWidth: 1,
                  borderColor,
                  position: "relative",
                }}
              >
                {draftImage && baseCrop ? (
                  <Animated.Image
                    source={{ uri: draftImage.uri }}
                    resizeMode="stretch"
                    style={{
                      position: "absolute",
                      width: baseCrop.displayWidth,
                      height: baseCrop.displayHeight,
                      left: (cropSize - baseCrop.displayWidth) / 2,
                      top: (cropSize - baseCrop.displayHeight) / 2,
                      transform: [
                        { translateX: animX },
                        { translateY: animY },
                        { scale: animScale },
                      ],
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
                      stroke="rgba(255,255,255,0.35)"
                      strokeWidth={1}
                      fill="none"
                    />
                    <Circle
                      cx={cx}
                      cy={cx}
                      r={circleRadius}
                      stroke={isDark ? surfaces.outline : surfaces.canvas}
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
                    fontVariant: ["tabular-nums"],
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
                  hitSlop={6}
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
                  <MagnifyingGlassMinusIcon size={16} color={titleColor} weight="fill" />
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
                    pointerEvents="none"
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
                      backgroundColor: surfaces.outline,
                      borderWidth: 2,
                      borderColor: accentInk,
                    }}
                  />
                </View>

                <SpringPressable
                  haptic="none"
                  scaleTo={0.92}
                  hitSlop={6}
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
                  <MagnifyingGlassPlusIcon size={16} color={titleColor} weight="fill" />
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
                onPress={() => discardDraftImage(true)}
                accessibilityRole="button"
                accessibilityLabel={onRequestReplace ? "Replace photo source" : "Cancel photo edit"}
                style={{
                  flex: 1,
                  minHeight: 48,
                  paddingVertical: 10,
                  paddingHorizontal: 10,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor,
                  backgroundColor: cardBg,
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 6,
                }}
              >
                <ArrowsClockwiseIcon size={14} color={subtitleColor} weight="bold" />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                  style={{
                    flexShrink: 1,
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
                  minHeight: 48,
                  paddingVertical: 10,
                  paddingHorizontal: 10,
                  borderRadius: 14,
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
                    <CheckIcon size={16} color={tokens.onAccent} weight="bold" />
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.8}
                      style={{
                        flexShrink: 1,
                        fontFamily: "Inter-SemiBold",
                        fontSize: 14,
                        lineHeight: 18,
                        includeFontPadding: false,
                        color: tokens.onAccent,
                      }}
                    >
                      Save photo
                    </Text>
                  </>
                )}
              </SpringPressable>
            </View>
            </ScrollView>
          </View>
        </View>
      )}
    </Modal>
  );
};
