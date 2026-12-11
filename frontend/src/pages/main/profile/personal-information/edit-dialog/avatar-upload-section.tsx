"use client";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { CameraIcon } from "@/icons";
import React, { useRef } from "react";

export interface AvatarUploadSectionProps {
  previewAvatarUrl: string;
  fullName?: string;
  fallbackLetter?: string;
  onAvatarChange: (url: string) => void;
}

export default function AvatarUploadSection({
  previewAvatarUrl,
  fullName,
  fallbackLetter = "M",
  onAvatarChange,
}: AvatarUploadSectionProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      window.alert("Vui lòng chọn ảnh JPEG, PNG hoặc WebP.");
      e.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      window.alert("Ảnh không được vượt quá 2 MB.");
      e.target.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      if (typeof reader.result === "string") {
        onAvatarChange(reader.result);
      }
    };

    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="space-y-4">
      <h3 className="text-base font-medium text-gray-800 dark:text-white/90">
        Ảnh đại diện
      </h3>

      <div className="flex items-center gap-4 sm:gap-6">
        <div className="relative">
          <Avatar className="size-20 shrink-0 sm:size-24">
            <AvatarImage
              src={previewAvatarUrl}
              alt={fullName || "Ảnh đại diện"}
            />
            <AvatarFallback className="bg-cyan-500 text-2xl font-medium text-white">
              {fallbackLetter}
            </AvatarFallback>
          </Avatar>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="absolute inset-e-0 bottom-0 flex size-8 items-center justify-center rounded-full border border-gray-200 bg-white text-gray-600 shadow-theme-xs hover:bg-gray-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-300"
            aria-label="Tải ảnh đại diện lên"
          >
            <CameraIcon className="size-4.5" />
          </button>

          <input
            type="file"
            ref={fileInputRef}
            accept="image/png,image/jpeg,image/webp"
            onChange={handleImageChange}
            className="hidden"
          />
        </div>

        <div className="flex flex-col gap-1 text-sm text-gray-500 dark:text-gray-400">
          <p>Chọn ảnh vuông (200 × 200 px)</p>
          <p>Định dạng JPEG, PNG hoặc WebP. Tối đa 2 MB.</p>
        </div>
      </div>
    </div>
  );
}