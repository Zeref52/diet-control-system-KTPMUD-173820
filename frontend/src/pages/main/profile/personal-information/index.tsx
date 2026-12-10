
"use client";

import { useEffect, useState } from "react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PencilIcon } from "@/icons";
import { cn } from "@/utils";
import { apiRequest } from "@/services/api";

import { defaultPersonalInfo } from "./data";
import EditPersonalInfoDialog from "./edit-dialog";
import InfoField from "./info-field";
import SocialLinks from "./social-links";
import type { PersonalInfo, PersonalInfoCardProps } from "./types";

type ActivityLevel =
  | ""
  | "sedentary"
  | "light"
  | "moderate"
  | "active"
  | "very_active";

type ProfileResponse = {
  profile?: {
    first_name?: string | null;
    last_name?: string | null;
    email?: string | null;
    phone?: string | null;
    bio?: string | null;
    avatar_url?: string | null;
    role?: string | null;
    age?: number | null;
    gender?: "male" | "female" | "other" | null;
    height?: number | string | null;
    weight?: number | string | null;
    activity_level?: string | null;
    medical_conditions?: string[] | null;
    allergies?: string[] | null;
  } | null;
};

type SavedPersonalInfo = {
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  bio?: string;
};

type NutritionGoals = {
  targetCalories: number;
  targetProtein: number;
  targetCarbs: number;
  targetFat: number;
};

const STORAGE_PREFIX = "diet-control-personal-";

const activityFactors: Record<Exclude<ActivityLevel, "">, number> = {
  sedentary: 1.2,
  light: 1.375,
  moderate: 1.55,
  active: 1.725,
  very_active: 1.9,
};

const genderLabels: Record<string, string> = {
  male: "Nam",
  female: "Nữ",
  other: "Khác",
};

const activityLabels: Record<string, string> = {
  sedentary: "Ít vận động",
  light: "Vận động nhẹ",
  moderate: "Vừa phải",
  active: "Năng động",
  very_active: "Rất năng động",
};

function normalizeActivityLevel(value?: string | null): ActivityLevel {
  const allowedValues: ActivityLevel[] = [
    "",
    "sedentary",
    "light",
    "moderate",
    "active",
    "very_active",
  ];

  if (value && allowedValues.includes(value as ActivityLevel)) {
    return value as ActivityLevel;
  }

  return "";
}

function buildFullName(
  firstName?: string,
  lastName?: string,
  fallback = "",
) {
  const combined = [firstName?.trim(), lastName?.trim()]
    .filter(Boolean)
    .join(" ");

  return combined || fallback;
}

function getSavedPersonalInfo(): SavedPersonalInfo {
  if (typeof window === "undefined") return {};

  try {
    const keys = Object.keys(localStorage).filter((key) =>
      key.startsWith(STORAGE_PREFIX),
    );

    if (keys.length === 0) return {};

    const raw = localStorage.getItem(keys[0]);
    if (!raw) return {};

    return JSON.parse(raw) as SavedPersonalInfo;
  } catch (error) {
    console.error("Không thể đọc LocalStorage:", error);
    return {};
  }
}

function calculateNutritionGoals(
  profile: PersonalInfo,
): NutritionGoals | null {
  if (
    profile.age === "" ||
    profile.age < 18 ||
    profile.weight === "" ||
    profile.height === "" ||
    !profile.activityLevel ||
    (profile.gender !== "male" && profile.gender !== "female") ||
    profile.medicalConditions.some((item) => item.trim() !== "")
  ) {
    return null;
  }

  const bmr =
    10 * Number(profile.weight) +
    6.25 * Number(profile.height) -
    5 * Number(profile.age) +
    (profile.gender === "male" ? 5 : -161);

  const calories = Math.round(
    bmr * activityFactors[profile.activityLevel],
  );

  return {
    targetCalories: calories,
    targetProtein: Math.round((calories * 0.2) / 4),
    targetCarbs: Math.round((calories * 0.5) / 4),
    targetFat: Math.round((calories * 0.3) / 9),
  };
}

