import { getCurrentSessionUser } from "@/lib/auth";
import { isNotebookId } from "@/lib/notebook-data";
import { getPrisma } from "@/lib/prisma";

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: RouteContext) {
  const user = await getCurrentSessionUser();
  if (!user) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { id } = await context.params;
  if (!isNotebookId(id)) {
    return new Response("Not Found", { status: 404 });
  }

  const photo = await getPrisma().entryPhoto.findFirst({
    where: { id, ownerId: user.id },
    select: { mimeType: true, data: true },
  });
  if (!photo) {
    return new Response("Not Found", { status: 404 });
  }

  return new Response(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mimeType,
      "Cache-Control": "private, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
