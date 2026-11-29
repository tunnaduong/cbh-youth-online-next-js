import HomeLayout from "@/layouts/HomeLayout";
import ConfessionClient from "./ConfessionClient";
import { enhanceMetadataWithURLs, getOgImageURL, OG_IMAGE_SIZE } from "@/utils/seo";

const TITLE = "CBH Confession - Gửi tâm sự ẩn danh lên Fanpage";
const DESCRIPTION =
  "Gửi confession hoàn toàn ẩn danh để được duyệt và đăng tải lên fanpage CBH Youth Online trên Facebook.";

export const metadata = enhanceMetadataWithURLs(
  {
    title: `${TITLE} | Diễn đàn học sinh Chuyên Biên Hòa`,
    description: DESCRIPTION,
    keywords:
      "confession, CBH confession, cfs chuyên biên hòa, gửi confession, CBH Youth Online, facebook confession",
    openGraph: {
      title: TITLE,
      description: DESCRIPTION,
      type: "website",
      images: [
        {
          url: getOgImageURL("/page", {
            title: "CBH Confession",
            description: DESCRIPTION,
            label: "Ẩn danh 100% • #CBHCFS",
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
          title: "CBH Confession",
          description: DESCRIPTION,
          label: "Ẩn danh 100% • #CBHCFS",
        }),
      ],
    },
  },
  "/confession"
);

export default function ConfessionPage() {
  return (
    <HomeLayout activeNav="confession" activeBar="confession" showRightSidebar={false}>
      <ConfessionClient />
    </HomeLayout>
  );
}
