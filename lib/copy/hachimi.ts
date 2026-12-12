/**
 * Centralized copywriting dictionary for `/hachimi` Study Nook, Cat Binder, and Typo Letters.
 *
 * Exclusive territory for the `diary-copy` (`feat/wave1-copy`) track:
 * edit strings here without touching `.tsx` UI layout files or `lib/nook/sprite-manifest.ts`.
 * Keep this file free of `@/` path aliases so Node `--experimental-strip-types` unit tests
 * can import it directly.
 */

export const NOOK_DEFAULTS_COPY = {
  defaultWallNoteText: "留一盏小灯，把今天慢慢写完",
  previewCatName: "糯米",
  previewCatNatureLabel: "窗边试住小猫",
} as const;

export const NOOK_SURFACE_COPY = {
  wallpapers: {
    wall_plaster: {
      name: "暖米灰泥素墙",
      desc: "微糙如旧棉纸，替光影留出安静余白",
    },
    wall_sage: {
      name: "鼠尾草藤纹墙",
      desc: "淡青枝叶攀在墙角，像夹进书页的干花",
    },
  },
  floorings: {
    floor_oak: {
      name: "浅橡木斜拼木板",
      desc: "温润浅色木纹，接住午后斜落的日光",
    },
    floor_walnut: {
      name: "深胡桃复古木板",
      desc: "沉静深木色泽，踩上去有旧书斋的余温",
    },
  },
} as const;

export const NOOK_ITEM_COPY = {
  win_arch: {
    name: "拱顶静谧木窗",
    tag: "昼引晴光夜纳月，把四季框成一幅淡彩",
  },
  shelf_wall: {
    name: "原木墙挂隔板",
    tag: "悬在半墙的一横木色，收拢零星日常",
  },
  lamp_sconce: {
    name: "黄铜百褶壁灯",
    tag: "暮色漫上墙角时，晕开一团琥珀暖意",
  },
  wall_note: {
    name: "手撕纪念便签",
    tag: "用一枚胶带，留住某天忽然闪过的心绪",
  },
  rug_kilim: {
    name: "赤陶几何编织毯",
    tag: "粗纺棉线织就暖意，接住赤脚与猫步",
  },
  rug_sage: {
    name: "鼠尾草亚麻格毯",
    tag: "像把雨后草木的气息，平铺在木地板上",
  },
  bookcase: {
    name: "拱顶原木书柜",
    tag: "旧书脊高高低低，替长夜守着纸墨香",
  },
  armchair: {
    name: "鼠尾草亚麻单椅",
    tag: "微陷的宽厚靠背，适合捧一册旧记发呆",
  },
  desk_oak: {
    name: "双抽原木写字桌",
    tag: "木纹里浸着墨香，摊开今夜想说的话",
  },
  side_table: {
    name: "圆角原木小边桌",
    tag: "守在座椅手边，安放睡前最后一杯温水",
  },
  cat_tower: {
    name: "剑麻双层猫爬架",
    tag: "麻绳缠着抓痕，是小猫眺望窗景的高台",
  },
  cat_cushion: {
    name: "藤编云朵猫软垫",
    tag: "软芯蓬松微陷，藏着晒过太阳的绒毛香",
  },
  cardboard_box: {
    name: "折角瓦楞旧纸箱",
    tag: "还没来得及拆封，先长出了一只小猫",
  },
  vermilion_diary: {
    name: "摊开朱红手账本",
    tag: "朱红书签垂在页间，静候未干的墨迹",
  },
  potted_plant: {
    name: "赤陶镜面草盆栽",
    tag: "圆叶向着窗光微倾，替书房添一抹呼吸",
  },
  ceramic_bowl: {
    name: "青花鱼纹小瓷碗",
    tag: "温润白釉绘着游鱼，碗底总被舔得发亮",
  },
  yarn_ball: {
    name: "茜草红毛线团",
    tag: "松散滚在地毯边，拖出一截慵懒午后",
  },
  lamp_desk: {
    name: "黄铜百褶小台灯",
    tag: "低垂的暖黄灯罩，只照亮笔尖方寸之地",
  },
  ceiling_pendant: {
    name: "暖光草编吊灯",
    tag: "垂落屋顶的一盏暖灯，夜里把整间书房烘得松软",
  },
  ceiling_ivy: {
    name: "垂吊绿萝花篮",
    tag: "麻绳吊起一篮青翠藤蔓，微风过处轻轻晃动",
  },
  ceiling_garland: {
    name: "手账星星串灯",
    tag: "缀满暖黄纸星与细灯珠，给屋顶添一弯小星河",
  },
  ceiling_mobile: {
    name: "纸鹤木珠风铃",
    tag: "手折朱红与棉白纸鹤悬于木环，随气流悠悠打转",
  },
} as const;

