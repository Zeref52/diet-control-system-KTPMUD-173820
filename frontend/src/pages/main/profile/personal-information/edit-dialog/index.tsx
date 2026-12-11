
"use client";

import { useEffect } from "react";
import { useForm, type SubmitHandler } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";

import type { PersonalInfo } from "../types";

import PersonalDetailsFields from "./personal-details-fields";
import HealthInfoFields from "./health-info-fields";
import SocialLinksFields from "./social-links-fields";
import AvatarUploadSection from "./avatar-upload-section";

import {
  personalInfoSchema,
  type PersonalInfoFormData,
} from "./schema";

interface EditPersonalInfoDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  initialData: PersonalInfo;
  onSave: (data: PersonalInfo) => void | Promise<void>;
}

export default function EditPersonalInfoDialog({
  isOpen,
  onOpenChange,
  initialData,
  onSave,
}: EditPersonalInfoDialogProps) {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<PersonalInfoFormData>({
    resolver: zodResolver(personalInfoSchema),
    defaultValues: {
      firstName: initialData.firstName,
      lastName: initialData.lastName,
      email: initialData.email,
      phone: initialData.phone,
      bio: initialData.bio,
      age: initialData.age,
      gender: initialData.gender,
      height: initialData.height,
      weight: initialData.weight,
      activityLevel: initialData.activityLevel,
      medicalConditions: initialData.medicalConditions,
      allergies: initialData.allergies,
      facebook: initialData.socialLinks.facebook,
      x: initialData.socialLinks.x,
      linkedin: initialData.socialLinks.linkedin,
      instagram: initialData.socialLinks.instagram,
      avatarUrl: initialData.avatarUrl,
    },
    mode: "onTouched",
  });

  useEffect(() => {
    if (!isOpen) return;

    reset({
      firstName: initialData.firstName,
      lastName: initialData.lastName,
      email: initialData.email,
      phone: initialData.phone,
      bio: initialData.bio,
      age: initialData.age,
      gender: initialData.gender,
      height: initialData.height,
      weight: initialData.weight,
      activityLevel: initialData.activityLevel,
      medicalConditions: initialData.medicalConditions,
      allergies: initialData.allergies,
      facebook: initialData.socialLinks.facebook,
      x: initialData.socialLinks.x,
      linkedin: initialData.socialLinks.linkedin,
      instagram: initialData.socialLinks.instagram,
      avatarUrl: initialData.avatarUrl,
    });
  }, [isOpen, initialData, reset]);

  const onSubmit: SubmitHandler<PersonalInfoFormData> = async (
    formData,
  ) => {
    const firstName = formData.firstName.trim();
    const lastName = formData.lastName.trim();

    const updatedData: PersonalInfo = {
      ...initialData,

      firstName,
      lastName,
      fullName: `${firstName} ${lastName}`.trim(),

      email: formData.email.trim(),
      phone: formData.phone.trim(),
      bio: formData.bio.trim(),

      age: formData.age,
      gender: formData.gender,
      height: formData.height,
      weight: formData.weight,
      activityLevel: formData.activityLevel,

      medicalConditions: formData.medicalConditions,
      allergies: formData.allergies,

      avatarUrl: formData.avatarUrl,

      socialLinks: {
        facebook: formData.facebook.trim(),
        x: formData.x.trim(),
        linkedin: formData.linkedin.trim(),
        instagram: formData.instagram.trim(),
      },
    };

    await onSave(updatedData);
  };

  const currentAvatar = watch("avatarUrl");
  const currentFirstName = watch("firstName");
  const currentLastName = watch("lastName");

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-full overflow-hidden p-0 sm:max-w-2xl">
        <ScrollArea
          scrollbars="vertical"
          className="max-h-[90vh]"
        >
          <div className="p-6 sm:p-8">
            <DialogHeader className="gap-1 sm:gap-2">
              <DialogTitle className="text-xl font-semibold text-gray-800 sm:text-2xl dark:text-white/90">
                Chỉnh sửa thông tin cá nhân
              </DialogTitle>

              <DialogDescription className="text-sm text-gray-500 dark:text-gray-400">
                Cập nhật thông tin cá nhân và sức khỏe của bạn.
              </DialogDescription>
            </DialogHeader>

            <form
              onSubmit={handleSubmit(onSubmit)}
              className="mt-4 space-y-6"
              noValidate
            >
              {/* Ảnh đại diện */}
              <AvatarUploadSection
                previewAvatarUrl={
                  currentAvatar || initialData.avatarUrl
                }
                fullName={`${currentFirstName || ""} ${currentLastName || ""}`}
                fallbackLetter={
                  currentFirstName?.trim()?.[0]?.toUpperCase() || "U"
                }
                onAvatarChange={(url) =>
                  setValue("avatarUrl", url, {
                    shouldDirty: true,
                    shouldValidate: true,
                  })
                }
              />

              <PersonalDetailsFields
                register={register}
                errors={errors}
              />

              <HealthInfoFields
                register={register}
                errors={errors}
              />

              <SocialLinksFields
                register={register}
                errors={errors}
              />

              <div className="flex flex-col-reverse justify-end gap-3 pt-3 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                  disabled={isSubmitting}
                >
                  Đóng
                </Button>

                <Button
                  type="submit"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Đang lưu..." : "Lưu thay đổi"}
                </Button>
              </div>
            </form>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
