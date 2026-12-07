/**
 * Centralized copywriting dictionary for `/hachimi` Study Nook, Cat Binder, and Typo Letters.
 *
 * Exclusive territory for the `diary-copy` (`feat/wave1-copy`) track:
 * edit strings here without touching `.tsx` UI layout files or `lib/nook/sprite-manifest.ts`.
 * Keep this file free of `@/` path aliases so Node `--experimental-strip-types` unit tests
 * can import it directly.
 */

export const NOOK_DEFAULTS_COPY = {
  defaultWallNoteText: "10.14 · 初闻桂花香",
  previewCatName: "糯米",
  previewCatNatureLabel: "书房试住小猫",
} as const;

export const NOOK_SURFACE_COPY = {
  wallpapers: {
    wall_plaster: {
      name: "暖米灰泥素墙",
      desc: "温柔纸本肌理，留白最耐看",
    },
    wall_sage: {
      name: "鼠尾草藤纹竖墙",
      desc: "淡雅手绘植物细纹墙纸",
    },
  },
  floorings: {
    floor_oak: {
      name: "浅橡木斜拼地板",
      desc: "温润日光感长条木板",
    },
    floor_walnut: {
      name: "暖胡桃复古地板",
      desc: "沉淀书房味的深胡桃木",
    },
  },
} as const;

export const NOOK_ITEM_COPY = {
  win_arch: {
    name: "拱顶静谧木窗",
    tag: "窗光照亮书房，移动窗户光斑跟着走",
  },
  shelf_wall: {
    name: "墙挂原木隔板",
    tag: "墙上可摆 2 件小物",
  },
  lamp_sconce: {
    name: "黄铜百褶小壁灯",
    tag: "点击可开关暖黄壁灯",
  },
  wall_note: {
    name: "墙面日记纪念便签",
    tag: "把想记住的某一天贴在墙上",
  },
  rug_kilim: {
    name: "赤陶几何编织毯",
    tag: "圈出暖烘烘的阅读区，家具可压在上面",
  },
  rug_sage: {
    name: "鼠尾草暖格纹毯",
    tag: "森林与亚麻色调格纹毯",
  },
  bookcase: {
    name: "拱顶独立原木书柜",
    tag: "带弧形拱顶的三层书柜",
  },
  armchair: {
    name: "鼠尾草亚麻扶手椅",
    tag: "软软的阅读单人沙发",
  },
  desk_oak: {
    name: "原木双抽写作小桌",
    tag: "桌面支持同时叠放 2 件小物",
  },
  side_table: {
    name: "圆润日记边桌",
    tag: "放手账本或小台灯刚刚好",
  },
  cat_tower: {
    name: "剑麻双层猫爬架",
    tag: "猫树瞭望台 + 小木屋",
  },
  cat_cushion: {
    name: "藤编云朵猫软垫",
    tag: "摆在哪儿猫就在哪儿打盹",
  },
  cardboard_box: {
    name: "藏猫瓦楞纸箱",
    tag: "有神秘吸引力的纸箱角落",
  },
  vermilion_diary: {
    name: "摊开朱红手账本",
    tag: "放边桌或书桌上，一隅日记记忆",
  },
  potted_plant: {
    name: "赤陶镜面草盆栽",
    tag: "生机盎然的小绿植",
  },
  ceramic_bowl: {
    name: "青花小鱼陶瓷碗",
    tag: "点击即可添小鱼干喂小猫",
  },
  yarn_ball: {
    name: "茜草红毛线球",
    tag: "摊在地毯边最有生活感",
  },
  lamp_desk: {
    name: "黄铜百褶小台灯",
    tag: "放上桌，夜晚点亮一圈暖光",
  },
} as const;

