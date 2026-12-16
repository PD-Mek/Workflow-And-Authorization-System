"use client";

import { getDeptTheme, getInitials } from "@/lib/formConfig";

export function Avatar({
  name,
  department,
  size = "md",
}: {
  name: string;
  department?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const theme = getDeptTheme(department);
  const sizeClass =
    size === "sm"
      ? "w-7 h-7 text-[11px]"
      : size === "lg"
        ? "w-10 h-10 text-sm"
        : "w-8 h-8 text-xs";

  return (
    <div
      className={`${sizeClass} ${theme.avatar} rounded-full font-bold flex items-center justify-center shrink-0 shadow-sm`}
      title={name}
    >
      {getInitials(name)}
    </div>
  );
}
