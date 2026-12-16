import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const aiAssistantIcon = require("@/assets/illustrations/customer-tabs/home/ai-assistant-icon.png");

export interface ChatSession {
  id: string;
  title: string;
  mode: "assistant" | "designer";
  /** Display string of the last activity */
  createdAt: string;
  /** ISO time of the last activity, used for grouping */
  updatedAt?: string;
  lastMessageSnippet: string;
}

interface AiChatDrawerProps {
  visible: boolean;
  onClose: () => void;
  onBack?: () => void;
  onNewChat: () => void;
  sessions: ChatSession[];
  currentSessionId: string;
  onSelectSession: (session: ChatSession) => void;
  onDeleteSession: (sessionId: string) => void;
  onClearAll: () => void;
}

type Filter = "all" | "designer" | "assistant";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "designer", label: "Designer" },
  { key: "assistant", label: "Assistant" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(date: Date) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
  ).getTime();
}

function groupLabel(iso?: string): string {
  const time = iso ? new Date(iso).getTime() : NaN;
  if (Number.isNaN(time)) return "Earlier";
  const today = startOfDay(new Date());
  if (time >= today) return "Today";
  if (time >= today - DAY_MS) return "Yesterday";
  if (time >= today - 7 * DAY_MS) return "Previous 7 days";
  return "Earlier";
}

/** "4:15 PM" today, "Mon" this week, "3 Dec" before that. */
function shortTime(session: ChatSession): string {
  const date = session.updatedAt ? new Date(session.updatedAt) : null;
  if (!date || Number.isNaN(date.getTime())) return session.createdAt;
  const label = groupLabel(session.updatedAt);
  if (label === "Today") {
    return date.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit",
    });
  }
  if (label === "Yesterday") return "Yesterday";
  if (label === "Previous 7 days")
    return date.toLocaleDateString(undefined, { weekday: "short" });
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}