export const NOOK_CATEGORY_LABELS = {
  all: "全部",
  surfaces: "🎨 墙面地板",
  wall: "🪟 墙挂与便签",
  rug: "🧶 编织地毯",
  furniture: "🪑 房间大件",
  small: "🐾 桌面与小物",
  shop: "🐟 家具铺",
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
    0: "棉纸压纹装裱 + 解锁专属昵称改名",
    1: "拉丝星芒烫银装裱 + 菱格冰晶蚀刻",
    2: "全息彩虹光栅装裱 + 七彩折射视差",
    3: "24K 浮雕鎏金装裱 + 双层碎金星砂",
    4: "加盖立体朱砂金边「🐾 知己火漆章」与纪念来信",
    5: "已臻传世满阶 · 永久佩戴知己火漆章",
  },
  templates: {
    journal_mianmian: {
      defaultName: "棉棉",
      natureLabel: "探头小书童",
      favoriteFood: "热牛奶泡芙",
      quote: "“总爱从精装日记本后探出半颗白绒脑袋，替你守住朱红书签。”",
    },
    pixel_mantou: {
      defaultName: "馒头",
      natureLabel: "暖桌小面团",
      favoriteFood: "热腾腾奶黄包",
      quote: "“像刚出笼的白面团一样趴在桌角，陪你把琐碎日常慢慢写完。”",
    },
    collage_zhituan: {
      defaultName: "纸团",
      natureLabel: "牛皮纸信使",
      favoriteFood: "烤小银鱼",
      quote: "“由旧信封与手撕便签拼成的小猫，耳朵里总藏着温柔的回音。”",
    },
    journal_nuomi: {
      defaultName: "糯米",
      natureLabel: "粘人伴读猫",
      favoriteFood: "烤小鱼饼",
      quote: "“写到第三行时，它会悄悄把下巴搁在你的手腕旁。”",
    },
    pixel_youtiao: {
      defaultName: "油条",
      natureLabel: "脆皮像素橘",
      favoriteFood: "芝麻酥鱼干",
      quote: "“刚出锅般暖烘烘的 8-bit 橘纹小猫，爱在橡木地板上踩出清脆脚步声。”",
    },
    journal_guihua: {
      defaultName: "桂花",
      natureLabel: "月光晒背猫",
      favoriteFood: "桂花冻干",
      quote: "“银月落在拱窗台，它的胡须与尾尖也镀上一层细细铂银。”",
    },
    pixel_zhishi: {
      defaultName: "芝士块",
      natureLabel: "桌面跑酷王",
      favoriteFood: "木天蓼棒",
      quote: "“从 16-bit 银色掌机里跳出来的三花猫，踩地板会发出清亮电子轻响。”",
    },
    pixel_meiqiu: {
      defaultName: "小煤球",
      natureLabel: "深夜守夜员",
      favoriteFood: "金枪鱼罐头",
      quote: "“黑夜模式亮起时，它的一双像素金瞳像两盏小小星灯。”",
    },
    collage_yunduo: {
      defaultName: "云朵",
      natureLabel: "纸箱收藏家",
      favoriteFood: "脆脆小鱼干",
      quote: "“带着手撕和纸白边的奶牛猫，走路自带轻盈的纸页沙沙声。”",
    },
    collage_hupo: {
      defaultName: "金箔琥珀",
      natureLabel: "镇宅灵感猫仙",
      favoriteFood: "特选三文鱼",
      quote: "“浮雕金箔皇冠与朱砂领结之间，藏着一整年温柔落笔的灵感。”",
    },
  },
} as const;

