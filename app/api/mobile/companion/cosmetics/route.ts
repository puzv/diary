import {
  type UpdateMobileCosmeticsAction,
  runUpdateMobileCosmetics,
} from "@/lib/actions/companion/mobile-ops";
import type { MobileAccessorySlot } from "@/lib/nook/mobile-cosmetics";
import { mobileJson, parseJsonBody, requireMobileUser } from "@/lib/mobile-api";

function parseUpdateAction(data: Record<string, unknown>): UpdateMobileCosmeticsAction | null {
  const action = data.action;
  if (action === "set_auto_match_ur") {
    if (typeof data.autoMatchUr !== "boolean") return null;
    return { action, autoMatchUr: data.autoMatchUr };
  }
  if (action === "select_scene") {
    if (typeof data.sceneId !== "string" || data.sceneId.length === 0) return null;
    return { action, sceneId: data.sceneId };
  }
  if (action === "reset_cat_loadout") {
    if (typeof data.catId !== "string" || data.catId.length === 0) return null;
    return { action, catId: data.catId };
  }
  if (action === "equip_accessory") {
    const slot = data.slot;
    if (
      typeof data.catId !== "string" ||
      data.catId.length === 0 ||
      (slot !== "neck" && slot !== "head" && slot !== "aura") ||
      typeof data.accessoryId !== "string" ||
      data.accessoryId.length === 0
    ) {
      return null;
    }
    return {
      action,
      catId: data.catId,
      slot: slot as MobileAccessorySlot,
      accessoryId: data.accessoryId,
    };
  }
  return null;
}

export async function PATCH(request: Request) {
  const auth = await requireMobileUser();
  if (!auth.ok) return auth.response;

  const body = await parseJsonBody<Record<string, unknown>>(request);
  if (!body.ok) return body.response;

  const parsed = parseUpdateAction(body.data);
  if (!parsed) {
    return mobileJson({ ok: false, message: "装扮参数无效，请重试。" }, 400);
  }

  try {
    const result = await runUpdateMobileCosmetics(auth.user.id, parsed);
    return mobileJson(result, result.ok ? 200 : 400);
  } catch {
    return mobileJson({ ok: false, message: "服务暂时不可用，请稍后重试。" }, 500);
  }
}
