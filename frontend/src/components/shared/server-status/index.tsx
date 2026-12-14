import { useEffect, useState } from "react";

/**
 * Thanh báo nhỏ khi máy chủ phản hồi chậm (thường là lần mở đầu tiên
 * sau một thời gian không ai dùng, máy chủ và CSDL cần vài giây để khởi động).
 */
export function ServerStatus() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const onSlow = (e: Event) => setSlow(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener("api-slow", onSlow);
    return () => window.removeEventListener("api-slow", onSlow);
  }, []);

  if (!slow) return null;

  return (
    <div
      role="status"
      className="fixed left-1/2 top-3 z-[100000] flex -translate-x-1/2 items-center gap-2 rounded-full bg-gray-900/90 px-4 py-2 text-sm text-white shadow-lg"
    >
      <span className="size-3 animate-spin rounded-full border-2 border-white/40 border-t-white" />
      Máy chủ đang khởi động, chờ vài giây...
    </div>
  );
}
