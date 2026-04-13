/**
 * app/(drawer)/_layout.tsx — Custom Drawer Layout
 *
 * Renders a slide-out sidebar (DrawerSidebar) alongside the chat screen.
 * Uses react-native-reanimated for smooth 60fps slide animation.
 * Provides DrawerContext so child screens can open/close the drawer
 * and read/write the active conversation id.
 */

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Animated as RNAnimated,
  Dimensions,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  Easing,
  interpolate,
  runOnJS,
} from "react-native-reanimated";
import { Slot } from "expo-router";

import DrawerSidebar, { SIDEBAR_W } from "@/components/DrawerSidebar";

// ─── Context ────────────────────────────────────────────────────────────────────

interface DrawerContextValue {
  /** The currently loaded conversation. null = fresh chat. */
  activeConversationId: string | null;
  /** Switch to a specific conversation. */
  setActiveConversationId: (id: string | null) => void;
  /** Open the sidebar drawer. */
  openDrawer: () => void;
  /** Close the sidebar drawer. */
  closeDrawer: () => void;
  /** Whether the drawer is open. */
  drawerOpen: boolean;
  /** Reset to a fresh "New Chat" state. */
  onNewChat: () => void;
  /** Counter that bumps every time onNewChat is called. */
  newChatSignal: number;
  /** Counter that bumps when a conversation is selected (forces re-fetch). */
  loadSignal: number;
}

const DrawerCtx = createContext<DrawerContextValue>({
  activeConversationId: null,
  setActiveConversationId: () => {},
  openDrawer: () => {},
  closeDrawer: () => {},
  drawerOpen: false,
  onNewChat: () => {},
  newChatSignal: 0,
  loadSignal: 0,
});

export function useDrawer() {
  return useContext(DrawerCtx);
}

// ─── Animation config ───────────────────────────────────────────────────────────

const TIMING_CONFIG = {
  duration: 280,
  easing: Easing.bezier(0.25, 0.1, 0.25, 1),
};

// ─── Layout ─────────────────────────────────────────────────────────────────────

export default function DrawerLayout() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<
    string | null
  >(null);
  const [newChatSignal, setNewChatSignal] = useState(0);
  const [loadSignal, setLoadSignal] = useState(0);

  // ── Toast state ─────────────────────────────────────────────────────────────
  const [toastVisible, setToastVisible] = useState(false);
  const toastOpacity = useRef(new RNAnimated.Value(0)).current;

  function showToast() {
    setToastVisible(true);
    toastOpacity.setValue(0);
    RNAnimated.sequence([
      RNAnimated.timing(toastOpacity, { toValue: 1, duration: 200, useNativeDriver: true }),
      RNAnimated.delay(800),
      RNAnimated.timing(toastOpacity, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start(() => setToastVisible(false));
  }

  const progress = useSharedValue(0); // 0 = closed, 1 = open

  // ── Open / close ────────────────────────────────────────────────────────────

  const openDrawer = useCallback(() => {
    setDrawerOpen(true);
    progress.value = withTiming(1, TIMING_CONFIG);
  }, [progress]);

  const closeDrawer = useCallback(() => {
    progress.value = withTiming(0, TIMING_CONFIG, (finished) => {
      if (finished) runOnJS(setDrawerOpen)(false);
    });
  }, [progress]);

  const onNewChat = useCallback(() => {
    setActiveConversationId(null);
    setNewChatSignal((n) => n + 1);
    closeDrawer();
    showToast();
  }, [closeDrawer]);

  const onSelectConversation = useCallback(
    (id: string) => {
      setActiveConversationId(id);
      setLoadSignal((n) => n + 1);
      closeDrawer();
    },
    [closeDrawer]
  );

  // ── Animated styles ─────────────────────────────────────────────────────────

  const sidebarAnimStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(progress.value, [0, 1], [-SIDEBAR_W, 0]),
      },
    ],
  }));

  const overlayAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(progress.value, [0, 1], [0, 0.55]),
    pointerEvents: progress.value > 0.01 ? "auto" : "none",
  }));

  const contentAnimStyle = useAnimatedStyle(() => ({
    transform: [
      {
        translateX: interpolate(progress.value, [0, 1], [0, SIDEBAR_W * 0.3]),
      },
      {
        scale: interpolate(progress.value, [0, 1], [1, 0.94]),
      },
    ],
    borderRadius: interpolate(progress.value, [0, 1], [0, 20]),
    overflow: "hidden" as const,
  }));

  // ── Context value ───────────────────────────────────────────────────────────

  const ctx = useMemo<DrawerContextValue>(
    () => ({
      activeConversationId,
      setActiveConversationId,
      openDrawer,
      closeDrawer,
      drawerOpen,
      onNewChat,
      newChatSignal,
      loadSignal,
    }),
    [
      activeConversationId,
      openDrawer,
      closeDrawer,
      drawerOpen,
      onNewChat,
      newChatSignal,
      loadSignal,
    ]
  );

  return (
    <DrawerCtx.Provider value={ctx}>
      <View style={s.root}>
        {/* ── Content (chat screen) ────────────────────────────────────── */}
        <Animated.View style={[s.contentWrap, contentAnimStyle]}>
          <Slot />
        </Animated.View>

        {/* ── Dark overlay ─────────────────────────────────────────────── */}
        <Animated.View style={[s.overlay, overlayAnimStyle]}>
          <Pressable style={StyleSheet.absoluteFill} onPress={closeDrawer} />
        </Animated.View>

        {/* ── Sidebar ──────────────────────────────────────────────────── */}
        <Animated.View style={[s.sidebarWrap, sidebarAnimStyle]}>
          <DrawerSidebar
            activeConversationId={activeConversationId}
            onSelectConversation={onSelectConversation}
            onNewChat={onNewChat}
            onClose={closeDrawer}
            visible={drawerOpen}
          />
        </Animated.View>

        {/* ── Toast "New Chat Started" ─────────────────────────────────── */}
        {toastVisible && (
          <RNAnimated.View
            style={[s.toast, { opacity: toastOpacity }]}
            pointerEvents="none"
          >
            <Text style={s.toastText}>✨ New Chat Started</Text>
          </RNAnimated.View>
        )}
      </View>
    </DrawerCtx.Provider>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────────

const { height: SCREEN_H } = Dimensions.get("window");

const s = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: "#070910",
  },
  contentWrap: {
    flex: 1,
    backgroundColor: "#0D0F14",
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000",
    zIndex: 10,
  },
  sidebarWrap: {
    position: "absolute",
    top: 0,
    left: 0,
    bottom: 0,
    width: SIDEBAR_W,
    zIndex: 20,
    ...Platform.select({
      ios: {
        shadowColor: "#000",
        shadowOffset: { width: 6, height: 0 },
        shadowOpacity: 0.5,
        shadowRadius: 20,
      },
      android: { elevation: 24 },
    }),
  },
  toast: {
    position: "absolute",
    bottom: 80,
    alignSelf: "center",
    backgroundColor: "rgba(37,99,235,0.9)",
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 24,
    zIndex: 50,
    ...Platform.select({
      ios: {
        shadowColor: "#2563EB",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.4,
        shadowRadius: 12,
      },
      android: { elevation: 8 },
    }),
  },
  toastText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
});
