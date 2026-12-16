import { TouchableOpacity, View } from "react-native";

import { colorSwatches } from "../constants/designStudioAssets";

type SwatchesProps = {
  value: string | null;
  onChange: (color: string | null) => void;
  colors?: string[];
};

export function Swatches({ value, onChange, colors = colorSwatches }: SwatchesProps) {
  return (
    <View className="flex-row items-center gap-3">
      {colors.map((color) => {
        const selected = color === value;
        return (
          <TouchableOpacity
            key={color}
            accessibilityRole="button"
            accessibilityLabel={`Color ${color}`}
            accessibilityState={{ selected }}
            onPress={() => onChange(selected ? null : color)}
            className={`h-8 w-8 rounded-full ${selected ? "border-2 border-primary" : "border border-brand-border"}`}
            style={{ backgroundColor: color }}
          />
        );
      })}
    </View>
  );
}
