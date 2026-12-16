import { Text, TouchableOpacity, View } from "react-native";

export const designStyles = ["Traditional", "Modern", "Fusion"];

type StyleChipsProps = {
  value: string;
  onChange: (style: string) => void;
};

export function StyleChips({ value, onChange }: StyleChipsProps) {
  return (
    <View className="mb-5 flex-row gap-2">
      {designStyles.map((style) => {
        const selected = style === value;
        return (
          <TouchableOpacity
            key={style}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            onPress={() => onChange(style)}
            className={`rounded-lg border px-4 py-2 ${
              selected ? "border-primary bg-primary" : "border-brand-border bg-white"
            }`}
          >
            <Text className={`text-[12px] font-medium ${selected ? "text-white" : "text-brand-dark"}`}>
              {style}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}
