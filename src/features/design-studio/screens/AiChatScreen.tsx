import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Image as RNImage,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { router, useLocalSearchParams } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AiMessage, AiSession, aiAssistantApi } from "@/api/ai-assistant.api";
import { AiChatDrawer, ChatSession } from "../components/AiChatDrawer";
import { AiCardView, AiInfoCard } from "../components/AiCards";
import { useAuthStore } from "@/stores/auth.store";

const whiteTexture = require("@/assets/texture/white-texture.png");
const aiAssistantIcon = require("@/assets/illustrations/customer-tabs/home/ai-assistant-icon.png");
const aiAssistantIcon2 = require("@/assets/illustrations/customer-tabs/home/image-ai-assistant.png");

export type ChatTab = "assistant" | "designer";

const TAB_LABELS: Record<ChatTab, string> = {
  assistant: "Sui Dhaga Assistant",
  designer: "Sui Dhaga Designer",
};

interface DesignCardData {
  title: string;
  subtitle?: string;
  imageUrl: string;
  tags: string[];
  priceEstimate?: string;
  itemName: string;
}

interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
  attachedImageUri?: string;
  designCards?: DesignCardData[];
  infoCards?: AiInfoCard[];
  showMeasurementScan?: boolean;
  suggestions?: string[];
}

const ASSISTANT_STARTER_PROMPTS = [
  {
    id: "as-1",
    title: "Fabric Drape Advice",
    icon: "leaf-outline" as const,
    prompt: "Which fabric drape and lining work best for a flared Pakistani wedding silhouette?",
    tag: "Fabrics",
  },
  {
    id: "as-2",
    title: "Fabric Meters Needed",
    icon: "resize-outline" as const,
    prompt: "How many meters of fabric do I need for a 16-kali Anarkali with a dupatta?",
    tag: "Measurements",
  },
  {
    id: "as-3",
    title: "Color Palette Matching",
    icon: "color-palette-outline" as const,
    prompt: "What dupatta and jewelry colors complement a warm golden ivory silk outfit?",
    tag: "Color Styling",
  },
  {
    id: "as-4",
    title: "Garment Care & Storage",
    icon: "shield-checkmark-outline" as const,
    prompt: "How should I clean and preserve pure velvet and heavy zardozi garments?",
    tag: "Care Guide",
  },
];

const DESIGNER_STARTER_PROMPTS = [
  {
    id: "des-1",
    title: "Bridal Lehenga",
    icon: "sparkles" as const,
    prompt: "Design a royal blue bridal lehenga with intricate gold zardozi embroidery and velvet finish",
    tag: "Trending",
  },
  {
    id: "des-2",
    title: "Pastel Anarkali",
    icon: "flower-outline" as const,
    prompt: "A pastel mint green Anarkali with floral embroidery, sheer organza sleeves, and a boat neckline",
    tag: "Festive",
  },
  {
    id: "des-3",
    title: "Summer Kurta Set",
    icon: "shirt-outline" as const,
    prompt: "Suggest a breathable pastel lawn kurta set with delicate Schiffli lace borders and straight trousers",
    tag: "Casual",
  },
  {
    id: "des-4",
    title: "Tissue Silk Saree",
    icon: "diamond-outline" as const,
    prompt: "Create a gold tissue silk saree concept with hand-scalloped zari border and designer blouse",
    tag: "Classic",
  },
];

function formatTime(date: Date): string {
  const minutes = date.getMinutes().toString().padStart(2, "0");
  const ampm = date.getHours() >= 12 ? "PM" : "AM";
  return `${date.getHours() % 12 || 12}:${minutes} ${ampm}`;
}

/** "4:15 PM" for today, "3 Dec, 4:15 PM" for earlier days. */
function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  if (date.toDateString() === new Date().toDateString()) return formatTime(date);
  const day = date.toLocaleDateString(undefined, { day: "numeric", month: "short" });
  return `${day}, ${formatTime(date)}`;
}

function toChatMessage(message: AiMessage): ChatMessage {
  const designCards: DesignCardData[] = [];
  const infoCards: AiInfoCard[] = [];
  for (const card of message.cards ?? []) {
    if (card.type === "design") {
      designCards.push({
        title: card.title,
        subtitle: card.subtitle,
        imageUrl: card.imageUrl,
        tags: card.tags ?? [],
        priceEstimate:
          card.priceEstimate != null ? `PKR ${card.priceEstimate.toLocaleString()}` : undefined,
        itemName: card.itemName || card.title,
      });
    } else {
      infoCards.push(card);
    }
  }

  return {
    id: message.id,
    sender: message.role,
    text: message.text,
    timestamp: formatTimestamp(message.createdAt),
    attachedImageUri: message.imageUrl ?? undefined,
    designCards,
    infoCards,
    showMeasurementScan: message.uiActions?.some((a) => a.type === "open_ai_measurement_scan"),
    suggestions: message.suggestions,
  };
}

