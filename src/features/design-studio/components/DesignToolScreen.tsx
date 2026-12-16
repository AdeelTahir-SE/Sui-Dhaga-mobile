import React, { useState } from "react";
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";

import { PreviewCard } from "./PreviewCard";
import { PromptBox } from "./PromptBox";
import { ScreenShell } from "./ScreenShell";
import { SectionTitle } from "./SectionTitle";
import { SelectField } from "./SelectField";
import { StudioHeader } from "./StudioHeader";
import { StyleChips, designStyles } from "./StyleChips";
import { Swatches } from "./Swatches";
import { designsApi } from "../../../api/designs.api";
import type { MeasurementImageAsset } from "../../../api/measurements.api";

const garmentTypes = ["Anarkali Suit", "Lehenga", "Kurta", "Saree", "Sherwani", "Suit"];
const occasions = ["Festive", "Wedding", "Formal", "Casual"];

type DesignToolScreenProps = {
  title: string;
  uploadTitle?: string;
  changeLabel?: string;
  promptLabel: string;
  promptValue: string;
  ctaLabel: string;
  previewImages: any[];
};

export function DesignToolScreen({
  title,
  uploadTitle,
  changeLabel = "Change Image",
  promptLabel,
  promptValue: initialPrompt,
  ctaLabel,
  previewImages,
}: DesignToolScreenProps) {
  const [prompt, setPrompt] = useState(initialPrompt);
  const [uploadedImage, setUploadedImage] = useState<MeasurementImageAsset | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedImageUrl, setGeneratedImageUrl] = useState<string | null>(null);
  const [style, setStyle] = useState(designStyles[0]);
  const [garmentType, setGarmentType] = useState(garmentTypes[0]);
  const [occasion, setOccasion] = useState(occasions[0]);
  const [color, setColor] = useState<string | null>(null);

  const handlePickImage = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets[0]?.uri) {
        const { uri, fileName, mimeType } = result.assets[0];
        setUploadedImage({ uri, fileName, mimeType });
      }
    } catch {
      Alert.alert("Notice", "Could not access image library.");
    }
  };

  const handleGenerate = async () => {
    if (uploadTitle && !uploadedImage) {
      Alert.alert("Photo Required", "Please upload a reference photo first.");
      return;
    }
    if (!prompt.trim()) {
      Alert.alert("Description Required", "Please describe the design you want.");
      return;
    }

    setIsGenerating(true);
    try {
      const res = await designsApi.generateAiDesign({
        prompt: prompt.trim(),
        style,
        ...(uploadTitle
          ? { image: uploadedImage ?? undefined }
          : { category: garmentType, occasion, colorPreference: color ?? undefined }),
      });
      if (!res.data?.imageUrl) throw new Error("No image was returned. Please try again.");
      setGeneratedImageUrl(res.data.imageUrl);
    } catch (err: any) {
      Alert.alert("Generation Failed", err?.message || "Could not generate design. Please try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <ScreenShell>
      <StudioHeader title={title} />
      <View className="px-5 pb-8">
        {uploadTitle ? (
          <View className="mb-5">
            <Text className="mb-3 text-[13px] font-semibold text-brand-dark">
              {uploadTitle}
            </Text>
            <View className="overflow-hidden rounded-xl border border-brand-border bg-white p-3">
              {uploadedImage ? (
                <View>
                  <Image
                    source={{ uri: uploadedImage.uri }}
                    contentFit="cover"
                    style={{
                      height: 166,
                      width: "100%",
                      borderRadius: 8,
                      backgroundColor: "#F7F8FA",
                    }}
                  />
                  <TouchableOpacity
                    onPress={() => setUploadedImage(null)}
                    className="absolute right-3 top-3 h-8 w-8 items-center justify-center rounded-full bg-white shadow-sm"
                  >
                    <Ionicons name="close" size={18} color="#6F767E" />
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={handlePickImage}
                  className="h-36 items-center justify-center rounded-lg border border-dashed border-primary bg-primary-50/40"
                >
                  <Ionicons name="cloud-upload-outline" size={32} color="#14919B" />
                  <Text className="mt-2 text-[12px] font-semibold text-primary">Upload Reference Photo</Text>
                </TouchableOpacity>
              )}
              {uploadedImage ? (
                <TouchableOpacity
                  onPress={handlePickImage}
                  className="mt-3 h-[42px] items-center justify-center rounded-lg border border-primary bg-white"
                >
                  <Text className="text-[13px] font-medium text-primary">
                    {changeLabel}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        ) : null}

        <PromptBox
          label={promptLabel}
          value={prompt}
          onChangeText={setPrompt}
        />

        {!uploadTitle ? (
          <SelectField
            label="Garment Type"
            value={garmentType}
            options={garmentTypes}
            onChange={setGarmentType}
          />
        ) : null}

        <Text className="mb-2 text-[13px] font-semibold text-brand-dark">
          Style
        </Text>
        <StyleChips value={style} onChange={setStyle} />

        {!uploadTitle ? (
          <>
            <SelectField
              label="Occasion"
              value={occasion}
              options={occasions}
              onChange={setOccasion}
            />
            <Text className="mb-3 text-[13px] font-semibold text-brand-dark">
              Color Preference
            </Text>
            <View className="mb-5">
              <Swatches value={color} onChange={setColor} />
            </View>
          </>
        ) : null}

        <TouchableOpacity
          onPress={handleGenerate}
          disabled={isGenerating}
          className="h-[52px] items-center justify-center rounded-xl bg-primary"
        >
          {isGenerating ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text className="text-[15px] font-semibold text-white">{ctaLabel}</Text>
          )}
        </TouchableOpacity>

        {generatedImageUrl ? (
          <>
            <SectionTitle title="Your Design" />
            <Image
              source={{ uri: generatedImageUrl }}
              contentFit="cover"
              style={{ width: "100%", aspectRatio: 1, borderRadius: 12, backgroundColor: "#F7F8FA" }}
            />
          </>
        ) : null}

        <SectionTitle title="Example Concepts" />
        <View className="flex-row justify-between">
          {previewImages.map((image, index) => (
            <PreviewCard
              key={index}
              image={image}
              title={["Anarkali", "Lehenga", "Kurta"][index] ?? `Concept ${index + 1}`}
              subtitle="Example"
            />
          ))}
        </View>
      </View>
    </ScreenShell>
  );
}