export function AiChatDrawer({
  visible,
  onClose,
  onNewChat,
  sessions,
  currentSessionId,
  onSelectSession,
  onDeleteSession,
  onClearAll,
}: AiChatDrawerProps) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const drawerWidth = Math.min(width * 0.88, 360);

  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const slideAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(slideAnim, {
      toValue: visible ? 1 : 0,
      duration: visible ? 250 : 200,
      useNativeDriver: true,
    }).start();
  }, [visible]);

  const handleClose = () => {
    Animated.timing(slideAnim, {
      toValue: 0,
      duration: 200,
      useNativeDriver: true,
    }).start(() => onClose());
  };

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const matching = sessions.filter(
      (s) =>
        (filter === "all" || s.mode === filter) &&
        (!q ||
          s.title.toLowerCase().includes(q) ||
          s.lastMessageSnippet.toLowerCase().includes(q)),
    );
    const order = ["Today", "Yesterday", "Previous 7 days", "Earlier"];
    const byLabel = new Map<string, ChatSession[]>();
    for (const s of matching) {
      const label = groupLabel(s.updatedAt);
      byLabel.set(label, [...(byLabel.get(label) ?? []), s]);
    }
    return order
      .filter((l) => byLabel.has(l))
      .map((label) => ({ label, items: byLabel.get(label)! }));
  }, [sessions, filter, query]);

  const startNewChat = () => {
    handleClose();
    onNewChat();
  };

  const isFiltering = filter !== "all" || query.trim().length > 0;

  return (
    <Modal
      transparent
      visible={visible}
      onRequestClose={handleClose}
      animationType="none"
      statusBarTranslucent
    >
      <View style={styles.modalRoot}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            styles.backdrop,
            {
              opacity: slideAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, 0.45],
              }),
            },
          ]}
        >
          <TouchableOpacity
            style={StyleSheet.absoluteFill}
            activeOpacity={1}
            onPress={handleClose}
            accessibilityLabel="Close chat history"
          />
        </Animated.View>

        <Animated.View
          style={[
            styles.drawer,
            {
              width: drawerWidth,
              paddingTop: Math.max(insets.top, 14),
              paddingBottom: Math.max(insets.bottom, 12),
              transform: [
                {
                  translateX: slideAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: [drawerWidth, 0],
                  }),
                },
              ],
            },
          ]}
        >
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.brandIcon}>
              <Image
                source={aiAssistantIcon}
                style={{ width: 20, height: 20 }}
                contentFit="contain"
              />
            </View>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.headerTitle}>Chats</Text>
              <Text style={styles.headerSubtitle}>
                {sessions.length === 1
                  ? "1 conversation"
                  : `${sessions.length} conversations`}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              activeOpacity={0.7}
              style={styles.iconBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Close chat history"
            >
              <Ionicons name="close" size={20} color="#475569" />
            </TouchableOpacity>
          </View>

          {/* New chat */}
          <TouchableOpacity
            onPress={startNewChat}
            activeOpacity={0.85}
            style={styles.newChatBtn}
          >
            <Ionicons name="create-outline" size={18} color="#FFFFFF" />
            <Text style={styles.newChatText}>New chat</Text>
          </TouchableOpacity>

          {/* Search */}
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color="#94A3B8" />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search chats"
              placeholderTextColor="#94A3B8"
              style={styles.searchInput}
              returnKeyType="search"
              accessibilityLabel="Search chats"
            />
            {query.length > 0 && (
              <TouchableOpacity
                onPress={() => setQuery("")}
                hitSlop={8}
                accessibilityLabel="Clear search"
              >
                <Ionicons name="close-circle" size={16} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>

          {/* Mode filter */}
          <View style={styles.segment}>
            {FILTERS.map(({ key, label }) => {
              const active = filter === key;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => setFilter(key)}
                  activeOpacity={0.8}
                  style={[
                    styles.segmentItem,
                    active && styles.segmentItemActive,
                  ]}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      active && styles.segmentTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Chat list */}
          <ScrollView
            style={{ flex: 1 }}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {groups.length === 0 ? (
              <View style={styles.empty}>
                <View style={styles.emptyIcon}>
                  <Ionicons
                    name={
                      isFiltering ? "search-outline" : "chatbubbles-outline"
                    }
                    size={26}
                    color="#94A3B8"
                  />
                </View>
                <Text style={styles.emptyTitle}>
                  {isFiltering ? "No matching chats" : "No chats yet"}
                </Text>
                <Text style={styles.emptySubtitle}>
                  {isFiltering
                    ? "Try a different search or filter."
                    : "Your conversations with Sui Dhaga AI will appear here."}
                </Text>
              </View>
            ) : (
              groups.map((group) => (
                <View key={group.label} style={{ marginBottom: 6 }}>
                  <Text style={styles.groupLabel}>{group.label}</Text>
                  {group.items.map((session) => {
                    const selected = session.id === currentSessionId;
                    const designer = session.mode === "designer";
                    return (
                      <View
                        key={session.id}
                        style={[styles.row, selected && styles.rowSelected]}
                      >
                        {selected && <View style={styles.selectedBar} />}
                        <TouchableOpacity
                          onPress={() => {
                            handleClose();
                            onSelectSession(session);
                          }}
                          activeOpacity={0.7}
                          style={styles.rowMain}
                          accessibilityRole="button"
                          accessibilityState={{ selected }}
                          accessibilityLabel={`${session.title}, ${designer ? "Designer" : "Assistant"} chat`}
                        >
                          <View
                            style={[
                              styles.modeIcon,
                              designer
                                ? styles.modeIconDesigner
                                : styles.modeIconAssistant,
                            ]}
                          >
                            <Ionicons
                              name={
                                designer ? "color-wand" : "chatbubble-ellipses"
                              }
                              size={15}
                              color={designer ? "#B45309" : "#0E7490"}
                            />
                          </View>
                          <View style={styles.rowBody}>
                            <View style={styles.rowTop}>
                              <Text
                                numberOfLines={1}
                                style={[
                                  styles.rowTitle,
                                  selected && styles.rowTitleSelected,
                                ]}
                              >
                                {session.title}
                              </Text>
                              <Text style={styles.rowTime}>
                                {shortTime(session)}
                              </Text>
                            </View>
                            {!!session.lastMessageSnippet && (
                              <Text numberOfLines={1} style={styles.rowSnippet}>
                                {session.lastMessageSnippet}
                              </Text>
                            )}
                          </View>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => onDeleteSession(session.id)}
                          hitSlop={{ top: 10, bottom: 10, left: 8, right: 8 }}
                          activeOpacity={0.6}
                          style={styles.deleteBtn}
                          accessibilityRole="button"
                          accessibilityLabel={`Delete ${session.title}`}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={15}
                            color="#94A3B8"
                          />
                        </TouchableOpacity>
                      </View>
                    );
                  })}
                </View>
              ))
            )}
          </ScrollView>

          {sessions.length > 0 && (
            <View style={styles.footer}>
              <TouchableOpacity
                onPress={onClearAll}
                activeOpacity={0.7}
                style={styles.clearBtn}
              >
                <Ionicons name="trash-outline" size={15} color="#DC2626" />
                <Text style={styles.clearText}>Clear all chats</Text>
              </TouchableOpacity>
            </View>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}

const TEAL = "#14919B";

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  backdrop: {
    backgroundColor: "#0F172A",
  },
  drawer: {
    height: "100%",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 22,
    borderBottomLeftRadius: 22,
    shadowColor: "#000000",
    shadowOffset: { width: -4, height: 0 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 20,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingBottom: 14,
  },
  brandIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#E6F7F7",
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#0F172A",
    letterSpacing: -0.3,
  },
  headerSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 1,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
  },
  newChatBtn: {
    marginHorizontal: 18,
    height: 46,
    borderRadius: 14,
    backgroundColor: TEAL,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: TEAL,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 3,
  },
  newChatText: {
    fontSize: 15,
    fontWeight: "700",
    color: "#FFFFFF",
  },
  searchBox: {
    marginHorizontal: 18,
    marginTop: 14,
    height: 42,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: "#0F172A",
    paddingVertical: 0,
  },
  segment: {
    flexDirection: "row",
    marginHorizontal: 18,
    marginTop: 10,
    marginBottom: 6,
    padding: 3,
    borderRadius: 12,
    backgroundColor: "#F1F5F9",
  },
  segmentItem: {
    flex: 1,
    height: 32,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentItemActive: {
    backgroundColor: "#FFFFFF",
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  segmentText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#64748B",
  },
  segmentTextActive: {
    color: "#0F766E",
    fontWeight: "700",
  },
  listContent: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 16,
  },
  groupLabel: {
    fontSize: 12,
    fontWeight: "700",
    color: "#94A3B8",
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 6,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 60,
    paddingVertical: 9,
    paddingLeft: 10,
    paddingRight: 4,
    borderRadius: 12,
    overflow: "hidden",
  },
  rowMain: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  rowSelected: {
    backgroundColor: "#F0FDFA",
  },
  selectedBar: {
    position: "absolute",
    left: 0,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
    backgroundColor: TEAL,
  },
  modeIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 11,
  },
  modeIconDesigner: {
    backgroundColor: "#FEF3C7",
  },
  modeIconAssistant: {
    backgroundColor: "#E0F2FE",
  },
  rowBody: {
    flex: 1,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
  },
  rowTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: "600",
    color: "#0F172A",
    marginRight: 8,
  },
  rowTitleSelected: {
    color: "#0F766E",
    fontWeight: "700",
  },
  rowTime: {
    fontSize: 11,
    color: "#94A3B8",
  },
  rowSnippet: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2,
  },
  deleteBtn: {
    marginLeft: 4,
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: {
    alignItems: "center",
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: "#F1F5F9",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A",
    marginBottom: 4,
  },
  emptySubtitle: {
    fontSize: 13,
    color: "#64748B",
    textAlign: "center",
    lineHeight: 18,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    paddingTop: 8,
    paddingHorizontal: 18,
  },
  clearBtn: {
    height: 40,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  clearText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#DC2626",
  },
});
