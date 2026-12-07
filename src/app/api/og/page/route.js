import { redirectToApiCard } from "../redirect";

export async function GET(request) {
  return redirectToApiCard(request, "/page");
}
