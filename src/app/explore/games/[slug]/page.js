import GamePlayClient from "./GamePlayClient";
import { getServer } from "@/utils/serverFetch";
import { enhanceMetadataWithURLs } from "@/utils/seo";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  let game = null;
  try {
    // serverFetch, not the axios client in Api.js (kept axios out of the
    // Worker's server bundle). Public data: cached for 5 minutes.
    game = await getServer(`/v1.0/games/${encodeURIComponent(slug)}`, {
      revalidate: 300,
    });
  } catch {
    // fall through to generic metadata below
  }

  return enhanceMetadataWithURLs(
    {
      title: game
        ? `${game.name} - Chơi game trên Diễn đàn học sinh Chuyên Biên Hòa`
        : "Game - Diễn đàn học sinh Chuyên Biên Hòa",
      description: game?.description || "Chơi game trực tiếp trên web.",
      openGraph: {
        title: game?.name || "Game",
        description: game?.description || "Chơi game trực tiếp trên web.",
        images: [game?.image_url || "/images/cyo_thumbnail.png"],
        type: "website",
      },
    },
    `/explore/games/${slug}`
  );
}

export default async function GamePlayPage({ params }) {
  const { slug } = await params;
  return <GamePlayClient slug={slug} />;
}
