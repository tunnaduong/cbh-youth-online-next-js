import { redirectToApiCard } from "../../redirect";

export async function GET(request, { params }) {
  const { username } = await params;
  return redirectToApiCard(request, `/profile/${encodeURIComponent(username)}`);
}
