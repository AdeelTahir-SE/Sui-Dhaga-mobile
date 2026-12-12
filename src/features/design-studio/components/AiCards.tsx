import React, { useEffect, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";

import { AiActionStatus, AiCard, AiMessage, aiAssistantApi } from "@/api/ai-assistant.api";

/** Design cards are rendered by the chat screen itself. */
export type AiInfoCard = Exclude<AiCard, { type: "design" }>;

interface AiCardViewProps {
  card: AiInfoCard;
  onSend: (text: string) => void;
  onActionCompleted: (message: AiMessage) => void;
}

const open = (path: string) => router.push(path as never);

const humanize = (value: string) =>
  value.replace(/[_-]+/g, " ").replace(/^\w/, (c) => c.toUpperCase());

const formatPkr = (value: number) => `PKR ${value.toLocaleString()}`;

function formatDateTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? value
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

function LinkCard({
  title,
  onPress,
  children,
}: {
  title: string;
  onPress?: () => void;
  children: React.ReactNode;
}) {
  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.8} disabled={!onPress} onPress={onPress}>
      <View style={styles.header}>
        <Text style={[styles.title, { flex: 1 }]}>{title}</Text>
        {onPress && <Ionicons name="chevron-forward" size={16} color="#14919B" />}
      </View>
      {children}
    </TouchableOpacity>
  );
}

const ACTION_STATUS_TEXT: Record<Exclude<AiActionStatus, "pending">, string> = {
  confirmed: "Confirmed",
  cancelled: "Cancelled",
  expired: "This request has expired. Ask again to continue.",
  failed: "This request could not be completed.",
};

function PendingActionCard({
  card,
  onActionCompleted,
}: {
  card: Extract<AiInfoCard, { type: "pending_action" }>;
  onActionCompleted: (message: AiMessage) => void;
}) {
  const [status, setStatus] = useState<AiActionStatus>("pending");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // The saved card doesn't record whether it was already confirmed, so ask the server.
  useEffect(() => {
    let mounted = true;
    const expired = new Date(card.expiresAt).getTime() < Date.now();
    aiAssistantApi
      .getAction(card.actionId)
      .then((res) => {
        const current = res.data?.status ?? "pending";
        if (mounted) setStatus(current === "pending" && expired ? "expired" : current);
      })
      .catch(() => {
        if (mounted && expired) setStatus("expired");
      })
      .finally(() => {
        if (mounted) setBusy(false);
      });
    return () => {
      mounted = false;
    };
  }, [card.actionId, card.expiresAt]);

  const run = async (kind: "confirm" | "cancel") => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (kind === "confirm") {
        const res = await aiAssistantApi.confirmAction(card.actionId);
        setStatus("confirmed");
        if (res.data?.assistantMessage) onActionCompleted(res.data.assistantMessage);
      } else {
        await aiAssistantApi.cancelAction(card.actionId);
        setStatus("cancelled");
      }
    } catch (err: any) {
      if (err?.statusCode === 410) setStatus("expired");
      else setError(err?.message || "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{card.summary}</Text>
      {status !== "pending" ? (
        <Text style={[styles.muted, { marginTop: 8 }]}>{ACTION_STATUS_TEXT[status]}</Text>
      ) : (
        <View style={styles.actions}>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={busy}
            onPress={() => run("confirm")}
            style={[styles.primaryButton, busy && { opacity: 0.6 }]}
          >
            {busy ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.primaryButtonText}>{card.confirmLabel}</Text>
            )}
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={busy}
            onPress={() => run("cancel")}
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      )}
      {error && <Text style={styles.error}>{error}</Text>}
    </View>
  );
}

