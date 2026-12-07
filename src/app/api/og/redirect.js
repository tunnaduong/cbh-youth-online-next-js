import { getOgImageURL } from "@/utils/seo";

/**
 * The share cards moved to the API (see getOgImageURL). These old addresses
 * stay as permanent redirects because Facebook, Zalo and others keep the
 * og:image URL they crawled.
 */
export function redirectToApiCard(request, path) {
  const query = Object.fromEntries(new URL(request.url).searchParams);
  const target = getOgImageURL(path, Object.keys(query).length ? query : undefined);
  return new Response(null, {
    status: 308,
    headers: {
      Location: target,
      "Cache-Control": "public, max-age=86400, s-maxage=604800",
    },
  });
}
