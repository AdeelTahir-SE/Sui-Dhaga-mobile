import { useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";

type SelectFieldProps = {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
};

export function SelectField({ label, value, options, onChange }: SelectFieldProps) {
  const [open, setOpen] = useState(false);

  return (
    <View className="mb-4">
      <Text className="mb-2 text-[13px] font-semibold text-brand-dark">
        {label}
      </Text>
      <View className="overflow-hidden rounded-xl border border-brand-border bg-white">
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${value}`}
          accessibilityState={{ expanded: open }}
          onPress={() => setOpen(!open)}
          className="h-[48px] flex-row items-center justify-between px-4"
        >
          <Text className="text-[13px] text-brand-dark">{value}</Text>
          <Ionicons name={open ? "chevron-up" : "chevron-down"} size={17} color="#1A1D1F" />
        </TouchableOpacity>
        {open
          ? options.map((option) => (
              <TouchableOpacity
                key={option}
                accessibilityRole="button"
                onPress={() => {
                  onChange(option);
                  setOpen(false);
                }}
                className="border-t border-brand-border px-4 py-3"
              >
                <Text
                  className={`text-[13px] ${option === value ? "font-semibold text-primary" : "text-brand-dark"}`}
                >
                  {option}
                </Text>
              </TouchableOpacity>
            ))
          : null}
      </View>
    </View>
  );
}