export const LETTER_TEMPLATES_COPY = {
  fallbacks: {
    title: "小猫来信",
    tag: "伴读来信",
    sender: "伴读小猫",
  },
  welcome: {
    tag: "初遇伴读信",
    title: "主银！窝已安顿好软垫，随时陪泥写字~",
    body: "最喜欢滴主银：\n\n偶今天把书房阳光最暖滴那块地毯巡逻了一遍！\n以后泥每天来写日记、或者喂窝小鱼饼，偶都会悄悄把好感度攒进心里；等攒满啦，还能去图鉴里给窝装裱晋升成闪闪发亮滴鎏金卡哦！\n\n随信按爪印送泥一点小鱼干，别忘啦常回来看看窝~",
    locationSuffix: "伴读书房",
  },
  reunion: {
    tag: "久别重逢信",
    title: "主银好久没来，窝把阳光替泥留着啦！",
    formatBody: (daysAway: number) =>
      `好久不见滴主银：\n\n虽然这 ${daysAway} 天泥忙得没空翻日记本，但窝一点也没生闷气哦！\n窗台上的阳光每天都准时落在地毯上，窝每天替泥把坐垫晒得暖烘烘滴。\n\n累了就回来歇一会儿，不用勉强写长长滴段落，写一句“今天平安”窝就很开心啦~`,
    locationSuffix: "窗边软垫",
  },
  waxSeal: {
    tag: "UR 传世火漆信",
    title: "主银！窝变成鎏金卡还盖上火漆章啦！",
    body: "最最喜欢滴主银：\n\n还记得偶刚拆出猫包时只是小小一张卡吗？靠着泥每天写日记、喂鱼饼、在书房里陪偶晒太阳，偶竟然一步步装裱晋升成了 24K 鎏金 UR，还盖上了暖红金边滴「🐾 知己火漆章」！\n\n以后不管多远滴日子，窝都会亮闪闪地陪在泥手边哦！",
    locationSuffix: "匠人装裱台",
  },
  promotion: {
    tag: "装裱升阶信",
    formatTitle: (nextTierLabel: string) => `主银快看！窝晋升成「${nextTierLabel}」啦！`,
    body: "亲爱滴主银：\n\n刚刚在装裱台转了一圈，偶滴卡面变得更漂亮更闪亮啦！\n谢谢泥一直记得给窝喂小鱼饼、写日记陪偶长大。下一次去街角吧台当班，偶一定帮泥多攒好多小鱼干回来~",
    locationSuffix: "匠人装裱台",
  },
  cafeMilestone: {
    tag: "熟客留念信",
    title: "街角猫咖迎来第 3 位满意熟客啦！",
    formatBody: (catName: string) =>
      `致贴心滴猫咖店长：\n\n这几天在街角小店喝到「${catName}」端来滴特调，真的被狠狠治愈到啦！\n虽然小猫写字总爱按出几个错别字，但奶泡拉花和点心温度都刚刚好。\n\n留下一小袋小鱼干放在玻璃罐旁，祝书房和猫咖每天都暖洋洋滴~`,
    locationSuffix: "街角猫咖",
  },
} as const;