export const NOOK_CATEGORY_LABELS = {
  all: "全部",
  surfaces: "🎨 墙面地板",
  ceiling: "✨ 天花板",
  wall: "🪟 墙挂与便签",
  rug: "🧶 编织地毯",
  furniture: "🪑 书房大件",
  small: "🐾 案头小物",
  shop: "🐟 家具小铺",
} as const;

export const CAT_BINDER_COPY = {
  styleLabels: {
    journal: "手账淡彩",
    pixel: "复古像素",
    collage: "手作剪纸",
  },
  craftLabels: {
    linen: "N · 素笺",
    paper: "R · 压纹",
    silver: "SR · 烫银",
    holo: "SSR · 全息",
    gold: "UR · 鎏金",
  },
  waxSealCraftLabel: "UR · 传世火漆",
  promotionTierDescs: {
    0: "换裱温润棉纸压纹卡面，并解锁小猫专属昵称提笔改名",
    1: "换裱拉丝星芒烫银卡面，边缘浮现细密冰晶暗纹",
    2: "换裱全息流光卡面，随指尖倾侧折射微光虹彩",
    3: "换裱浮雕鎏金典藏卡面，层叠散落细碎星砂金芒",
    4: "加盖立体朱砂金边「🐾 知己火漆章」，并寄出满阶纪念书信",
    5: "已臻传世满阶 · 永久钤印朱砂知己火漆章",
  },
  templates: {
    journal_mianmian: {
      defaultName: "棉棉",
      natureLabel: "怯生好奇",
      favoriteFood: "温牛奶泡芙",
      quote: "“总爱从硬壳日记本后探出半颗白绒脑袋，替你压住那枚朱红书签。”",
    },
    pixel_mantou: {
      defaultName: "馒头",
      natureLabel: "温吞恋暖",
      favoriteFood: "流心奶黄包",
      quote: "“揣着爪子团在微热的桌角，像一枚方方正正的白面团，陪你把碎事写完。”",
    },
    collage_zhituan: {
      defaultName: "纸团",
      natureLabel: "安静善听",
      favoriteFood: "炭烤小银鱼",
      quote: "“由旧信封与手撕便签拼贴而成，折起的耳朵里，总藏着纸页翻动的回音。”",
    },
    journal_nuomi: {
      defaultName: "糯米",
      natureLabel: "粘人爱蹭",
      favoriteFood: "焦香小鱼饼",
      quote: "“每次写到第三行，它就会迈着软步凑过来，把毛茸茸的下巴搁在你手腕旁。”",
    },
    pixel_youtiao: {
      defaultName: "油条",
      natureLabel: "爽朗贪吃",
      favoriteFood: "芝麻酥鱼干",
      quote: "“带着刚出炉般的暖橘像素颗粒，总在浅橡木地板上踩出轻快细碎的节拍。”",
    },
    journal_guihua: {
      defaultName: "桂花",
      natureLabel: "慵懒向阳",
      favoriteFood: "桂花蜜冻干",
      quote: "“月色斜过拱窗台时，它的胡须与尾尖也会跟着镀上一层薄薄的清辉。”",
    },
    pixel_zhishi: {
      defaultName: "芝士",
      natureLabel: "机灵好动",
      favoriteFood: "海盐芝士粒",
      quote: "“像从旧掌机屏幕里跃出的三花小猫，巡视书桌时会留下几声清亮的电子轻音。”",
    },
    pixel_meiqiu: {
      defaultName: "煤球",
      natureLabel: "沉静守夜",
      favoriteFood: "木鱼花罐头",
      quote: "“深夜拧暗房灯后，它便端坐在墨色阴影里，一双金瞳像两盏不灭的小星灯。”",
    },
    collage_yunduo: {
      defaultName: "云朵",
      natureLabel: "自在爱藏",
      favoriteFood: "酥脆小鱼干",
      quote: "“黑白斑纹边缘留着和纸手撕的毛边，钻进旧纸箱时，自带一阵轻柔的沙沙声。”",
    },
    collage_hupo: {
      defaultName: "琥珀",
      natureLabel: "从容笃定",
      favoriteFood: "炙烤三文鱼",
      quote: "“金箔纸冠与朱砂领结拼就的小小身影，静卧案头时，仿佛替整本手账镇住了浮躁。”",
    },
  },
} as const;

