import { redirectToApiCard } from "../../redirect";

export async function GET(request, { params }) {
  const { id } = await params;
  return redirectToApiCard(request, `/post/${String(id).match(/^\d+/)?.[0] || 0}`);
}
