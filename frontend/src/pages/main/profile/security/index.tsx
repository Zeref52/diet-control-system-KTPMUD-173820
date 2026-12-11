"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { PencilIcon } from "@/icons";
import { cn } from "@/utils";
import { useState } from "react";
import ChangePasswordModal from "./change-password-modal";
import SecurityItem from "./security-item";
import type { ChangePasswordFormData, SecurityProps } from "./types";

export default function SecuritySection({
  className,
  onPasswordChange,
}: SecurityProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  const handlePasswordSubmit = (data: ChangePasswordFormData) => {
    onPasswordChange?.(data);
  };

  return (
    <>
      <Card
        className={cn(
          "rounded-2xl border border-gray-200 bg-white p-5 lg:p-6 dark:border-gray-700 dark:bg-white/3",
          className,
        )}
      >
        <h4 className="text-lg font-semibold text-gray-800 dark:text-white/90">
          Bảo mật
        </h4>

        <div className="mt-1">
          <SecurityItem
            title="Đổi mật khẩu"
            description="Cập nhật mật khẩu để bảo vệ tài khoản của bạn."
            action={
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsModalOpen(true)}
                className="gap-2"
              >
                <PencilIcon className="size-5" />
                <span>Đổi mật khẩu</span>
              </Button>
            }
          />
        </div>
      </Card>

      <ChangePasswordModal
        isOpen={isModalOpen}
        onOpenChange={setIsModalOpen}
        onSubmitSuccess={handlePasswordSubmit}
      />
    </>
  );
}