export const LETTER_TEMPLATES_COPY = {
  fallbacks: {
    title: "书房小猫来信",
    tag: "伴读来信",
    sender: "伴读小猫",
  },
  welcome: {
    tag: "初遇伴读信",
    title: "软垫已经踩热了，随时陪你落笔",
    body: "致写字的人：\n\n今天我把书房里光线最暖的那块地毯巡罗了一遍，找好了离书桌最近的位置。\n\n以后你坐下来写日计，或者往瓷碗里添几块鱼饼，我都会把这份心意悄悄收好。等日子攒得够厚，还能在猫册里替我重新装表卡面。\n\n信纸角按了爪印，顺便夹了几条小鱼干做见面礼，常回来看看我。",
    locationSuffix: "伴读书房",
  },
  reunion: {
    tag: "久别重逢信",
    title: "这阵子不在，窗边的阳光替你留着",
    formatBody: (daysAway: number) =>
      `致留灯的人：\n\n好九不见。这 ${daysAway} 天你大概在外面奔波，没空翻开日计本，我一点也没有见怪。\n\n窗台上的太羊每天还是准时落在地毯上，我已经替你把常坐的垫子晒得松软暖和。\n\n累了就回来坐一会儿，不用勉强写很长，只记一句“今天平安”也很好。`,
    locationSuffix: "窗边软垫",
  },
  waxSeal: {
    tag: "传世火漆信",
    title: "鎏金卡面盖上红火漆了，想第一个告诉你",
    body: "致最珍重的人：\n\n还记得刚从猫包探出头时，我只是一张薄薄的素尖小卡。靠着你一页页写下日计、在灯下陪我消磨时光，如今我也换上了浮雕鎏金装帧，盖上了那枚朱砂金边的「🐾 知己火漆章」。\n\n火漆刚按下去时还带着一点温热，像你平时摸我耳朵的温度。\n\n以后不管翻过多少本册子，我都会长长九九地守在你手边。",
    locationSuffix: "匠人装裱台",
  },
  promotion: {
    tag: "装裱升阶信",
    formatTitle: (nextTierLabel: string) => `换上「${nextTierLabel}」新衬纸了，寄给你看`,
    body: "致写字的人：\n\n刚刚在装表台换上了新衬纸，迎着台灯晃一晃，卡面比从前更温润发亮了。\n\n谢谢你总记得添鱼饼、写日计，耐心地陪我一页页长大。\n\n下次派我去街角吧台当斑，我也替你多攒些小鱼干带回书房。",
    locationSuffix: "匠人装裱台",
  },
  cafeMilestone: {
    tag: "熟客留念信",
    title: "街角吧台迎来第 3 位熟客，替你收好了谢礼",
    formatBody: (catName: string) =>
      `致留灯的人：\n\n街角小店刚挂上打洋木牌，趁着咖啡机还温热，给你写这张明信片。\n\n今天店里迎来了第 3 位满意的熟客。客人临走前在纸杯垫上留了话，夸「${catName}」端特调很稳当，奶泡拉发和点心温度都刚刚好。\n\n客人还在玻离罐旁留了一小袋小鱼干做谢礼，我一并按上爪印寄回书房给你！`,
    locationSuffix: "街角猫咖",
  },
} as const;