export function AiCardView({ card, onSend, onActionCompleted }: AiCardViewProps) {
  switch (card.type) {
    case "pending_action":
      return <PendingActionCard card={card} onActionCompleted={onActionCompleted} />;

    case "tailor_list":
      return (
        <View style={styles.card}>
          {card.tailors.map((tailor) => (
            <TouchableOpacity
              key={tailor.id}
              style={styles.listItem}
              activeOpacity={0.8}
              onPress={() => open(`/tailors/${tailor.id}`)}
            >
              {tailor.bannerUrl && (
                <Image source={{ uri: tailor.bannerUrl }} style={styles.thumb} contentFit="cover" />
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.title}>{tailor.shopName}</Text>
                <Text style={styles.muted}>
                  {[
                    `★ ${tailor.rating}`,
                    tailor.city,
                    tailor.priceFrom != null && `From ${formatPkr(tailor.priceFrom)}`,
                  ]
                    .filter(Boolean)
                    .join("  •  ")}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color="#14919B" />
            </TouchableOpacity>
          ))}
        </View>
      );

    case "availability": {
      const slots = card.slots.filter((slot) => slot.available);
      return (
        <View style={styles.card}>
          <Text style={styles.title}>Available on {card.date}</Text>
          {slots.length === 0 && <Text style={styles.muted}>No free slots on this day.</Text>}
          <View style={styles.chips}>
            {slots.map((slot) => (
              <TouchableOpacity
                key={slot.time}
                style={styles.chip}
                onPress={() => onSend(`Book ${slot.time} on ${card.date}`)}
              >
                <Text style={styles.chipText}>{slot.time}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      );
    }

    case "appointment":
      return (
        <LinkCard title={card.tailorName} onPress={() => open(`/appointments/${card.appointmentId}`)}>
          <Row label="When" value={formatDateTime(card.dateTime)} />
          <Row label="Status" value={humanize(card.status)} />
        </LinkCard>
      );

    case "order":
      return (
        <LinkCard title={card.itemName} onPress={() => open(`/orders/${card.orderId}`)}>
          <Row label="Tailor" value={card.tailorName} />
          <Row label="Status" value={humanize(card.status)} />
          {card.totalAmount != null && <Row label="Total" value={formatPkr(card.totalAmount)} />}
          {card.estimatedDelivery && <Row label="Delivery" value={card.estimatedDelivery} />}
        </LinkCard>
      );

    case "order_status":
      return (
        <LinkCard
          title={`Order ${humanize(card.status).toLowerCase()}`}
          onPress={() => open(`/orders/${card.orderId}`)}
        >
          {card.timeline.map((step, index) => (
            <Row key={index} label={humanize(step.status)} value={formatDateTime(step.at)} />
          ))}
        </LinkCard>
      );

    case "measurement_summary":
      return (
        <LinkCard
          title={card.profileName}
          onPress={card.measurementId ? () => open(`/measurements/${card.measurementId}`) : undefined}
        >
          {Object.entries(card.values).map(([name, value]) => (
            <Row
              key={name}
              label={humanize(name.replace(/([A-Z])/g, " $1").toLowerCase())}
              value={`${value} ${card.unit}`}
            />
          ))}
        </LinkCard>
      );

    case "fabric_list":
      return (
        <View style={styles.card}>
          {card.fabrics.map((fabric) => (
            <Row
              key={fabric.id}
              label={fabric.name}
              value={fabric.pricePerMeter != null ? `${formatPkr(fabric.pricePerMeter)} / m` : ""}
            />
          ))}
        </View>
      );

    case "estimate":
      return (
        <View style={styles.card}>
          <Text style={styles.title}>{card.garment}</Text>
          <Row label="Main fabric" value={`${card.fabricMeters.main} m`} />
          {card.fabricMeters.lining != null && (
            <Row label="Lining" value={`${card.fabricMeters.lining} m`} />
          )}
          {card.fabricMeters.dupatta != null && (
            <Row label="Dupatta" value={`${card.fabricMeters.dupatta} m`} />
          )}
          {card.stitchingPkr && (
            <Row
              label="Stitching"
              value={`${formatPkr(card.stitchingPkr.min)} - ${card.stitchingPkr.max.toLocaleString()}`}
            />
          )}
        </View>
      );

    default:
      // A card type added to the backend after this app version shipped.
      return null;
  }
}

const styles = StyleSheet.create({
  card: {
    marginTop: 12,
    minWidth: 260,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#EAE5DD",
    padding: 14,
  },
  header: { flexDirection: "row", alignItems: "center" },
  title: { fontSize: 14, fontWeight: "700", color: "#1A1D1F" },
  muted: { fontSize: 12, color: "#6F767E", marginTop: 2 },
  value: { fontSize: 12, fontWeight: "600", color: "#1A1D1F", flexShrink: 1, textAlign: "right" },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 12, marginTop: 8 },
  listItem: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  thumb: { width: 44, height: 44, borderRadius: 10 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 10 },
  chip: {
    backgroundColor: "#F0FAFA",
    borderColor: "#CCF0EE",
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: { fontSize: 12, fontWeight: "600", color: "#14919B" },
  actions: { flexDirection: "row", gap: 10, marginTop: 12 },
  primaryButton: {
    flex: 1,
    alignItems: "center",
    backgroundColor: "#14919B",
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
  },
  primaryButtonText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  secondaryButton: {
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  secondaryButtonText: { color: "#6F767E", fontSize: 13, fontWeight: "600" },
  error: { marginTop: 8, fontSize: 12, color: "#DC2626" },
});
