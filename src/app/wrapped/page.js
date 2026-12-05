import WrappedClient from "./WrappedClient";
import { enhanceMetadataWithURLs, getOgImageURL, OG_IMAGE_SIZE } from "@/utils/seo";
import { getWrappedYear } from "@/utils/wrappedSeason";

export async function generateMetadata({ searchParams }) {
  const resolved = await searchParams;
  const parsedYear = Number(resolved?.year);
  const year = Number.isFinite(parsedYear) && parsedYear >= 2024 ? parsedYear : getWrappedYear();
  const title = `CBH Wrapped ${year} - Nhìn lại một năm cùng Chuyên Biên Hòa`;
  const description = `Khám phá hành trình ${year} của bạn trên diễn đàn học sinh Chuyên Biên Hòa: số tin nhắn đã gửi, lượt tương tác, bình luận, bài viết nhiều lượt xem nhất và hơn thế nữa.`;

  return enhanceMetadataWithURLs(
    {
      title: `${title} | Diễn đàn học sinh Chuyên Biên Hòa`,
      description,
      keywords: `CBH Wrapped ${year}, wrapped chuyên biên hòa, tổng kết ${year}, diễn đàn học sinh chuyên biên hòa, CYO Wrapped`,
      openGraph: {
        title,
        description,
        type: "website",
        images: [
          {
            url: getOgImageURL("/page", {
              title: `CBH Wrapped ${year}`,
              description,
              label: `CBH WRAPPED ${year} • cbh.onl/wrapped`,
            }),
            ...OG_IMAGE_SIZE,
            alt: title,
          },
        ],
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [
          getOgImageURL("/page", {
            title: `CBH Wrapped ${year}`,
            description,
            label: `CBH WRAPPED ${year} • cbh.onl/wrapped`,
          }),
        ],
      },
    },
    "/wrapped"
  );
}

export default function WrappedPage() {
  return <WrappedClient />;
}
