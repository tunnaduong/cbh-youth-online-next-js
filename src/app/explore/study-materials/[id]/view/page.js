import ViewMaterialClient from "./ViewMaterialClient";
import { getServer } from "@/utils/serverFetch";

export async function generateMetadata({ params }) {
  const { id } = await params;
  try {
    // serverFetch, not the axios client in Api.js: importing Api.js here
    // pulled axios and every client endpoint into the Worker's server bundle.
    const material = await getServer(
      `/v1.0/study-materials/${encodeURIComponent(id)}`
    );
    return {
      title: `Đang xem: ${material.title} | CBH Youth Online`,
      description: material.description,
    };
  } catch (error) {
    return {
      title: "Xem tài liệu | CBH Youth Online",
    };
  }
}

export default async function page({ params }) {
  const { id } = await params;
  return <ViewMaterialClient materialId={id} />;
}
