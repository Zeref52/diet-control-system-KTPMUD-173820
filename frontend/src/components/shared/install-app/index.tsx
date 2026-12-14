import { useEffect, useState } from "react";

type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "install-card-hidden";

let deferredPrompt: InstallPromptEvent | null = null;
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = e as InstallPromptEvent;
    window.dispatchEvent(new Event("install-available"));
  });
}

function isStandalone() {
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}

/**
 * Thẻ hướng dẫn cài DietCare lên màn hình chính điện thoại.
 * Android / Chrome: bấm nút là hiện hộp cài đặt của trình duyệt.
 * iPhone (Safari): hiện các bước Chia sẻ -> Thêm vào MH chính.
 */
export function InstallAppCard() {
  const [canPrompt, setCanPrompt] = useState(Boolean(deferredPrompt));
  const [showSteps, setShowSteps] = useState(false);
  const [hidden, setHidden] = useState(() => {
    try {
      return isStandalone() || localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return isStandalone();
    }
  });

  useEffect(() => {
    const onAvailable = () => setCanPrompt(true);
    window.addEventListener("install-available", onAvailable);
    return () => window.removeEventListener("install-available", onAvailable);
  }, []);

  if (hidden) return null;

  function hide() {
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      /* bỏ qua */
    }
    setHidden(true);
  }

  async function install() {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      deferredPrompt = null;
      setCanPrompt(false);
      if (choice.outcome === "accepted") setHidden(true);
      return;
    }
    setShowSteps(true);
  }

  const ios = isIos();

  return (
    <section className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-200">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-semibold">Cài DietCare lên điện thoại</p>
          <p className="text-xs opacity-80">Mở bằng một chạm từ màn hình chính, như một ứng dụng.</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={install}
            className="rounded-lg bg-blue-600 px-4 py-2 font-semibold text-white hover:bg-blue-700"
          >
            {canPrompt ? "Cài ngay" : "Xem cách cài"}
          </button>
          <button type="button" onClick={hide} className="rounded-lg px-3 py-2 opacity-70 hover:opacity-100">
            Ẩn
          </button>
        </div>
      </div>

      {showSteps && (
        <ol className="mt-3 list-decimal space-y-1 pl-5">
          {ios ? (
            <>
              <li>Mở trang này bằng <b>Safari</b>.</li>
              <li>Bấm nút <b>Chia sẻ</b> (ô vuông có mũi tên lên) ở thanh dưới.</li>
              <li>Chọn <b>Thêm vào MH chính</b>, rồi bấm <b>Thêm</b>.</li>
            </>
          ) : (
            <>
              <li>Mở trang này bằng <b>Chrome</b> trên điện thoại.</li>
              <li>Bấm nút <b>⋮</b> ở góc trên bên phải.</li>
              <li>Chọn <b>Thêm vào màn hình chính</b> (hoặc <b>Cài đặt ứng dụng</b>), rồi bấm <b>Thêm</b>.</li>
            </>
          )}
          <li>Biểu tượng DietCare xuất hiện trên màn hình chính, chạm vào để mở.</li>
        </ol>
      )}
    </section>
  );
}