export const HACHIMI_STUDY_UI_COPY = {
  hud: {
    writeDiaryLink: "← 写日记",
    formatCheckinBanner: (today: string) => `✓ 今日（${today}）伴读补给已到账：+1 🐾 印章 · +10 🐟 小鱼干`,
    checkinAutoHide: "片刻后收起",
    stampsTitle: "猫猫印章",
    fishTitle: "小鱼干",
    packsTitle: "待拆伴读猫包（前往猫包与猫册查看）",
    exchangeAriaLabel: "用印章兑换小鱼干（1 枚猫猫印章换 10 条小鱼干）",
    exchangeDialogLabel: "印章兑换小鱼干",
    exchangeTitle: "1 🐾 印章 → 10 🐟 小鱼干",
    exchangeDesc: "单向兑换。小鱼干可在家具小铺添置墙纸、木地板与书房器物，也可用于喂鱼饼与卡面装裱。",
    exchangeCancel: "取消",
    exchangeConfirm: "确认兑换",
    exchangeBusy: "兑换中…",
    exchangeInsufficient: "印章不足",
    exchangeSuccessToast: "已用 1 🐾 兑换 +10 🐟 小鱼干",
    exchangeSandboxToast: "🧪 沙盒：已用 1 🐾 兑换 +10 🐟 小鱼干（不写库）",
    exchangeNetworkError: "网络波动，请稍后再试。",
  },
  workbench: {
    sectionAriaLabel: "哈基米伴读工作台",
    tabsAriaLabel: "伴读工作台切换",
    tabPacks: "🃏 猫包与猫册",
    tabDecorStudy: "🛋️ 家具与小铺",
    tabLetters: "📮 手记与来信",
    packHero: {
      title: "哈基米伴读猫包",
      formatCountBadge: (count: number) => `🎁 待拆 × ${count}`,
      formatDesc: (stampCost: number) =>
        `封存着一张书房伴读猫卡。平日写日记或回书房坐坐，攒满 ${stampCost} 枚印章即可再兑一包。`,
      formatStampGoal: (stampCost: number) => `${stampCost} 🐾 印章兑 1 包`,
      artworkReadyTitle: "拆开哈基米伴读猫包",
      artworkLockedTitle: "攒满 7 枚印章即可兑换一包",
      artworkAriaLabel: "点击拆开伴读猫包",
      pullingBtn: "准备猫包…",
      formatPullFreeBtn: (count: number) => `🎁 拆开猫包 (×${count})`,
      emptyPackBtn: "🎁 暂无待拆猫包",
      formatPullStampsBtn: (stampCost: number) => `${stampCost} 🐾 兑一包`,
    },
    binder: {
      title: "伴读猫册 · 匠心装裱",
      lockedName: "待结缘小猫",
      formatLockedSub: (natureLabel: string) => `拆包结缘 · 性情${natureLabel}`,
      locStudy: "🏡 书房",
      locCafe: "☕ 吧台",
      locRest: "🛋️ 小憩",
      bondReady: "✨ 可装裱",
      bondMaxed: "🐾 传世满阶",
      bondLabel: "💛 好感",
      promoteReadyBtn: "✨装裱",
      promoteBtn: "装裱",
      inStudyBtn: "✓书房",
      toStudyBtn: "去书房",
      inCafeBtn: "✓吧台",
      toCafeBtn: "去吧台",
    },
    decorBar: {
      finishArrange: "✓ 收拾妥当",
      startArrange: "✨ 整理陈设",
      presetRead: "阅读角",
      presetStudy: "写作角",
      clearRoom: "清空",
      statusSaving: "保存中…",
      statusSaved: "已保存",
      statusError: "保存异常",
      formatPlacedCount: (count: number) => `已摆 ${count} 件`,
    },
    inbox: {
      title: "📮 猫爪错别字来信匣",
      meta: "初遇 · 重逢 · 装裱火漆信",
      emptyTitle: "信匣里还空着",
      emptyDesc: "拆开猫包结缘第一只伴读小猫后，它会蘸着印泥给你寄来第一张问候明信片，信封里还会夹着几条小鱼干。",
      giftClaimed: "已收心意",
      formatGiftFish: (fish: number) => `🎁 随信 +${fish} 🐟`,
      formatDailySupplyTitle: (today: string) => `今日伴读补给 · ${today}`,
      roomSummaryTitle: "书房陈设与猫咖近况",
      roomSummaryEmptyCats: "暂空",
      roomSummaryFootnote: "（街角吧台仅攒小鱼干，好感留给书房日常相伴）。",
    },
  },
  stage: {
    sectionAriaLabel: "手账风伴读书房画布区",
    svgAriaLabel: "可布置斜角手绘伴读书房",
    emptyStudyMsg: "☕ 小猫们都去街角吧台当班了",
    emptyStudyBtn: "去吧台看看",
    zoomAriaLabel: "镜头远近切换",
    zoomCloseup: "近景",
    zoomOverview: "全景",
    arrangeDone: "✓ 完成",
    arrangeStart: "✨ 布置",
    savingHint: "正在记下书房陈设…",
    arrangingHint: "拖动器物微调位置 · 小猫会轻巧让路",
    catStatusPreviewSuffix: "窗边试住中",
    catStatusEmptyStudy: "书房静悄悄 · 小猫在街角吧台当班",
    catStatusPurring: "眯眼轻声呼噜",
    catPoses: {
      sleep: "蜷在垫上打盹",
      eat: "低头细嚼鱼饼",
      play: "扑向绒羽逗猫棒",
      walk: "慢步巡看书房",
      groom: "舔爪细细理毛",
      stretch: "舒展身子伸懒腰",
      sit: "沐着窗光伴读",
    },
    feedPreviewBtn: "🐟 喂鱼饼 (试住)",
    feedEmptyBtn: "🐟 喂鱼饼",
    feedBusyBtn: "添食中…",
    feedTooltip: "每日可喂 3 次（间隔 4 小时），为书房内所有小猫增加好感",
    teaserBtn: "🪶 逗猫",
    catCardBtn: "🃏 猫卡",
    openPackBtn: "🎁 拆包",
    inspectorLayers: {
      ceiling: "天花板挂饰",
      wall: "墙面陈设",
      rug: "编织地毯",
      surface: "案头叠放",
      floor: "地面家具",
    },
    lampTurnOn: "点灯",
    lampTurnOff: "熄灯",
    flipBtn: "↔ 朝向",
    stashBtn: "📥 收起",
    wallNotePlaceholder: "写一句想贴在墙上的日常…",
    wallNoteAriaLabel: "墙面手撕便签内容",
    wallNoteSaveBtn: "贴好便签",
  },
  tray: {
    asideAriaLabel: "书房家具与墙地收纳匣",
    wallBadge: "墙纸",
    floorBadge: "地板",
    activeWallBtn: "当前墙纸",
    applyWallBtn: "换上墙纸",
    activeFloorBtn: "当前地板",
    applyFloorBtn: "换上地板",
    buyingBtn: "添置中…",
    formatBuyBtn: (price: number) => `🐟 ${price} 添置`,
    itemBadges: {
      stackable: "可上桌",
      ceiling: "天花板",
      wall: "墙面",
      rug: "地毯",
      floor: "地面",
    },
    placedSelectBtn: "已摆 · 选中",
    stashBtn: "收起",
    quickPlaceBtn: "点击摆放",
  },
  postcardModal: {
    dialogAriaLabel: "猫爪错别字明信片",
    closeBtn: "✕ 收好明信片",
    stampLabel: "哈基米邮",
    formatSignLine: (catName: string) => `🐾 ${catName} 按爪印寄出`,
    claimedBtn: "✓ 已收下随信小鱼干",
    claimingBtn: "领取中…",
    formatClaimBtn: (giftFish: number) => `🎁 收下随信 +${giftFish} 🐟`,
  },
} as const;
