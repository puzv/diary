import { getHachimiBootstrap } from "@/lib/companion-data";
import { mobileJson, requireMobileUser } from "@/lib/mobile-api";
import { CAT_PROMOTION_TIERS, getStudyFeedAvailability } from "@/lib/nook-catalog";
import {
  buildMobileCatCatalog,
  resolveMobileActiveCatId,
} from "@/lib/nook/mobile-helpers";

export async function GET() {
  const auth = await requireMobileUser();
  if (!auth.ok) return auth.response;

  try {
    const summary = await getHachimiBootstrap(auth.user.id);
    const activeCatId = resolveMobileActiveCatId(
      summary.cats,
      summary.mobileFeaturedCatId,
      summary.roamingCatId,
    );
    const feedAvailability = getStudyFeedAvailability(
      summary.studyFeedState,
      summary.today,
      summary.serverNowMs,
    );

    return mobileJson({
      ok: true,
      summary: {
        stamps: summary.stamps,
        fish: summary.fish,
        unopenedPacks: summary.unopenedPacks,
        newlyCheckedIn: summary.newlyCheckedIn,
        today: summary.today,
        serverNowMs: summary.serverNowMs,
        activeCatId,
        mobileCosmetics: summary.mobileCosmetics,
        studyFeedState: summary.studyFeedState,
        feedAvailability,
        letters: summary.letters,
        cats: summary.cats,
      },
      catalog: buildMobileCatCatalog(),
      promotionTiers: CAT_PROMOTION_TIERS,
    });
  } catch {
    return mobileJson({ ok: false, message: "服务暂时不可用，请稍后重试。" }, 500);
  }
}
