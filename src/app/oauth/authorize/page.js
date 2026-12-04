import { Suspense } from "react";
import AuthorizeClient from "./AuthorizeClient";

export const metadata = {
  title: "Cấp quyền kết nối | CBH Youth Online",
  description: "Xác nhận cấp quyền cho ứng dụng MCP kết nối với tài khoản CBH Youth Online của bạn.",
  robots: { index: false, follow: false },
};

export default function OAuthAuthorizePage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center px-4 py-10">
          <p className="text-sm text-gray-500 dark:text-neutral-400">Đang tải...</p>
        </div>
      }
    >
      <AuthorizeClient />
    </Suspense>
  );
}