export default function PersonalInformationSection({
  data = defaultPersonalInfo,
  className,
}: PersonalInfoCardProps) {
  const [profileData, setProfileData] = useState<PersonalInfo>(() => ({
    ...defaultPersonalInfo,
    ...data,
    fullName: buildFullName(
      data?.firstName ?? defaultPersonalInfo.firstName,
      data?.lastName ?? defaultPersonalInfo.lastName,
      data?.fullName ?? defaultPersonalInfo.fullName,
    ),
  }));

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [apiNotice, setApiNotice] = useState<string | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadProfile() {
      const saved = getSavedPersonalInfo();

      try {
        const result = await apiRequest<ProfileResponse>("/profile");

        if (!isMounted) return;

        const remote = result?.profile;

        if (!remote) return;

        const firstName = remote.first_name ?? saved.firstName ?? "";
        const lastName = remote.last_name ?? saved.lastName ?? "";
        const avatarUrl = remote.avatar_url ?? null;

        // Đồng bộ avatar từ server cho header.
        if (avatarUrl) {
          localStorage.setItem("profileAvatar", avatarUrl);
        } else {
          localStorage.removeItem("profileAvatar");
        }

        window.dispatchEvent(new Event("profile-avatar-updated"));

        setProfileData((prev) => ({
          ...prev,
          firstName,
          lastName,
          fullName: buildFullName(
            firstName,
            lastName,
            prev.fullName,
          ),
          email: remote.email ?? saved.email ?? prev.email,
          phone: remote.phone ?? saved.phone ?? prev.phone,
          bio: remote.bio ?? saved.bio ?? prev.bio,

          // Sửa lỗi TypeScript: luôn giữ avatarUrl là string.
          avatarUrl: avatarUrl || prev.avatarUrl,

          role: remote.role ?? prev.role,
          age: remote.age ?? prev.age,
          gender: remote.gender ?? prev.gender,
          height:
            remote.height === null || remote.height === undefined
              ? prev.height
              : Number(remote.height),
          weight:
            remote.weight === null || remote.weight === undefined
              ? prev.weight
              : Number(remote.weight),
          activityLevel: remote.activity_level
            ? normalizeActivityLevel(remote.activity_level)
            : prev.activityLevel,
          medicalConditions:
            remote.medical_conditions ?? prev.medicalConditions,
          allergies: remote.allergies ?? prev.allergies,
        }));

        setApiNotice(null);
      } catch (error) {
        console.error("Không thể tải hồ sơ từ Backend:", error);

        if (isMounted) {
          setApiNotice(
            "Đang hiển thị dữ liệu cục bộ (chưa kết nối được API).",
          );
        }
      }
    }

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleSave(updated: PersonalInfo) {
    try {
      const normalizedUpdated: PersonalInfo = {
        ...updated,
        fullName: buildFullName(
          updated.firstName,
          updated.lastName,
          updated.fullName,
        ),
      };

      await apiRequest("/profile", {
        method: "POST",
        body: JSON.stringify({
          firstName: normalizedUpdated.firstName,
          lastName: normalizedUpdated.lastName,
          email: normalizedUpdated.email,
          phone: normalizedUpdated.phone,
          bio: normalizedUpdated.bio,
          avatarUrl: normalizedUpdated.avatarUrl || null,
          age:
            normalizedUpdated.age === ""
              ? null
              : normalizedUpdated.age,
          gender: normalizedUpdated.gender || null,
          height:
            normalizedUpdated.height === ""
              ? null
              : normalizedUpdated.height,
          weight:
            normalizedUpdated.weight === ""
              ? null
              : normalizedUpdated.weight,
          activityLevel: normalizedUpdated.activityLevel || null,
          medicalConditions: normalizedUpdated.medicalConditions.filter(
            (item) => item.trim() !== "",
          ),
          allergies: normalizedUpdated.allergies.filter(
            (item) => item.trim() !== "",
          ),
        }),
      });

      const personalInfo: SavedPersonalInfo = {
        firstName: normalizedUpdated.firstName,
        lastName: normalizedUpdated.lastName,
        email: normalizedUpdated.email,
        phone: normalizedUpdated.phone,
        bio: normalizedUpdated.bio,
      };

      const storageKey = `${STORAGE_PREFIX}${normalizedUpdated.email || "default"}`;

      localStorage.setItem(
        storageKey,
        JSON.stringify(personalInfo),
      );

      // Đồng bộ avatar cho header.
      if (normalizedUpdated.avatarUrl) {
        localStorage.setItem(
          "profileAvatar",
          normalizedUpdated.avatarUrl,
        );
      } else {
        localStorage.removeItem("profileAvatar");
      }

      window.dispatchEvent(new Event("profile-avatar-updated"));

      const nutritionGoals = calculateNutritionGoals(normalizedUpdated);
      let goalsSaved = false;

      if (nutritionGoals) {
        try {
          await apiRequest("/goals", {
            method: "POST",
            body: JSON.stringify(nutritionGoals),
          });

          goalsSaved = true;
        } catch (error) {
          console.error("Lỗi cập nhật mục tiêu:", error);
        }
      }

      setProfileData(normalizedUpdated);
      setApiNotice(null);
      setIsDialogOpen(false);

      window.alert(
        goalsSaved
          ? "Đã lưu hồ sơ và cập nhật mục tiêu dinh dưỡng thành công!"
          : "Đã lưu hồ sơ thành công. Mục tiêu dinh dưỡng chưa được cập nhật.",
      );
    } catch (error) {
      console.error("Lỗi lưu hồ sơ:", error);

      window.alert(
        error instanceof Error
          ? error.message
          : "Không thể lưu thông tin hồ sơ.",
      );
    }
  }

  const initialLetter =
    profileData.firstName?.trim()?.[0]?.toUpperCase() ||
    profileData.fullName?.trim()?.[0]?.toUpperCase() ||
    "U";

  const cleanConditions = profileData.medicalConditions.filter(
    (item) => item.trim() !== "",
  );

  const cleanAllergies = profileData.allergies.filter(
    (item) => item.trim() !== "",
  );

  const hasHealthInfo =
    profileData.age !== "" ||
    profileData.gender !== "" ||
    profileData.height !== "" ||
    profileData.weight !== "" ||
    profileData.activityLevel !== "" ||
    cleanConditions.length > 0 ||
    cleanAllergies.length > 0;

  return (
    <>
      <Card
        className={cn(
          "relative overflow-hidden border border-gray-200 p-5 sm:p-6 lg:p-7 dark:border-gray-700",
          className,
        )}
      >
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-base font-semibold text-gray-800 sm:text-lg dark:text-white/90">
            Thông tin cá nhân
          </h2>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setIsDialogOpen(true)}
            className="h-9 gap-2 px-3.5"
          >
            <PencilIcon className="size-4.5" />
            <span>Chỉnh sửa</span>
          </Button>
        </div>

        {apiNotice && (
          <p className="mt-3 rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            {apiNotice}
          </p>
        )}

        <div className="mt-4 flex items-center gap-4 sm:gap-6">
          <Avatar className="size-16 shrink-0 sm:size-20">
            <AvatarImage
              src={profileData.avatarUrl || "/images/user/default-avatar.svg"}
              alt={profileData.fullName || "Ảnh đại diện người dùng"}
            />

            <AvatarFallback className="bg-brand-400 text-xl font-medium text-white sm:text-2xl dark:bg-brand-400 dark:text-white">
              {initialLetter}
            </AvatarFallback>
          </Avatar>

          <div className="flex flex-col gap-1">
            <h3 className="text-base font-semibold text-gray-800 sm:text-lg dark:text-white/90">
              {profileData.fullName || "Người dùng"}
            </h3>

            <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 sm:text-sm dark:text-gray-400">
              <span>{profileData.role}</span>

              {profileData.location && (
                <>
                  <span className="inline-block h-3.5 w-px bg-gray-300 dark:bg-gray-700" />
                  <span>{profileData.location}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-6">
            <InfoField label="Họ" value={profileData.firstName} />
            <InfoField label="Email" value={profileData.email} />
          </div>

          <div className="flex flex-col gap-6">
            <InfoField label="Tên" value={profileData.lastName} />
            <InfoField label="Số điện thoại" value={profileData.phone} />
          </div>

          <div className="flex flex-col gap-6">
            <InfoField label="Giới thiệu" value={profileData.bio} />
          </div>

          <div className="flex flex-col gap-6">
            <SocialLinks socialLinks={profileData.socialLinks} />
          </div>
        </div>

        {hasHealthInfo && (
          <div className="mt-7 border-t border-gray-200 pt-6 dark:border-gray-700">
            <h3 className="mb-5 text-base font-semibold text-gray-800 dark:text-white/90">
              Thông tin sức khỏe
            </h3>

            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {profileData.age !== "" && (
                <InfoField
                  label="Tuổi"
                  value={String(profileData.age)}
                />
              )}

              {profileData.gender !== "" && (
                <InfoField
                  label="Giới tính"
                  value={
                    genderLabels[profileData.gender] ||
                    profileData.gender
                  }
                />
              )}

              {profileData.height !== "" && (
                <InfoField
                  label="Chiều cao"
                  value={`${profileData.height} cm`}
                />
              )}

              {profileData.weight !== "" && (
                <InfoField
                  label="Cân nặng"
                  value={`${profileData.weight} kg`}
                />
              )}

              {profileData.activityLevel !== "" && (
                <InfoField
                  label="Mức độ vận động"
                  value={
                    activityLabels[profileData.activityLevel] ||
                    profileData.activityLevel
                  }
                />
              )}

              {cleanConditions.length > 0 && (
                <InfoField
                  label="Bệnh lý / Tình trạng sức khỏe"
                  value={cleanConditions.join(", ")}
                />
              )}

              {cleanAllergies.length > 0 && (
                <InfoField
                  label="Dị ứng thực phẩm"
                  value={cleanAllergies.join(", ")}
                />
              )}
            </div>
          </div>
        )}
      </Card>

      <EditPersonalInfoDialog
        isOpen={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        initialData={profileData}
        onSave={handleSave}
      />
    </>
  );
}
