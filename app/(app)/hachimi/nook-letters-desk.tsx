"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { isMotionEnabled } from "@/components/moments/spring";
import { HACHIMI_STUDY_UI_COPY } from "@/lib/copy/hachimi";
import {
  CAT_CARD_POOL,
  type CafeState,
  type CompanionLetter,
  FLOORINGS,
  type NookRoomState,
  type OwnedCompanionCat,
  WALLPAPERS,
} from "@/lib/nook-catalog";
import styles from "./hachimi.module.css";
import {
  NookIcon,
  OdometerNumber,
  SwipeGiftVoucher,
  cleanCopy,
} from "./nook-moments";

export type NookLettersDeskProps = {
  initialLetterId?: string | null;
  today: string;
  stamps: number;
  fish: number;
  unopenedPacks: number;
  cats: readonly OwnedCompanionCat[];
  studyCatIds: readonly string[];
  cafeState: CafeState;
  roomState: NookRoomState;
  letters: readonly CompanionLetter[];
  claimingGift: boolean;
  onMarkRead: (letterId: string) => void;
  onClaimGift: (letterId: string) => void;
  onClose: () => void;
};

export function NookLettersDesk({
  initialLetterId,
  today,
  stamps,
  fish,
  unopenedPacks,
  cats,
  studyCatIds,
  cafeState,
  roomState,
  letters,
  claimingGift,
  onMarkRead,
  onClaimGift,
  onClose,
}: NookLettersDeskProps) {
  const wbCopy = HACHIMI_STUDY_UI_COPY.workbench;
  const postcardCopy = HACHIMI_STUDY_UI_COPY.postcardModal;

  const defaultSelectedId = useMemo(() => {
    if (initialLetterId && letters.some((l) => l.id === initialLetterId)) {
      return initialLetterId;
    }
    const firstUnread = letters.find((l) => l.unread || (!l.giftClaimed && l.giftFish > 0));
    return firstUnread?.id ?? letters[0]?.id ?? null;
  }, [initialLetterId, letters]);

  const [selectedId, setSelectedId] = useState<string | null>(defaultSelectedId);
  // Mobile single-pane NavigationStack ("list" -> tap envelope -> 3D tri-fold "reader", zero double scrollbars)
  const [mobileView, setMobileView] = useState<"list" | "reader">(
    initialLetterId ? "reader" : "list",
  );
  const [ledgerOpen, setLedgerOpen] = useState(letters.length === 0);
  const [closing, setClosing] = useState(false);

  const backdropRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const ringRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const selectedIdx = useMemo(() => {
    if (!selectedId) return 0;
    const found = letters.findIndex((l) => l.id === selectedId);
    return found >= 0 ? found : 0;
  }, [letters, selectedId]);

  const activeLetter = letters[selectedIdx] ?? null;

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    if (!isMotionEnabled()) {
      onCloseRef.current();
      return;
    }
    setClosing(true);
    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      onCloseRef.current();
    }, 160);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") requestClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [requestClose]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Sync Plan Picker sliding frame along the left envelope stack
  useEffect(() => {
    const sync = () => {
      const btn = itemRefs.current[selectedIdx];
      const ring = ringRef.current;
      if (!btn || !ring || letters.length === 0 || btn.offsetHeight === 0) return;
      ring.style.height = `${btn.offsetHeight}px`;
      ring.style.transform = `translateY(${btn.offsetTop}px)`;
      ring.style.opacity = "1";
    };
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, [letters.length, selectedIdx, mobileView]);

  const unreadCount = useMemo(
    () => letters.filter((l) => l.unread || (!l.giftClaimed && l.giftFish > 0)).length,
    [letters],
  );

  const wallName = WALLPAPERS[roomState.wallpaperId]?.name ?? "暖米灰泥素墙";
  const floorName = FLOORINGS[roomState.flooringId]?.name ?? "浅橡木斜拼地板";

  const studyCatNames = useMemo(
    () =>
      studyCatIds
        .map((id) => cats.find((c) => c.id === id)?.name)
        .filter((n): n is string => Boolean(n)),
    [cats, studyCatIds],
  );
  const barCatNames = useMemo(
    () =>
      cafeState.barSlots
        .map((id) => (id ? cats.find((c) => c.id === id)?.name : undefined))
        .filter((n): n is string => Boolean(n)),
    [cafeState.barSlots, cats],
  );

  function selectEnvelope(letter: CompanionLetter) {
    if (closingRef.current) return;
    setSelectedId(letter.id);
    setMobileView("reader");
    if (letter.unread) onMarkRead(letter.id);
    backdropRef.current?.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }

  return (
    <div
      ref={backdropRef}
      className={styles.deskBackdrop}
      data-closing={closing ? "true" : undefined}
      role="dialog"
      aria-modal="true"
      aria-label={cleanCopy(wbCopy.inbox.title)}
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className={styles.correspondenceDesk} data-mobile-view={mobileView}>
        {/* ==================== LEFT PANE: ENVELOPE STACK & FOLDABLE LEDGER ==================== */}
        <aside className={styles.deskSidebar} data-lit-card="">
          <header className={styles.deskSidebarHead}>
            <div className={styles.deskTitleGroup}>
              <span
                className={styles.deskBellWrap}
                data-ringing={unreadCount > 0 ? "true" : "false"}
              >
                <NookIcon name="bell" size={16} />
              </span>
              <div>
                <h2 className={styles.deskTitle}>{cleanCopy(wbCopy.inbox.title)}</h2>
                <div className={styles.deskSubtitle}>{wbCopy.inbox.meta}</div>
              </div>
            </div>
            <div className={styles.deskHeadRight}>
              <span className={styles.deskCountMono}>{letters.length} 封</span>
              <button
                type="button"
                className={styles.deskMobileCloseBtn}
                onClick={requestClose}
                aria-label={cleanCopy(postcardCopy.closeBtn)}
              >
                <NookIcon name="close" size={15} />
              </button>
            </div>
          </header>

          {letters.length === 0 ? (
            <div className={styles.deskEmptyStack}>
              <NookIcon name="letter" size={24} />
              <strong>{wbCopy.inbox.emptyTitle}</strong>
              <p>{wbCopy.inbox.emptyDesc}</p>
            </div>
          ) : (
            <div className={styles.deskEnvelopeList} role="listbox" aria-label="来信列表">
              <span ref={ringRef} className={styles.deskPlanRing} aria-hidden="true" />
              {letters.map((l, idx) => {
                const selected = idx === selectedIdx;
                const giftPending = !l.giftClaimed && l.giftFish > 0;
                return (
                  <button
                    key={l.id}
                    ref={(node) => {
                      itemRefs.current[idx] = node;
                    }}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    className={styles.deskEnvelopeBtn}
                    data-selected={selected ? "true" : "false"}
                    data-unread={l.unread ? "true" : "false"}
                    onClick={() => selectEnvelope(l)}
                  >
                    <div className={styles.deskEnvTop}>
                      <span className={styles.deskEnvSender}>
                        {l.unread ? (
                          <span className={styles.waxUnreadDot} aria-label="未读" />
                        ) : null}
                        <span>{l.fromCatName}</span>
                      </span>
                      <span className={styles.deskEnvDate}>{l.date}</span>
                    </div>
                    <div className={styles.deskEnvSubject}>{l.title}</div>
                    <div className={styles.deskEnvFoot}>
                      <span className={styles.deskEnvTag}>{l.tag}</span>
                      {l.giftFish > 0 ? (
                        <span
                          className={styles.deskEnvGift}
                          data-pending={giftPending ? "true" : "false"}
                        >
                          {giftPending ? `+${l.giftFish}` : wbCopy.inbox.giftClaimed}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {/* Collapsible Daily Ledger Slip (Bottom of Left Pane) */}
          <div className={styles.deskLedgerFolder} data-open={ledgerOpen ? "true" : "false"}>
            <button
              type="button"
              className={styles.deskLedgerToggle}
              aria-expanded={ledgerOpen}
              onClick={() => setLedgerOpen((prev) => !prev)}
            >
              <span>{wbCopy.inbox.formatDailySupplyTitle(today)}</span>
              <NookIcon
                name="chevronRight"
                size={14}
                className={styles.deskLedgerChevron}
              />
            </button>

            <div className={styles.deskLedgerCollapse} aria-hidden={!ledgerOpen}>
              <div className={styles.deskLedgerCollapseInner}>
                <div className={styles.deskLedgerBody}>
                  <div className={styles.deskLedgerOdoGrid}>
                    <div className={styles.deskOdoCell}>
                      <OdometerNumber value={stamps} className={styles.deskOdoNum} />
                      <span>印章</span>
                    </div>
                    <div className={styles.deskOdoCell}>
                      <OdometerNumber value={fish} className={styles.deskOdoNum} />
                      <span>鱼干</span>
                    </div>
                    <div className={styles.deskOdoCell}>
                      <OdometerNumber value={unopenedPacks} className={styles.deskOdoNum} />
                      <span>卡包</span>
                    </div>
                    <div className={styles.deskOdoCell}>
                      <span className={styles.deskOdoStatic}>
                        {cats.length}/{CAT_CARD_POOL.length}
                      </span>
                      <span>图鉴</span>
                    </div>
                  </div>

                  <div className={styles.deskLedgerMeta}>
                    <div>
                      <strong>{wbCopy.inbox.roomSummaryTitle}：</strong>
                      书房{" "}
                      {studyCatNames.length > 0
                        ? studyCatNames.join(" · ")
                        : wbCopy.inbox.roomSummaryEmptyCats}
                      {" · "}吧台{" "}
                      {barCatNames.length > 0
                        ? barCatNames.join(" · ")
                        : wbCopy.inbox.roomSummaryEmptyCats}
                    </div>
                    <div>
                      {wallName} · {floorName}（已摆 {roomState.placed.length} 件）
                      {wbCopy.inbox.roomSummaryFootnote}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* ==================== RIGHT PANE: 3D TRI-FOLD ORIGAMI STATIONERY SHEET ==================== */}
        <section className={styles.deskReaderPane} data-lit-card="">
          <div className={styles.deskReaderTopBar}>
            <button
              type="button"
              className={styles.deskMobileBackBtn}
              onClick={() => setMobileView("list")}
            >
              <NookIcon name="chevronLeft" size={15} />
              <span>返回信匣</span>
            </button>

            <span className={styles.deskReaderKicker}>CORRESPONDENCE · 伴读手札原件</span>

            <button
              type="button"
              className={styles.bookCloseBtn}
              onClick={requestClose}
              aria-label={cleanCopy(postcardCopy.closeBtn)}
            >
              <NookIcon name="close" size={14} />
              <span>{cleanCopy(postcardCopy.closeBtn)}</span>
            </button>
          </div>

          {activeLetter ? (
            <article key={activeLetter.id} className={styles.letterTriFoldStage}>
              {/* Fold 1: Top Postal Stamp & Overlapping Postmark Panel */}
              <div className={`${styles.letterFoldPanel} ${styles.letterFoldTop}`}>
                <div className={styles.postcardAirStripe} aria-hidden="true" />
                <header className={styles.deskSheetHeader}>
                  <div className={styles.postcardHeadingCol}>
                    <div className={styles.postcardTag}>{activeLetter.tag}</div>
                    <h3 className={styles.postcardTitle}>{activeLetter.title}</h3>
                    <div className={styles.postcardDate}>{activeLetter.date}</div>
                  </div>

                  <div className={styles.postcardStampCluster} aria-hidden="true">
                    <div className={styles.postcardPostmark}>
                      <span className={styles.postmarkTop}>HACHIMI</span>
                      <span className={styles.postmarkDate}>{activeLetter.date.slice(5)}</span>
                      <span className={styles.postmarkSub}>书房邮戳</span>
                    </div>
                    <div className={styles.postcardStamp}>
                      <NookIcon name="stamp" size={18} />
                      <span>{postcardCopy.stampLabel}</span>
                    </div>
                  </div>
                </header>
              </div>

              {/* Fold 2: Creased Ruled Calligraphy Body Panel */}
              <div className={`${styles.letterFoldPanel} ${styles.letterFoldMid}`}>
                <span className={styles.letterCreaseLine} aria-hidden="true" />
                <div className={styles.deskSheetBody}>{activeLetter.body}</div>
              </div>

              {/* Fold 3: Signature & Tear-Off Perforated Voucher Panel */}
              <footer className={`${styles.letterFoldPanel} ${styles.letterFoldBot}`}>
                <span className={styles.letterCreaseLine} aria-hidden="true" />
                <div className={styles.deskSheetFooter}>
                  <div className={styles.deskSignLine}>
                    <span className={styles.deskWaxSealMark} aria-hidden="true">
                      <NookIcon name="seal" size={15} />
                    </span>
                    <span>{cleanCopy(postcardCopy.formatSignLine(activeLetter.fromCatName))}</span>
                  </div>

                  {activeLetter.giftFish > 0 ? (
                    <div className={styles.deskVoucherRow}>
                      <SwipeGiftVoucher
                        claimed={activeLetter.giftClaimed}
                        busy={claimingGift}
                        claimLabel={postcardCopy.formatClaimBtn(activeLetter.giftFish)}
                        claimedLabel={postcardCopy.claimedBtn}
                        busyLabel={postcardCopy.claimingBtn}
                        onConfirm={() => onClaimGift(activeLetter.id)}
                      />
                    </div>
                  ) : null}
                </div>
              </footer>
            </article>
          ) : (
            <div className={styles.deskReaderEmpty}>
              <div className={styles.deskReaderEmptyInner}>
                <NookIcon name="letter" size={28} />
                <h3>{wbCopy.inbox.emptyTitle}</h3>
                <p>{wbCopy.inbox.emptyDesc}</p>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
