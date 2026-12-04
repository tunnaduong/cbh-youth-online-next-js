import WrappedClient from "./WrappedClient";
import { enhanceMetadataWithURLs, getOgImageURL, OG_IMAGE_SIZE } from "@/utils/seo";

const TITLE = "CBH Wrapped 2026 - Nhìn lại một năm cùng Chuyên Biên Hòa";
const DESCRIPTION =
  "Khám phá hành trình 2026 của bạn trên diễn đàn học sinh Chuyên Biên Hòa: số tin nhắn đã gửi, lượt tương tác, bình luận, bài viết nhiều lượt xem nhất và hơn thế nữa.";

export const metadata = enhanceMetadataWithURLs(
  {
    title: `${TITLE} | Diễn đàn học sinh Chuyên Biên Hòa`,
    description: DESCRIPTION,
    keywords:
      "CBH Wrapped 2026, wrapped chuyên biên hòa, tổng kết 2026, diễn đàn học sinh chuyên biên hòa, CYO Wrapped",
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      type: "website",
      images: [
        {
          url: getOgImageURL("/page", {
            title: "CBH Wrapped 2026",
            description: DESCRIPTION,
            label: "CBH WRAPPED 2026 • chuyenbienhoa.com/wrapped",
          }),
          ...OG_IMAGE_SIZE,
          alt: TITLE,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: TITLE,
      description: DESCRIPTION,
      images: [
        getOgImageURL("/page", {
          title: "CBH Wrapped 2026",
          description: DESCRIPTION,
          label: "CBH WRAPPED 2026 • chuyenbienhoa.com/wrapped",
        }),
      ],
    },
  },
  "/wrapped"
);

export default function WrappedPage() {
  return <WrappedClient />;
}