function toChatSession(session: AiSession): ChatSession {
  return {
    id: session.id,
    title: session.title,
    mode: session.mode,
    createdAt: formatTimestamp(session.updatedAt),
    lastMessageSnippet: session.lastMessageSnippet ?? "",
  };
}

export default function AiChatScreen({ defaultMode }: { defaultMode?: ChatTab } = {}) {
  const insets = useSafeAreaInsets();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const scrollViewRef = useRef<ScrollView>(null);
  const userRole = useAuthStore((state) => state.user?.role);

  // Design is a main tab, so there may be no previous screen to go back to
  const goBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace((userRole === "tailor" ? "/tailor-dashboard" : "/home") as never);
    }
  };

  const initialTab: ChatTab = defaultMode ?? (mode === "designer" ? "designer" : "assistant");
  const [activeTab, setActiveTab] = useState<ChatTab>(initialTab);

  // Chat Sessions & Hamburger Drawer state
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  // Each tab talks to its own server session; null until the first reply creates one
  const [sessionIds, setSessionIds] = useState<Record<ChatTab, string | null>>({
    assistant: null,
    designer: null,
  });
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Maintain separate conversation histories for Assistant vs Designer
  const [assistantMessages, setAssistantMessages] = useState<ChatMessage[]>([]);
  const [designerMessages, setDesignerMessages] = useState<ChatMessage[]>([]);

  const messagesByTab: Record<ChatTab, ChatMessage[]> = {
    assistant: assistantMessages,
    designer: designerMessages,
  };
  const messageSetters: Record<ChatTab, React.Dispatch<React.SetStateAction<ChatMessage[]>>> = {
    assistant: setAssistantMessages,
    designer: setDesignerMessages,
  };

  const [inputText, setInputText] = useState("");
  // Lets a late confirm result check that its chat is still the open one
  const sessionIdsRef = useRef(sessionIds);
  useEffect(() => {
    sessionIdsRef.current = sessionIds;
  }, [sessionIds]);

  // The tab waiting for a reply (or loading its history), if any
  const [pendingTab, setPendingTab] = useState<ChatTab | null>(null);
  const isGenerating = pendingTab !== null;
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<ImagePicker.ImagePickerAsset | null>(null);

  // The chat or history request in flight. Aborting it also makes its result ignored.
  const requestRef = useRef<AbortController | null>(null);

  const cancelRequest = () => {
    requestRef.current?.abort();
    requestRef.current = null;
    setPendingTab(null);
    setIsLoadingHistory(false);
  };

  useEffect(() => () => requestRef.current?.abort(), []);

  const loadSessions = async () => {
    try {
      const res = await aiAssistantApi.getSessions();
      setSessions((res.data ?? []).map(toChatSession));
    } catch (err) {
      console.warn("Could not load AI chat history:", err);
    }
  };

  // Animated dots for thinking indicator
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isGenerating) {
      const animateDot = (anim: Animated.Value, delay: number) => {
        return Animated.loop(
          Animated.sequence([
            Animated.delay(delay),
            Animated.timing(anim, {
              toValue: -6,
              duration: 280,
              useNativeDriver: true,
            }),
            Animated.timing(anim, {
              toValue: 0,
              duration: 280,
              useNativeDriver: true,
            }),
            Animated.delay(500 - delay),
          ])
        );
      };

      const a1 = animateDot(dot1, 0);
      const a2 = animateDot(dot2, 160);
      const a3 = animateDot(dot3, 320);

      a1.start();
      a2.start();
      a3.start();

      return () => {
        a1.stop();
        a2.stop();
        a3.stop();
        dot1.setValue(0);
        dot2.setValue(0);
        dot3.setValue(0);
      };
    }
  }, [isGenerating]);

  const currentMessages = messagesByTab[activeTab];
  const currentAiIcon =
    activeTab === "assistant" ? aiAssistantIcon : aiAssistantIcon2;

  const scrollToBottom = () => {
    setTimeout(() => {
      scrollViewRef.current?.scrollToEnd({ animated: true });
    }, 120);
  };

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [4, 5],
        quality: 0.8,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        setSelectedImage(result.assets[0]);
      }
    } catch (err) {
      console.warn("Could not open image picker:", err);
    }
  };

  const resetChat = () => {
    cancelRequest();
    setSessionIds({ assistant: null, designer: null });
    setAssistantMessages([]);
    setDesignerMessages([]);
    setInputText("");
    setSelectedImage(null);
    setErrorText(null);
  };

  const handleStartNewChat = () => {
    resetChat();
    setIsDrawerOpen(false);
  };

  const handleOpenDrawer = () => {
    setIsDrawerOpen(true);
    loadSessions();
  };

  const handleSelectSession = async (session: ChatSession) => {
    resetChat();
    setIsDrawerOpen(false);
    setActiveTab(session.mode);

    const controller = new AbortController();
    requestRef.current = controller;
    setPendingTab(session.mode);
    setIsLoadingHistory(true);
    try {
      const res = await aiAssistantApi.getSession(session.id, controller.signal);
      if (controller.signal.aborted) return;
      messageSetters[session.mode]((res.data?.messages ?? []).map(toChatMessage));
      setSessionIds((prev) => ({ ...prev, [session.mode]: session.id }));
      scrollToBottom();
    } catch (err: any) {
      if (controller.signal.aborted) return;
      setErrorText(err?.message || "Could not open this chat. Please try again.");
    }
    cancelRequest();
  };

  const handleDeleteSession = (sessionId: string) => {
    Alert.alert(
      "Delete Chat",
      "Are you sure you want to delete this conversation from your history?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await aiAssistantApi.deleteSession(sessionId);
              setSessions((prev) => prev.filter((s) => s.id !== sessionId));
              if (Object.values(sessionIds).includes(sessionId)) handleStartNewChat();
            } catch (err: any) {
              Alert.alert("Could not delete chat", err?.message || "Please try again.");
            }
          },
        },
      ]
    );
  };

  const handleClearAll = () => {
    Alert.alert(
      "Clear All History",
      "Are you sure you want to delete all previous chat conversations?",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear All",
          style: "destructive",
          onPress: async () => {
            try {
              await aiAssistantApi.clearSessions();
              setSessions([]);
              handleStartNewChat();
            } catch (err: any) {
              Alert.alert("Could not clear history", err?.message || "Please try again.");
            }
          },
        },
      ]
    );
  };

  const handleDrawerBack = () => {
    setIsDrawerOpen(false);
    goBack();
  };

  const handlePlaceOrder = (itemName: string) => {
    router.push({
      pathname: "/orders/create",
      params: { itemName },
    } as any);
  };

  const handleSendMessage = async (textToSend?: string) => {
    if (isGenerating) return;
    const messageContent = (textToSend ?? inputText).trim();
    if (!messageContent && !selectedImage) return;

    // Check if suggestion wants to switch tab
    if (
      messageContent.toLowerCase().includes("switch to designer") ||
      messageContent.toLowerCase().includes("open designer tab")
    ) {
      setActiveTab("designer");
      setInputText("");
      return;
    }

    const tabAtSend = activeTab;
    const image = selectedImage;
    const setMessages = messageSetters[tabAtSend];
    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: messageContent,
      timestamp: formatTime(new Date()),
      attachedImageUri: image?.uri,
    };

    const controller = new AbortController();
    requestRef.current = controller;
    setMessages((prev) => [...prev, userMessage]);
    setInputText("");
    setSelectedImage(null);
    setErrorText(null);
    setPendingTab(tabAtSend);
    scrollToBottom();

    try {
      const res = await aiAssistantApi.chat({
        mode: tabAtSend,
        message: messageContent || undefined,
        sessionId: sessionIds[tabAtSend] ?? undefined,
        image: image ?? undefined,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      const result = res.data;
      if (!result?.assistantMessage) throw new Error("The AI did not return a reply.");
      setSessionIds((prev) => ({ ...prev, [tabAtSend]: result.sessionId }));
      setMessages((prev) => [...prev, toChatMessage(result.assistantMessage)]);
    } catch (err: any) {
      if (controller.signal.aborted) return;
      // Put the unsent message back in the input so it can be retried
      setMessages((prev) => prev.filter((m) => m.id !== userMessage.id));
      setInputText((prev) => prev || messageContent);
      setSelectedImage((prev) => prev ?? image);
      setErrorText(err?.message || "Sui Dhaga AI could not reply. Please try again.");
    }
    cancelRequest();
    scrollToBottom();
  };

  const handleActionCompleted = (tab: ChatTab, message: AiMessage) => {
    if (sessionIdsRef.current[tab] !== message.sessionId) return;
    messageSetters[tab]((prev) => [...prev, toChatMessage(message)]);
    scrollToBottom();
  };

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      {/* Background Texture */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <RNImage
          source={whiteTexture}
          resizeMode="repeat"
          style={[StyleSheet.absoluteFill, { width: "100%", height: "100%", opacity: 0.7 }]}
        />
      </View>

      {/* Header Bar */}
      <View
        style={{
          paddingTop: Math.max(insets.top, 12),
          backgroundColor: "#FFFFFF",
          borderBottomWidth: 1,
          borderBottomColor: "#E5E7EB",
          shadowColor: "#000",
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.04,
          shadowRadius: 3,
          elevation: 2,
        }}
      >
        <View
          style={{
            height: 56,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            paddingHorizontal: 16,
          }}
        >
          {/* Back Button */}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Go back"
            onPress={goBack}
            activeOpacity={0.7}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: "#FFFFFF",
              borderWidth: 1,
              borderColor: "#E5E7EB",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="arrow-back" size={20} color="#1A1D1F" />
          </TouchableOpacity>

          {/* AI Identity Info with currentAiIcon */}
          <View style={{ alignItems: "center", justifyContent: "center", flex: 1, marginHorizontal: 8 }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Image
                source={currentAiIcon}
                style={{ width: 22, height: 22, marginRight: 7 }}
                contentFit="contain"
              />
              <Text
                style={{
                  fontSize: 16,
                  fontWeight: "800",
                  color: "#1A1D1F",
                  letterSpacing: -0.2,
                }}
              >
                Sui Dhaga AI
              </Text>
            </View>
          </View>

          {/* Hamburger Menu Button */}
          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            onPress={handleOpenDrawer}
            activeOpacity={0.7}
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: "#FFFFFF",
              borderWidth: 1,
              borderColor: "#E5E7EB",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Ionicons name="menu" size={22} color="#1A1D1F" />
          </TouchableOpacity>
        </View>

        {/* Dual Mode Tabs: Assistant vs Designer */}
        <View
          style={{
            paddingHorizontal: 16,
            paddingBottom: 10,
            paddingTop: 4,
          }}
        >
          <View
            style={{
              flexDirection: "row",
              backgroundColor: "#F3F4F6",
              borderRadius: 14,
              padding: 4,
              gap: 4,
            }}
          >
            {(
              [
                { tab: "assistant", label: "Assistant", icon: aiAssistantIcon },
                { tab: "designer", label: "Designer", icon: aiAssistantIcon2 },
              ] as { tab: ChatTab; label: string; icon: any }[]
            ).map(({ tab, label, icon }) => {
              const isActive = activeTab === tab;
              return (
                <TouchableOpacity
                  key={tab}
                  activeOpacity={0.85}
                  onPress={() => setActiveTab(tab)}
                  style={{
                    flex: 1,
                    flexDirection: "row",
                    alignItems: "center",
                    justifyContent: "center",
                    paddingVertical: 9,
                    borderRadius: 10,
                    backgroundColor: isActive ? "#FFFFFF" : "transparent",
                    shadowColor: isActive ? "#000" : "transparent",
                    shadowOffset: { width: 0, height: 1 },
                    shadowOpacity: isActive ? 0.08 : 0,
                    shadowRadius: 2,
                    elevation: isActive ? 2 : 0,
                  }}
                >
                  <Image
                    source={icon}
                    style={{
                      width: 18,
                      height: 18,
                      marginRight: 6,
                      opacity: isActive ? 1 : 0.6,
                    }}
                    contentFit="contain"
                  />
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: isActive ? "800" : "600",
                      color: isActive ? "#14919B" : "#6F767E",
                    }}
                  >
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
      </View>

      {/* Main Chat Feed */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 0}
      >
        <ScrollView
          ref={scrollViewRef}
          style={{ flex: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 16,
            paddingTop: 16,
            paddingBottom: 20,
            flexGrow: 1,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {currentMessages.length === 0 && pendingTab !== activeTab ? (
            /* Empty State with aiAssistantIcon and tailored starters */
            <View style={{ paddingTop: 12, paddingBottom: 24 }}>
              {/* Hero Banner with aiAssistantIcon */}
              <View style={{ alignItems: "center", marginBottom: 24 }}>
                <View
                  style={{
                    width: 78,
                    height: 78,
                    borderRadius: 24,
                    backgroundColor: "#FFFFFF",
                    alignItems: "center",
                    justifyContent: "center",
                    shadowColor: "#14919B",
                    shadowOffset: { width: 0, height: 4 },
                    shadowOpacity: 0.12,
                    shadowRadius: 8,
                    elevation: 4,
                    borderWidth: 1.5,
                    borderColor: "#CCF0EE",
                  }}
                >
                  <Image
                    source={currentAiIcon}
                    style={{ width: 52, height: 52 }}
                    contentFit="contain"
                  />
                </View>
                <Text
                  style={{
                    marginTop: 14,
                    fontSize: 21,
                    fontWeight: "800",
                    color: "#1A1D1F",
                    textAlign: "center",
                    letterSpacing: -0.3,
                  }}
                >
                  {activeTab === "assistant"
                    ? "How can I help you today?"
                    : "What outfit are we creating?"}
                </Text>
                <Text
                  style={{
                    marginTop: 6,
                    fontSize: 13,
                    lineHeight: 19,
                    color: "#6F767E",
                    textAlign: "center",
                    maxWidth: "88%",
                  }}
                >
                  {activeTab === "assistant"
                    ? "Ask styling queries, fabric drape guides, meter calculations, garment care, or tailor advice."
                    : "Describe an outfit idea or upload inspiration. I'll craft a bespoke couture concept with stitching estimates."}
                </Text>
              </View>

              {/* Starter Prompt Cards */}
              <View style={{ marginTop: 4 }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: "700",
                    color: "#8B909A",
                    textTransform: "uppercase",
                    letterSpacing: 0.8,
                    marginBottom: 10,
                    marginLeft: 2,
                  }}
                >
                  {activeTab === "assistant"
                    ? "Suggested Queries"
                    : "Suggested Design Starters"}
                </Text>
                <View style={{ gap: 10 }}>
                  {(activeTab === "assistant"
                    ? ASSISTANT_STARTER_PROMPTS
                    : DESIGNER_STARTER_PROMPTS
                  ).map((item) => (
                    <TouchableOpacity
                      key={item.id}
                      activeOpacity={0.8}
                      onPress={() => handleSendMessage(item.prompt)}
                      style={{
                        backgroundColor: "#FFFFFF",
                        borderRadius: 14,
                        borderWidth: 1,
                        borderColor: "#EAE5DD",
                        padding: 14,
                        flexDirection: "row",
                        alignItems: "center",
                        shadowColor: "#000",
                        shadowOffset: { width: 0, height: 1 },
                        shadowOpacity: 0.03,
                        shadowRadius: 3,
                        elevation: 1,
                      }}
                    >
                      <View
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: 12,
                          backgroundColor: "#F0FAFA",
                          alignItems: "center",
                          justifyContent: "center",
                          marginRight: 12,
                        }}
                      >
                        <Ionicons name={item.icon} size={20} color="#14919B" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <View
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 14,
                              fontWeight: "700",
                              color: "#1A1D1F",
                            }}
                          >
                            {item.title}
                          </Text>
                          <View
                            style={{
                              marginLeft: 8,
                              backgroundColor: "#F7F8FA",
                              borderRadius: 6,
                              paddingHorizontal: 6,
                              paddingVertical: 2,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 10,
                                fontWeight: "600",
                                color: "#6F767E",
                              }}
                            >
                              {item.tag}
                            </Text>
                          </View>
                        </View>
                        <Text
                          numberOfLines={2}
                          style={{
                            fontSize: 12,
                            color: "#6F767E",
                            marginTop: 3,
                            lineHeight: 16,
                          }}
                        >
                          {item.prompt}
                        </Text>
                      </View>
                      <Ionicons
                        name="arrow-forward-circle"
                        size={22}
                        color="#14919B"
                        style={{ marginLeft: 8 }}
                      />
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </View>
          ) : (
            /* Conversation Messages */
            currentMessages.map((msg) => (
              <View
                key={msg.id}
                style={{
                  marginBottom: 16,
                  alignSelf: msg.sender === "user" ? "flex-end" : "flex-start",
                  maxWidth: msg.sender === "user" ? "82%" : "92%",
                  // Cards need the full width; otherwise the row shrinks to its text
                  width: msg.designCards?.length || msg.infoCards?.length ? "92%" : undefined,
                }}
              >
                {/* Assistant Label and Avatar using aiAssistantIcon */}
                {msg.sender === "assistant" && (
                  <View
                    style={{
                      flexDirection: "row",
                      alignItems: "center",
                      marginBottom: 6,
                    }}
                  >
                    <Image
                      source={currentAiIcon}
                      style={{ width: 18, height: 18, marginRight: 6 }}
                      contentFit="contain"
                    />
                    <Text
                      style={{
                        fontSize: 12,
                        fontWeight: "700",
                        color: "#14919B",
                      }}
                    >
                      {TAB_LABELS[activeTab]}
                    </Text>
                    <Text
                      style={{
                        fontSize: 10,
                        color: "#9CA3AF",
                        marginLeft: 6,
                      }}
                    >
                      {msg.timestamp}
                    </Text>
                  </View>
                )}

                {/* User image attachment preview */}
                {msg.attachedImageUri && (
                  <View
                    style={{
                      marginBottom: 8,
                      borderRadius: 14,
                      overflow: "hidden",
                      borderWidth: 1,
                      borderColor: "#EAE5DD",
                    }}
                  >
                    <Image
                      source={{ uri: msg.attachedImageUri }}
                      style={{ width: 180, height: 180 }}
                      contentFit="cover"
                    />
                  </View>
                )}

                {/* Bubble Container */}
                {!!msg.text && <View
                  style={
                    msg.sender === "user"
                      ? {
                          backgroundColor: "#14919B",
                          borderRadius: 18,
                          borderBottomRightRadius: 3,
                          paddingHorizontal: 15,
                          paddingVertical: 12,
                          shadowColor: "#14919B",
                          shadowOffset: { width: 0, height: 2 },
                          shadowOpacity: 0.15,
                          shadowRadius: 3,
                          elevation: 2,
                        }
                      : {
                          backgroundColor: "#FFFFFF",
                          borderRadius: 18,
                          borderTopLeftRadius: 3,
                          borderWidth: 1,
                          borderColor: "#EAE5DD",
                          paddingHorizontal: 15,
                          paddingVertical: 13,
                          shadowColor: "#000",
                          shadowOffset: { width: 0, height: 1 },
                          shadowOpacity: 0.04,
                          shadowRadius: 3,
                          elevation: 1,
                        }
                  }
                >
                  <Text
                    style={{
                      fontSize: 14,
                      lineHeight: 21,
                      fontWeight: "500",
                      color: msg.sender === "user" ? "#FFFFFF" : "#1A1D1F",
                    }}
                  >
                    {msg.text}
                  </Text>
                </View>}

                {/* User timestamp */}
                {msg.sender === "user" && (
                  <Text
                    style={{
                      fontSize: 10,
                      color: "#9CA3AF",
                      marginTop: 4,
                      alignSelf: "flex-end",
                    }}
                  >
                    {msg.timestamp}
                  </Text>
                )}

                {/* AI Design Concept Card */}
                {msg.designCards?.map((card, index) => (
                  <View
                    key={index}
                    style={{
                      marginTop: 12,
                      backgroundColor: "#FFFFFF",
                      borderRadius: 16,
                      borderWidth: 1,
                      borderColor: "#EAE5DD",
                      overflow: "hidden",
                      shadowColor: "#000",
                      shadowOffset: { width: 0, height: 2 },
                      shadowOpacity: 0.05,
                      shadowRadius: 4,
                      elevation: 2,
                    }}
                  >
                    {!!card.imageUrl && (
                      <Image
                        source={{ uri: card.imageUrl }}
                        contentFit="cover"
                        style={{ width: "100%", height: 260, backgroundColor: "#F3F4F6" }}
                      />
                    )}
                    <View style={{ padding: 14 }}>
                      <Text
                        style={{
                          fontSize: 16,
                          fontWeight: "800",
                          color: "#1A1D1F",
                          letterSpacing: -0.2,
                        }}
                      >
                        {card.title}
                      </Text>
                      {!!card.subtitle && (
                        <Text
                          style={{
                            fontSize: 12,
                            color: "#6F767E",
                            marginTop: 3,
                            lineHeight: 16,
                          }}
                        >
                          {card.subtitle}
                        </Text>
                      )}

                      {/* Attribute Badges */}
                      <View
                        style={{
                          flexDirection: "row",
                          flexWrap: "wrap",
                          gap: 6,
                          marginTop: 10,
                        }}
                      >
                        {card.tags.map((tag) => (
                          <View
                            key={tag}
                            style={{
                              backgroundColor: "#F0FAFA",
                              borderRadius: 6,
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderWidth: 0.5,
                              borderColor: "#CCF0EE",
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11,
                                fontWeight: "600",
                                color: "#14919B",
                              }}
                            >
                              {tag}
                            </Text>
                          </View>
                        ))}
                      </View>

                      {/* Estimate & Order Button */}
                      <View
                        style={{
                          flexDirection: "row",
                          alignItems: "center",
                          justifyContent: "space-between",
                          marginTop: 14,
                          paddingTop: 12,
                          borderTopWidth: 1,
                          borderTopColor: "#F1EEE9",
                        }}
                      >
                        <View>
                          <Text
                            style={{
                              fontSize: 10,
                              fontWeight: "600",
                              color: "#8B909A",
                              textTransform: "uppercase",
                            }}
                          >
                            Est. Stitching
                          </Text>
                          <Text
                            style={{
                              fontSize: 13,
                              fontWeight: "800",
                              color: "#0D7377",
                              marginTop: 1,
                            }}
                          >
                            {card.priceEstimate ?? "Custom Quote"}
                          </Text>
                        </View>

                        <TouchableOpacity
                          activeOpacity={0.85}
                          onPress={() => handlePlaceOrder(card.itemName)}
                          style={{
                            flexDirection: "row",
                            alignItems: "center",
                            backgroundColor: "#14919B",
                            paddingHorizontal: 14,
                            paddingVertical: 9,
                            borderRadius: 12,
                            shadowColor: "#14919B",
                            shadowOffset: { width: 0, height: 2 },
                            shadowOpacity: 0.2,
                            shadowRadius: 3,
                            elevation: 2,
                          }}
                        >
                          <Ionicons name="bag-handle" size={14} color="#FFFFFF" />
                          <Text
                            style={{
                              marginLeft: 5,
                              fontSize: 12,
                              fontWeight: "700",
                              color: "#FFFFFF",
                            }}
                          >
                            Place Order
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ))}

                {/* Tailors, bookings, orders and other data cards */}
                {msg.infoCards?.map((card, index) => (
                  <AiCardView
                    key={index}
                    card={card}
                    onSend={handleSendMessage}
                    onActionCompleted={(message) => handleActionCompleted(activeTab, message)}
                  />
                ))}

                {msg.showMeasurementScan && (
                  <TouchableOpacity
                    accessibilityRole="button"
                    activeOpacity={0.85}
                    onPress={() => router.push("/measurements/new" as never)}
                    style={{
                      marginTop: 12,
                      flexDirection: "row",
                      alignItems: "center",
                      alignSelf: "flex-start",
                      backgroundColor: "#14919B",
                      paddingHorizontal: 14,
                      paddingVertical: 10,
                      borderRadius: 12,
                    }}
                  >
                    <Ionicons name="body-outline" size={16} color="#FFFFFF" />
                    <Text style={{ marginLeft: 6, fontSize: 13, fontWeight: "700", color: "#FFFFFF" }}>
                      Open AI measurement scan
                    </Text>
                  </TouchableOpacity>
                )}

                {/* Follow-up Suggestions Chips */}
                {msg.suggestions && msg.suggestions.length > 0 && (
                  <View
                    style={{
                      marginTop: 10,
                      flexDirection: "row",
                      flexWrap: "wrap",
                      gap: 8,
                    }}
                  >
                    {msg.suggestions.map((suggestion) => (
                      <TouchableOpacity
                        key={suggestion}
                        activeOpacity={0.75}
                        onPress={() => handleSendMessage(suggestion)}
                        style={{
                          borderRadius: 14,
                          borderWidth: 1,
                          borderColor: "#EAE5DD",
                          backgroundColor: "#FFFFFF",
                          paddingHorizontal: 12,
                          paddingVertical: 7,
                          shadowColor: "#000",
                          shadowOffset: { width: 0, height: 1 },
                          shadowOpacity: 0.02,
                          shadowRadius: 2,
                          elevation: 1,
                        }}
                      >
                        <Text
                          style={{
                            fontSize: 12,
                            fontWeight: "600",
                            color: "#1A1D1F",
                          }}
                        >
                          {suggestion}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                )}
              </View>
            ))
          )}

          {/* DeepSeek / ChatGPT Style Thinking State */}
          {pendingTab === activeTab && (
            <View
              style={{
                marginBottom: 16,
                alignSelf: "flex-start",
                backgroundColor: "#FFFFFF",
                borderRadius: 18,
                borderTopLeftRadius: 3,
                borderWidth: 1,
                borderColor: "#EAE5DD",
                paddingHorizontal: 14,
                paddingVertical: 10,
                flexDirection: "row",
                alignItems: "center",
                shadowColor: "#000",
                shadowOffset: { width: 0, height: 1 },
                shadowOpacity: 0.03,
                shadowRadius: 3,
                elevation: 1,
              }}
            >
              <Image
                source={currentAiIcon}
                style={{ width: 18, height: 18, marginRight: 8 }}
                contentFit="contain"
              />
              <Text
                style={{
                  fontSize: 13,
                  fontWeight: "600",
                  color: "#6F767E",
                  marginRight: 8,
                }}
              >
                {isLoadingHistory
                  ? "Opening chat"
                  : activeTab === "assistant"
                  ? "Sui Dhaga AI is finding advice"
                  : "Sui Dhaga AI is designing"}
              </Text>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                <Animated.View
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 2.5,
                    backgroundColor: "#14919B",
                    transform: [{ translateY: dot1 }],
                  }}
                />
                <Animated.View
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 2.5,
                    backgroundColor: "#14919B",
                    transform: [{ translateY: dot2 }],
                  }}
                />
                <Animated.View
                  style={{
                    width: 5,
                    height: 5,
                    borderRadius: 2.5,
                    backgroundColor: "#14919B",
                    transform: [{ translateY: dot3 }],
                  }}
                />
              </View>
            </View>
          )}
        </ScrollView>

        {errorText && (
          <Text
            accessibilityRole="alert"
            style={{ paddingHorizontal: 18, paddingVertical: 8, fontSize: 12, color: "#DC2626" }}
          >
            {errorText}
          </Text>
        )}

        {/* Selected Image Preview Dock */}
        {selectedImage && (
          <View
            style={{
              paddingHorizontal: 16,
              paddingBottom: 8,
              backgroundColor: "#FFFFFF",
            }}
          >
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                backgroundColor: "#FFFFFF",
                borderRadius: 12,
                padding: 8,
                borderWidth: 1,
                borderColor: "#E5E7EB",
                alignSelf: "flex-start",
              }}
            >
              <Image
                source={{ uri: selectedImage.uri }}
                style={{ width: 44, height: 44, borderRadius: 8 }}
                contentFit="cover"
              />
              <Text
                style={{
                  fontSize: 12,
                  fontWeight: "600",
                  color: "#1A1D1F",
                  marginLeft: 8,
                  marginRight: 10,
                }}
              >
                Inspiration attached
              </Text>
              <TouchableOpacity
                onPress={() => setSelectedImage(null)}
                style={{
                  width: 22,
                  height: 22,
                  borderRadius: 11,
                  backgroundColor: "#F3F4F6",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Ionicons name="close" size={14} color="#6F767E" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Bottom Input Dock (ChatGPT / Claude / DeepSeek Style) */}
        <View
          style={{
            paddingHorizontal: 16,
            paddingTop: 8,
            paddingBottom: Math.max(insets.bottom, 12),
            backgroundColor: "#FFFFFF",
          }}
        >
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              backgroundColor: "#FFFFFF",
              borderRadius: 24,
              borderWidth: 1.2,
              borderColor: "#E5E7EB",
              paddingLeft: 8,
              paddingRight: 6,
              paddingVertical: 6,
              shadowColor: "#000",
              shadowOffset: { width: 0, height: 2 },
              shadowOpacity: 0.06,
              shadowRadius: 4,
              elevation: 2,
            }}
          >
            {/* Attachment Button */}
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Attach reference image"
              onPress={handlePickImage}
              activeOpacity={0.7}
              style={{
                width: 36,
                height: 36,
                borderRadius: 18,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: selectedImage ? "#14919B" : "#F0FAFA",
                borderWidth: 1.2,
                borderColor: selectedImage ? "#14919B" : "#CCF0EE",
                marginBottom: 2,
              }}
            >
              <Ionicons
                name="image-outline"
                size={19}
                color={selectedImage ? "#FFFFFF" : "#14919B"}
              />
            </TouchableOpacity>

            {/* Expanding Text Input */}
            <TextInput
              value={inputText}
              onChangeText={setInputText}
              placeholder={
                activeTab === "assistant"
                  ? "Ask styling, fabric, or tailoring query..."
                  : "Describe an outfit to design (e.g. emerald lehenga)..."
              }
              placeholderTextColor="#9CA3AF"
              multiline
              maxLength={600}
              style={{
                flex: 1,
                fontSize: 14,
                lineHeight: 20,
                color: "#1A1D1F",
                paddingHorizontal: 10,
                paddingTop: Platform.OS === "ios" ? 8 : 6,
                paddingBottom: Platform.OS === "ios" ? 8 : 6,
                maxHeight: 110,
              }}
            />

            {/* Send or Stop Generation Button */}
            {isGenerating ? (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Stop generation"
                onPress={cancelRequest}
                activeOpacity={0.8}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor: "#1A1D1F",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 2,
                }}
              >
                <Ionicons name="square" size={14} color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Send message"
                onPress={() => handleSendMessage()}
                disabled={!inputText.trim() && !selectedImage}
                activeOpacity={0.8}
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 18,
                  backgroundColor:
                    inputText.trim() || selectedImage ? "#14919B" : "#F3F4F6",
                  borderWidth: inputText.trim() || selectedImage ? 0 : 1,
                  borderColor: inputText.trim() || selectedImage ? "transparent" : "#E5E7EB",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 2,
                  shadowColor: inputText.trim() || selectedImage ? "#14919B" : "transparent",
                  shadowOffset: { width: 0, height: 2 },
                  shadowOpacity: inputText.trim() || selectedImage ? 0.25 : 0,
                  shadowRadius: 3,
                  elevation: inputText.trim() || selectedImage ? 2 : 0,
                }}
              >
                <Ionicons
                  name="arrow-up"
                  size={19}
                  color={inputText.trim() || selectedImage ? "#FFFFFF" : "#9CA3AF"}
                />
              </TouchableOpacity>
            )}
          </View>
        </View>
      </KeyboardAvoidingView>

      {/* Hamburger Menu Drawer */}
      <AiChatDrawer
        visible={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        onBack={handleDrawerBack}
        onNewChat={handleStartNewChat}
        sessions={sessions}
        currentSessionId={sessionIds[activeTab] ?? ""}
        onSelectSession={handleSelectSession}
        onDeleteSession={handleDeleteSession}
        onClearAll={handleClearAll}
      />
    </View>
  );
}
