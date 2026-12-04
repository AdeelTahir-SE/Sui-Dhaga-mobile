import React, { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Platform,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";

import {
  measurementsApi,
  MeasurementImageAsset,
  PredictMeasurementsResult,
} from "../../../api/measurements.api";
import { ApiError } from "../../../api/client";
import { ButtonTexture } from "../../../components/ui/ButtonTexture";

export interface AiPredictedValues {
  chest?: string;
  waist?: string;
  hips?: string;
  shoulder?: string;
  sleeveLength?: string;
  inseam?: string;
}

interface Props {
  unit: "in" | "cm";
  onApply: (values: AiPredictedValues, raw: PredictMeasurementsResult) => void;
}

const RESULT_FIELDS: { key: keyof AiPredictedValues; label: string }[] = [
  { key: "chest", label: "Bust / Chest" },
  { key: "waist", label: "Waist" },
  { key: "hips", label: "Hips" },
  { key: "shoulder", label: "Shoulder Width" },
  { key: "sleeveLength", label: "Arm / Sleeve" },
  { key: "inseam", label: "Inseam" },
];

const roundFor = (unit: "in" | "cm", v?: number) => {
  if (v === undefined || v === null || isNaN(Number(v))) return undefined;
  const n = Number(v);
  // Tailors work in quarter inches; cm to one decimal.
  return unit === "in" ? String(Math.round(n * 4) / 4) : String(Math.round(n * 10) / 10);
};

function friendlyError(err: any): string {
  const status = err instanceof ApiError ? err.statusCode : err?.statusCode;
  switch (status) {
    case 503:
      return "The AI model is still warming up. Please wait about a minute and try again.";
    case 413:
      return "One of the photos is too large. Please retake it or choose a smaller image.";
    case 422:
      return "Please check the height and weight values and try again.";
    case 400:
      return err?.message || "One of the photos could not be read. Please use a clear JPG or PNG.";
    case 504:
    case 0:
      return err?.message || "The request timed out. Please check your connection and try again.";
    default:
      return err?.message || "Could not predict measurements. Please try again.";
  }
}

export function AiMeasurementScan({ unit, onApply }: Props) {
  const [open, setOpen] = useState(false);
  const [frontImage, setFrontImage] = useState<MeasurementImageAsset | null>(null);
  const [sideImage, setSideImage] = useState<MeasurementImageAsset | null>(null);
  const [heightUnit, setHeightUnit] = useState<"cm" | "ft">("ft");
  const [heightCm, setHeightCm] = useState("");
  const [heightFt, setHeightFt] = useState("");
  const [heightIn, setHeightIn] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<PredictMeasurementsResult | null>(null);
  const [values, setValues] = useState<AiPredictedValues | null>(null);

  const reset = () => {
    setResult(null);
    setValues(null);
  };

  const pickFrom = async (source: "camera" | "library", which: "front" | "side") => {
    try {
      let res: ImagePicker.ImagePickerResult;
      if (source === "camera") {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          Alert.alert("Camera Permission", "Please allow camera access to take your measurement photos.");
          return;
        }
        res = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.7 });
      } else {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          Alert.alert("Gallery Permission", "Please allow photo access to choose your measurement photos.");
          return;
        }
        res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
      }
      if (res.canceled || !res.assets?.[0]) return;
      const a = res.assets[0];
      const asset: MeasurementImageAsset = { uri: a.uri, fileName: a.fileName, mimeType: a.mimeType };
      if (which === "front") setFrontImage(asset);
      else setSideImage(asset);
      reset();
    } catch (e: any) {
      Alert.alert("Photo Error", e?.message || "Could not load the photo.");
    }
  };

  const choosePhoto = (which: "front" | "side") => {
    if (Platform.OS === "web") {
      pickFrom("library", which);
      return;
    }
    Alert.alert(which === "front" ? "Front Photo" : "Side Photo", "Choose a source", [
      { text: "Take Photo", onPress: () => pickFrom("camera", which) },
      { text: "Choose from Gallery", onPress: () => pickFrom("library", which) },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const computeHeightCm = (): number | null => {
    if (heightUnit === "cm") {
      const h = parseFloat(heightCm);
      return h > 0 ? h : null;
    }
    const ft = parseFloat(heightFt) || 0;
    const inch = parseFloat(heightIn) || 0;
    const total = ft * 30.48 + inch * 2.54;
    return total > 0 ? Math.round(total * 10) / 10 : null;
  };

  const handlePredict = async () => {
    if (!frontImage || !sideImage) {
      Alert.alert("Photos Required", "Please add both a front photo and a side photo.");
      return;
    }
    const h = computeHeightCm();
    const w = parseFloat(weightKg);
    if (!h || h < 100 || h > 250) {
      Alert.alert("Check Height", "Please enter a valid height (between 100 cm and 250 cm / 3'3\" and 8'2\").");
      return;
    }
    if (!w || w < 25 || w > 250) {
      Alert.alert("Check Weight", "Please enter a valid weight in kg (25 – 250).");
      return;
    }

    setLoading(true);
    reset();
    try {
      const res = await measurementsApi.predictMeasurements({
        frontImage,
        sideImage,
        height: `${h}cm`,
        weight: `${w}kg`,
        unit,
        save: false,
      });
      const data = res.data;
      const p = data?.profile || ({} as PredictMeasurementsResult["profile"]);
      // Use the raw cm/inches values so the result always matches the current form unit.
      const m = data?.measurements || {};
      const pick = (rawKey: string, fallback?: number) => {
        const raw = m[rawKey];
        const v = raw ? (unit === "cm" ? raw.cm : raw.inches) : fallback;
        return roundFor(unit, v);
      };
      setResult(data);
      setValues({
        chest: pick("chest_circumference", p.chest),
        waist: pick("waist_circumference", p.waist),
        hips: pick("hip_circumference", p.hips),
        shoulder: pick("shoulder_breadth", p.shoulder),
        sleeveLength: pick("arm_length", p.sleeveLength),
        inseam: pick("leg_length", p.inseam),
      });
    } catch (err: any) {
      Alert.alert("AI Scan Failed", friendlyError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleApply = () => {
    if (!values || !result) return;
    onApply(values, result);
    setOpen(false);
    Alert.alert(
      "Measurements Applied ✨",
      "AI-estimated values have been filled in. Please review them and adjust anything that looks off before saving."
    );
  };

  const PhotoSlot = ({ which, asset }: { which: "front" | "side"; asset: MeasurementImageAsset | null }) => (
    <TouchableOpacity
      onPress={() => choosePhoto(which)}
      activeOpacity={0.85}
      className="flex-1 h-[180px] rounded-2xl border border-dashed border-[#00949D]/60 bg-[#00949D]/5 overflow-hidden items-center justify-center"
    >
      {asset ? (
        <>
          <Image source={{ uri: asset.uri }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
          <View className="absolute bottom-2 left-2 right-2 rounded-lg bg-black/55 py-1 items-center">
            <Text className="text-[11px] font-bold text-white">
              {which === "front" ? "Front" : "Side"} • Tap to change
            </Text>
          </View>
        </>
      ) : (
        <View className="items-center px-2">
          <Ionicons name={which === "front" ? "body-outline" : "walk-outline"} size={30} color="#00949D" />
          <Text className="mt-1.5 text-[13px] font-bold text-brand-dark">
            {which === "front" ? "Front Photo" : "Side Photo"}
          </Text>
          <Text className="mt-0.5 text-[10px] text-brand-gray text-center">
            {which === "front" ? "Facing the camera" : "Turned 90° sideways"}
          </Text>
        </View>
      )}
    </TouchableOpacity>
  );

  return (
    <>
      {/* Entry card shown in the Dimensions step */}
      <TouchableOpacity
        onPress={() => setOpen(true)}
        activeOpacity={0.85}
        className="mb-4 flex-row items-center rounded-2xl border border-[#00949D]/40 bg-[#00949D]/8 p-4"
      >
        <View className="w-10 h-10 rounded-xl bg-[#00949D] items-center justify-center mr-3">
          <Ionicons name="scan-outline" size={20} color="#FFFFFF" />
        </View>
        <View className="flex-1">
          <Text className="text-[14px] font-bold text-brand-dark">Measure with AI</Text>
          <Text className="text-[11px] text-brand-gray mt-0.5">
            Upload a front & side photo — we&apos;ll estimate your body measurements.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color="#00949D" />
      </TouchableOpacity>

      <Modal
        visible={open}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => !loading && setOpen(false)}
      >
        <View className="flex-1 bg-white">
          {/* Header */}
          <View className="flex-row items-center justify-between px-5 pt-5 pb-3 border-b border-brand-border/60">
            <View>
              <Text className="text-[18px] font-black text-brand-dark">AI Body Scan</Text>
              <Text className="text-[11px] text-brand-gray">Powered by BM2-Net</Text>
            </View>
            <TouchableOpacity
              onPress={() => !loading && setOpen(false)}
              disabled={loading}
              className="h-9 w-9 rounded-full bg-[#F3F4F6] items-center justify-center"
            >
              <Ionicons name="close" size={20} color="#111827" />
            </TouchableOpacity>
          </View>

          <ScrollView className="px-5" contentContainerStyle={{ paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
            {/* Tips */}
            <View className="mt-4 mb-4 rounded-2xl bg-[#F8FAFC] border border-brand-border p-3.5">
              <Text className="text-[12px] font-bold text-brand-dark mb-1.5">For the best results</Text>
              {[
                "Wear fitted clothes (avoid loose shirts or dupattas).",
                "Stand straight with your full body — head to feet — in the frame.",
                "Use a plain background and good lighting.",
                "Front: arms slightly away from your body. Side: turn 90°, arms by your side.",
              ].map((tip) => (
                <View key={tip} className="flex-row mb-1">
                  <Text className="text-[11px] text-[#00949D] mr-1.5">•</Text>
                  <Text className="flex-1 text-[11px] text-brand-gray leading-4">{tip}</Text>
                </View>
              ))}
            </View>

            {/* Photos */}
            <Text className="mb-2 text-[12px] font-bold text-brand-dark uppercase tracking-wide">Photos *</Text>
            <View className="flex-row gap-3 mb-5">
              <PhotoSlot which="front" asset={frontImage} />
              <PhotoSlot which="side" asset={sideImage} />
            </View>

            {/* Height */}
            <View className="flex-row items-center justify-between mb-2">
              <Text className="text-[12px] font-bold text-brand-dark uppercase tracking-wide">Height *</Text>
              <View className="flex-row rounded-lg border border-brand-border bg-[#F1F5F9] p-0.5">
                {(["ft", "cm"] as const).map((u) => (
                  <TouchableOpacity
                    key={u}
                    onPress={() => setHeightUnit(u)}
                    className={`px-3 py-1 rounded-md ${heightUnit === u ? "bg-[#00949D]" : ""}`}
                  >
                    <Text className={`text-[11px] font-bold ${heightUnit === u ? "text-white" : "text-[#475569]"}`}>
                      {u === "ft" ? "ft / in" : "cm"}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
            {heightUnit === "cm" ? (
              <View className="mb-4 flex-row items-center rounded-xl border border-brand-border px-3 py-2.5 bg-[#FAFAF9]">
                <TextInput
                  value={heightCm}
                  onChangeText={(t) => { setHeightCm(t); reset(); }}
                  keyboardType="numeric"
                  placeholder="e.g. 165"
                  placeholderTextColor="#9CA3AF"
                  className="flex-1 text-[14px] font-bold text-brand-dark"
                />
                <Text className="text-[11px] font-bold text-[#94A3B8] ml-1">cm</Text>
              </View>
            ) : (
              <View className="mb-4 flex-row gap-3">
                <View className="flex-1 flex-row items-center rounded-xl border border-brand-border px-3 py-2.5 bg-[#FAFAF9]">
                  <TextInput
                    value={heightFt}
                    onChangeText={(t) => { setHeightFt(t); reset(); }}
                    keyboardType="numeric"
                    placeholder="5"
                    placeholderTextColor="#9CA3AF"
                    className="flex-1 text-[14px] font-bold text-brand-dark"
                  />
                  <Text className="text-[11px] font-bold text-[#94A3B8] ml-1">ft</Text>
                </View>
                <View className="flex-1 flex-row items-center rounded-xl border border-brand-border px-3 py-2.5 bg-[#FAFAF9]">
                  <TextInput
                    value={heightIn}
                    onChangeText={(t) => { setHeightIn(t); reset(); }}
                    keyboardType="numeric"
                    placeholder="6"
                    placeholderTextColor="#9CA3AF"
                    className="flex-1 text-[14px] font-bold text-brand-dark"
                  />
                  <Text className="text-[11px] font-bold text-[#94A3B8] ml-1">in</Text>
                </View>
              </View>
            )}

            {/* Weight */}
            <Text className="mb-2 text-[12px] font-bold text-brand-dark uppercase tracking-wide">Weight *</Text>
            <View className="mb-6 flex-row items-center rounded-xl border border-brand-border px-3 py-2.5 bg-[#FAFAF9]">
              <TextInput
                value={weightKg}
                onChangeText={(t) => { setWeightKg(t); reset(); }}
                keyboardType="numeric"
                placeholder="e.g. 60"
                placeholderTextColor="#9CA3AF"
                className="flex-1 text-[14px] font-bold text-brand-dark"
              />
              <Text className="text-[11px] font-bold text-[#94A3B8] ml-1">kg</Text>
            </View>

            {/* Results */}
            {values && (
              <View className="mb-5 rounded-2xl border border-[#00949D]/40 bg-white p-4">
                <View className="flex-row items-center mb-3">
                  <Ionicons name="sparkles" size={16} color="#00949D" />
                  <Text className="ml-1.5 text-[13px] font-bold text-brand-dark">
                    Estimated Measurements ({unit})
                  </Text>
                </View>
                <View className="flex-row flex-wrap gap-2">
                  {RESULT_FIELDS.filter((f) => values[f.key]).map((f) => (
                    <View key={f.key} className="rounded-lg bg-[#F8FAFC] border border-brand-border px-2.5 py-1.5 min-w-[30%]">
                      <Text className="text-[10px] text-brand-gray">{f.label}</Text>
                      <Text className="text-[13px] font-black text-brand-dark">
                        {values[f.key]} {unit}
                      </Text>
                    </View>
                  ))}
                </View>
                {result?.subject?.bmi ? (
                  <Text className="mt-2.5 text-[10px] text-brand-gray">
                    Based on {result.subject.height_cm} cm, {result.subject.weight_kg} kg (BMI {result.subject.bmi}).
                  </Text>
                ) : null}
                <Text className="mt-1 text-[10px] text-brand-gray italic">
                  AI estimates can be off by a little — neck, shirt and trouser length still need to be entered manually.
                </Text>
              </View>
            )}

            {/* Primary action */}
            <TouchableOpacity
              onPress={values ? handleApply : handlePredict}
              disabled={loading}
              activeOpacity={0.85}
              className="relative h-[52px] w-full items-center justify-center rounded-xl overflow-hidden shadow-sm"
            >
              <ButtonTexture variant="greenish" borderRadius={12} />
              <View className="z-10 flex-row items-center justify-center px-4">
                {loading ? (
                  <>
                    <ActivityIndicator color="#FFFFFF" />
                    <Text className="ml-2 text-[14px] font-bold text-white">Analysing photos…</Text>
                  </>
                ) : (
                  <Text
                    className="text-[15px] font-bold text-white"
                    style={{
                      textShadowColor: "rgba(0,0,0,0.22)",
                      textShadowOffset: { width: 0, height: 1 },
                      textShadowRadius: 2,
                    }}
                  >
                    {values ? "Apply to My Measurements" : "Predict Measurements"}
                  </Text>
                )}
              </View>
            </TouchableOpacity>

            {loading && (
              <Text className="mt-2 text-[11px] text-brand-gray text-center">
                This can take up to a minute the first time while the model wakes up.
              </Text>
            )}

            {values && !loading && (
              <TouchableOpacity onPress={handlePredict} className="mt-3 items-center py-2">
                <Text className="text-[12px] font-bold text-[#00949D]">Re-run prediction</Text>
              </TouchableOpacity>
            )}

            <Text className="mt-4 text-[10px] text-[#9CA3AF] text-center">
              Your photos are only used to calculate measurements and are not saved to your profile.
            </Text>
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
