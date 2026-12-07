import type { OwnedCompanionCat } from "./cat-pool.ts";

export type CompanionLetterKind = "welcome" | "reunion" | "promotion" | "wax_seal" | "cafe_guest";

export type CompanionLetter = {
  id: string;
  kind: CompanionLetterKind;
  tag: string;
  title: string;
  body: string;
  fromCatId: string;
  fromCatName: string;
  date: string;
  unread: boolean;
  giftFish: number;
  giftClaimed: boolean;
};

export const MAX_COMPANION_LETTERS = 30;

function isValidLetterKind(val: unknown): val is CompanionLetterKind {
  return (
    val === "welcome" ||
    val === "reunion" ||
    val === "promotion" ||
    val === "wax_seal" ||
    val === "cafe_guest"
  );
}

export function normalizeCompanionLetters(raw: unknown): CompanionLetter[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: CompanionLetter[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === "string" ? obj.id.trim().slice(0, 80) : "";
    if (!id || seen.has(id)) continue;
    seen.add(id);

    const title = typeof obj.title === "string" && obj.title.trim() ? obj.title.trim().slice(0, 80) : "小猫来信";
    const body = typeof obj.body === "string" ? obj.body.slice(0, 1200) : "";
    const tag = typeof obj.tag === "string" && obj.tag.trim() ? obj.tag.trim().slice(0, 24) : "伴读来信";
    const fromCatId = typeof obj.fromCatId === "string" ? obj.fromCatId : "";
    const fromCatName =
      typeof obj.fromCatName === "string" && obj.fromCatName.trim()
        ? obj.fromCatName.trim().slice(0, 32)
        : "伴读小猫";
    const date = typeof obj.date === "string" && obj.date.trim() ? obj.date.trim().slice(0, 40) : "";
    const giftNum = Math.floor(Number(obj.giftFish));
    const giftFish = Number.isFinite(giftNum) && giftNum > 0 ? Math.min(100, giftNum) : 0;

    out.push({
      id,
      kind: isValidLetterKind(obj.kind) ? obj.kind : "welcome",
      tag,
      title,
      body,
      fromCatId,
      fromCatName,
      date,
      unread: Boolean(obj.unread),
      giftFish,
      giftClaimed: Boolean(obj.giftClaimed) || giftFish === 0,
    });

    if (out.length >= MAX_COMPANION_LETTERS) break;
  }

  return out;
}

export function buildWelcomeLetter(
  cat: Pick<OwnedCompanionCat, "id" | "templateCode" | "name">,
  today: string,
): CompanionLetter {
  return {
    id: `welcome_${cat.templateCode}`,
    kind: "welcome",
    tag: "初遇伴读信",
    title: "主银！窝已安顿好软垫，随时陪泥写字~",
    body: `最喜欢滴主银：\n\n偶今天把书房阳光最暖滴那块地毯巡逻了一遍！\n以后泥每天来写日记、或者喂窝小鱼饼，偶都会悄悄把好感度攒进心里；等攒满啦，还能去图鉴里给窝装裱晋升成闪闪发亮滴鎏金卡哦！\n\n随信按爪印送泥一点小鱼干，别忘啦常回来看看窝~`,
    fromCatId: cat.id,
    fromCatName: cat.name,
    date: `${today} · 伴读书房`,
    unread: true,
    giftFish: 10,
    giftClaimed: false,
  };
}

export function buildReunionLetter(
  cat: Pick<OwnedCompanionCat, "id" | "name">,
  today: string,
  daysAway: number,
): CompanionLetter {
  return {
    id: `reunion_${today}`,
    kind: "reunion",
    tag: "久别重逢信",
    title: "主银好久没来，窝把阳光替泥留着啦！",
    body: `好久不见滴主银：\n\n虽然这 ${daysAway} 天泥忙得没空翻日记本，但窝一点也没生闷气哦！\n窗台上的阳光每天都准时落在地毯上，窝每天替泥把坐垫晒得暖烘烘滴。\n\n累了就回来歇一会儿，不用勉强写长长滴段落，写一句“今天平安”窝就很开心啦~`,
    fromCatId: cat.id,
    fromCatName: cat.name,
    date: `${today} · 窗边软垫`,
    unread: true,
    giftFish: 15,
    giftClaimed: false,
  };
}

export function buildPromotionLetter(
  cat: Pick<OwnedCompanionCat, "id" | "name">,
  nextTierLabel: string,
  isWaxSeal: boolean,
  today: string,
): CompanionLetter {
  if (isWaxSeal) {
    return {
      id: `wax_seal_${cat.id}`,
      kind: "wax_seal",
      tag: "UR 传世火漆信",
      title: "主银！窝变成鎏金卡还盖上火漆章啦！",
      body: `最最喜欢滴主银：\n\n还记得偶刚拆出猫包时只是小小一张卡吗？靠着泥每天写日记、喂鱼饼、在书房里陪偶晒太阳，偶竟然一步步装裱晋升成了 24K 鎏金 UR，还盖上了暖红金边滴「🐾 知己火漆章」！\n\n以后不管多远滴日子，窝都会亮闪闪地陪在泥手边哦！`,
      fromCatId: cat.id,
      fromCatName: cat.name,
      date: `${today} · 匠人装裱台`,
      unread: true,
      giftFish: 25,
      giftClaimed: false,
    };
  }

  return {
    id: `promo_${cat.id}_${nextTierLabel.replace(/\s+/g, "")}`,
    kind: "promotion",
    tag: "装裱升阶信",
    title: `主银快看！窝晋升成「${nextTierLabel}」啦！`,
    body: `亲爱滴主银：\n\n刚刚在装裱台转了一圈，偶滴卡面变得更漂亮更闪亮啦！\n谢谢泥一直记得给窝喂小鱼饼、写日记陪偶长大。下一次去街角吧台当班，偶一定帮泥多攒好多小鱼干回来~`,
    fromCatId: cat.id,
    fromCatName: cat.name,
    date: `${today} · 匠人装裱台`,
    unread: true,
    giftFish: 10,
    giftClaimed: false,
  };
}

export function buildCafeMilestoneLetter(catName: string, today: string): CompanionLetter {
  return {
    id: "cafe_guest_milestone_3",
    kind: "cafe_guest",
    tag: "熟客留念信",
    title: "街角猫咖迎来第 3 位满意熟客啦！",
    body: `致贴心滴猫咖店长：\n\n这几天在街角小店喝到「${catName}」端来滴特调，真的被狠狠治愈到啦！\n虽然小猫写字总爱按出几个错别字，但奶泡拉花和点心温度都刚刚好。\n\n留下一小袋小鱼干放在玻璃罐旁，祝书房和猫咖每天都暖洋洋滴~`,
    fromCatId: "",
    fromCatName: catName,
    date: `${today} · 街角猫咖`,
    unread: true,
    giftFish: 12,
    giftClaimed: false,
  };
}

export function calendarDaysBetween(earlierDate: string | null, laterDate: string): number {
  if (!earlierDate || !/^\d{4}-\d{2}-\d{2}$/.test(earlierDate) || !/^\d{4}-\d{2}-\d{2}$/.test(laterDate)) {
    return 0;
  }
  const a = Date.parse(`${earlierDate}T00:00:00Z`);
  const b = Date.parse(`${laterDate}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 0;
  return Math.floor((b - a) / 86_400_000);
}
