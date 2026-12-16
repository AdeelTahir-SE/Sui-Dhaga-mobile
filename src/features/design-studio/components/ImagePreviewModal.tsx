import React, { useEffect } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.5;

interface ImagePreviewModalProps {
  /** Image to show full screen; null hides the viewer. */
  uri: string | null;
  title?: string;
  onClose: () => void;
}

/** Full-screen image viewer: pinch or double-tap to zoom, drag to pan while zoomed. */
export function ImagePreviewModal({ uri, title, onClose }: ImagePreviewModalProps) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedX = useSharedValue(0);
  const savedY = useSharedValue(0);

  // Start each image un-zoomed
  useEffect(() => {
    scale.value = 1;
    savedScale.value = 1;
    translateX.value = 0;
    translateY.value = 0;
    savedX.value = 0;
    savedY.value = 0;
  }, [uri]);

  // Keep the zoomed image from being dragged off screen
  const clamp = (value: number, s: number, size: number) => {
    "worklet";
    const max = ((s - 1) * size) / 2;
    return Math.min(max, Math.max(-max, value));
  };

  const resetZoom = () => {
    "worklet";
    scale.value = withTiming(1);
    savedScale.value = 1;
    translateX.value = withTiming(0);
    translateY.value = withTiming(0);
    savedX.value = 0;
    savedY.value = 0;
  };

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      scale.value = Math.min(MAX_SCALE * 1.2, Math.max(MIN_SCALE * 0.8, savedScale.value * e.scale));
    })
    .onEnd(() => {
      if (scale.value <= MIN_SCALE) {
        resetZoom();
        return;
      }
      const next = Math.min(MAX_SCALE, scale.value);
      scale.value = withTiming(next);
      savedScale.value = next;
      translateX.value = withTiming(clamp(translateX.value, next, width));
      translateY.value = withTiming(clamp(translateY.value, next, height));
      savedX.value = clamp(translateX.value, next, width);
      savedY.value = clamp(translateY.value, next, height);
    });

  const pan = Gesture.Pan()
    .minPointers(1)
    .averageTouches(true)
    .onUpdate((e) => {
      if (savedScale.value <= 1) return;
      translateX.value = clamp(savedX.value + e.translationX, scale.value, width);
      translateY.value = clamp(savedY.value + e.translationY, scale.value, height);
    })
    .onEnd(() => {
      savedX.value = translateX.value;
      savedY.value = translateY.value;
    });

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      if (savedScale.value > 1) {
        resetZoom();
      } else {
        scale.value = withTiming(DOUBLE_TAP_SCALE);
        savedScale.value = DOUBLE_TAP_SCALE;
      }
    });

  const gestures = Gesture.Simultaneous(pinch, pan, doubleTap);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  return (
    <Modal
      visible={!!uri}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      {/* Modals render outside the app's root view, so gestures need their own root here */}
      <GestureHandlerRootView style={styles.root}>
        <GestureDetector gesture={gestures}>
          <Animated.View style={[styles.imageWrap, imageStyle]}>
            {!!uri && (
              <Image
                source={{ uri }}
                contentFit="contain"
                style={{ width, height }}
                accessibilityLabel={title ? `${title}, full screen` : "Design image, full screen"}
              />
            )}
          </Animated.View>
        </GestureDetector>

        <View style={[styles.topBar, { paddingTop: Math.max(insets.top, 12) + 4 }]} pointerEvents="box-none">
          <Text numberOfLines={1} style={styles.title}>
            {title ?? ""}
          </Text>
          <TouchableOpacity
            onPress={onClose}
            activeOpacity={0.8}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.closeBtn}
            accessibilityRole="button"
            accessibilityLabel="Close image"
          >
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <View style={[styles.hint, { bottom: Math.max(insets.bottom, 16) + 8 }]} pointerEvents="none">
          <Text style={styles.hintText}>Pinch or double-tap to zoom</Text>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#0B0F14",
  },
  imageWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  topBar: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "rgba(11, 15, 20, 0.55)",
  },
  title: {
    flex: 1,
    marginRight: 12,
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255, 255, 255, 0.16)",
    alignItems: "center",
    justifyContent: "center",
  },
  hint: {
    position: "absolute",
    alignSelf: "center",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
  },
  hintText: {
    fontSize: 12,
    fontWeight: "500",
    color: "rgba(255, 255, 255, 0.85)",
  },
});