export const HACHIMI_STUDY_UI_COPY = {
  hud: {
    writeDiaryLink: "← 写日记",
    formatCheckinBanner: (today: string) => `✓ 今日（${today}）伴读补给到账：+1 🐾 印章 · +10 🐟 小鱼干`,
    checkinAutoHide: "即将自动收起",
    stampsTitle: "猫猫印章",
    fishTitle: "小鱼干",
    packsTitle: "未拆猫咪卡包（前往猫包与猫册查看）",
    exchangeAriaLabel: "兑换小鱼干（1 枚猫猫印章换 10 条小鱼干）",
    exchangeDialogLabel: "印章兑换小鱼干",
    exchangeTitle: "1 🐾 印章 → 10 🐟 小鱼干",
    exchangeDesc: "单向兑换，小鱼干可用于在家具铺解锁新墙纸、地板与猫窝家具。",
    exchangeCancel: "取消",
    exchangeConfirm: "确认兑换",
    exchangeBusy: "兑换中...",
    exchangeInsufficient: "印章不足",
    exchangeSuccessToast: "已用 1 🐾 兑换 +10 🐟 小鱼干",
    exchangeSandboxToast: "🧪 沙盒：已用 1 🐾 兑换 +10 🐟 小鱼干（不写库）",
    exchangeNetworkError: "网络异常，请重试兑换。",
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
        `封存着一只书房伴读小猫的收藏猫卡。写日记或每日来坐坐攒满 ${stampCost} 枚印章，就能再拆一包。`,
      formatStampGoal: (stampCost: number) => `${stampCost} 🐾 印章兑 1 包`,
      artworkReadyTitle: "拆开哈基米伴读猫包",
      artworkLockedTitle: "印章攒满 7 枚即可兑一包",
      artworkAriaLabel: "点击猫包拆开伴读猫包",
      pullingBtn: "准备猫包…",
      formatPullFreeBtn: (count: number) => `🎁 拆开猫包 (×${count})`,
      emptyPackBtn: "🎁 暂无待拆猫包",
      formatPullStampsBtn: (stampCost: number) => `${stampCost} 🐾 兑一包`,
    },
    binder: {
      title: "猫咪图鉴 · N→UR 晋升",
      lockedName: "待结缘猫卡",
      formatLockedSub: (natureLabel: string) => `拆开盲袋解锁 · ${natureLabel}`,
      locStudy: "🏡 书房",
      locCafe: "☕ 吧台",
      locRest: "🛋️ 休息",
      bondReady: "✨ 可晋升！",
      bondMaxed: "🐾 传世满阶",
      bondLabel: "💛 好感",
      promoteReadyBtn: "✨晋升",
      promoteBtn: "晋升",
      inStudyBtn: "✓书房",
      toStudyBtn: "去书房",
      inCafeBtn: "✓吧台",
      toCafeBtn: "上吧台",
    },
    decorBar: {
      finishArrange: "✓ 完成微调",
      startArrange: "✨ 开启网格拖拽",
      presetRead: "阅读角",
      presetStudy: "写作角",
      clearRoom: "清空",
      statusSaving: "同步中…",
      statusSaved: "已保存",
      statusError: "同步异常",
      formatPlacedCount: (count: number) => `已摆 ${count} 件`,
    },
    inbox: {
      title: "📮 猫爪错别字来信匣",
      meta: "初遇 · 重逢 · 装裱火漆信",
      emptyTitle: "信箱暂时空空的",
      emptyDesc: "拆开猫包结缘第一只伴读小猫后，它会按着小爪印给你寄来第一封问候明信片，随信还附赠小鱼干哦。",
      giftClaimed: "已收赠礼",
      formatGiftFish: (fish: number) => `🎁 附赠 +${fish} 🐟`,
      formatDailySupplyTitle: (today: string) => `今日伴读补给 · ${today}`,
      roomSummaryTitle: "当前书房与街角猫咖",
      roomSummaryEmptyCats: "暂空",
      roomSummaryFootnote: "（猫咖只赚小鱼干，好感专注书房陪伴）。",
    },
  },
  stage: {
    sectionAriaLabel: "手账风书房小窝画布区",
    svgAriaLabel: "可布置手绘斜角剖面小屋",
    emptyStudyMsg: "☕ 小猫们去街角吧台当班啦",
    emptyStudyBtn: "去吧台看看",
    zoomAriaLabel: "镜头缩放切换",
    zoomCloseup: "近景",
    zoomOverview: "全景",
    arrangeDone: "✓ 完成",
    arrangeStart: "✨ 布置",
    savingHint: "正在保存书房布置…",
    arrangingHint: "拖拽家具微调位置 · 小猫会自动让路",
    catStatusPreviewSuffix: "试住陪伴中",
    catStatusEmptyStudy: "书房暂时安静 · 小猫去猫咖当班啦",
    catStatusPurring: "眯眼打呼噜中",
    catPoses: {
      sleep: "趴垫小憩中",
      eat: "低头吃鱼饼",
      play: "追羽毛逗猫棒",
      walk: "巡视书房中",
      sit: "窗光陪伴中",
    },
    feedPreviewBtn: "🐟 喂鱼饼 (试住)",
    feedEmptyBtn: "🐟 喂鱼饼",
    feedBusyBtn: "投喂中…",
    feedTooltip: "每日限喂 3 次，间隔 4 小时，给书房所有小猫增加好感度",
    teaserBtn: "🪶 逗猫",
    catCardBtn: "🃏 猫卡",
    openPackBtn: "🎁 拆包",
    inspectorLayers: {
      wall: "墙面装饰",
      rug: "编织地毯",
      surface: "桌面叠放",
      floor: "地面家具",
    },
    lampTurnOn: "开灯",
    lampTurnOff: "关灯",
    flipBtn: "↔ 朝向",
    stashBtn: "📥 收回",
    wallNotePlaceholder: "记一句想挂在墙上的话…",
    wallNoteAriaLabel: "墙面日记便签内容",
    wallNoteSaveBtn: "更新便签",
  },
  tray: {
    asideAriaLabel: "家具与装修收纳盒",
    wallBadge: "墙纸",
    floorBadge: "地板",
    activeWallBtn: "当前墙纸",
    applyWallBtn: "应用墙纸",
    activeFloorBtn: "当前地板",
    applyFloorBtn: "应用地板",
    buyingBtn: "购买中...",
    formatBuyBtn: (price: number) => `🐟 ${price} 购买`,
    itemBadges: {
      stackable: "可上桌",
      wall: "墙面",
      rug: "地毯",
      floor: "地面",
    },
    placedSelectBtn: "已摆 · 选中",
    stashBtn: "收回",
    quickPlaceBtn: "拖放 · 点击摆",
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
