"use client";

import { useEffect, useState } from "react";
import { ChevronDown, Trophy } from "lucide-react";
import { useLanguage } from "./language-provider";
import styles from "./leaderboard.module.css";

type Entry = { ad: string; ms: number };

const COLLAPSED_COUNT = 5;
const EXPANDED_COUNT = 10;

function formatTime(ms: number) {
  const pad = (value: number, length: number) => String(value).padStart(length, "0");
  return `${pad(Math.floor(ms / 60000), 2)}:${pad(Math.floor(ms / 1000) % 60, 2)}.${pad(ms % 1000, 3)}`;
}

async function loadEntries(): Promise<Entry[]> {
  const response = await fetch("/api/skorlar", { cache: "no-store" });
  if (!response.ok) throw new Error(`Skorlar alınamadı: ${response.status}`);
  const { liste } = (await response.json()) as { liste: Entry[] };
  return liste;
}

export function Leaderboard() {
  const { translate } = useLanguage();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = () => {
      loadEntries().then(
        (list) => {
          if (!active) return;
          setEntries(list);
          setFailed(false);
        },
        () => {
          if (active) setFailed(true);
        },
      );
    };
    refresh();
    window.addEventListener("pageshow", refresh); // oyundan geri dönünce yenile
    return () => {
      active = false;
      window.removeEventListener("pageshow", refresh);
    };
  }, []);

  const visible = entries?.slice(0, expanded ? EXPANDED_COUNT : COLLAPSED_COUNT) ?? [];
  const emptyRows = Math.max(0, COLLAPSED_COUNT - visible.length);
  const canExpand = (entries?.length ?? 0) > COLLAPSED_COUNT;
  const note = failed && !entries
    ? translate("Süreler şu an alınamıyor", "Times are unavailable right now")
    : entries?.length === 0
      ? translate("İlk süreyi sen yap", "Set the first time")
      : null;

  return (
    <div
      className={`race-control-board ${styles.board} ${canExpand ? styles.clickable : ""}`}
      onClick={canExpand ? () => setExpanded((value) => !value) : undefined}
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <h3 className="flex items-center gap-3 text-[10px] font-bold uppercase tracking-[.24em] text-white/55">
          <Trophy size={15} className="text-burgundy" /> {translate("En hızlı turlar", "Fastest laps")}
        </h3>
        {note && <span className="text-[11px] text-white/55">{note}</span>}
        {canExpand && (
          <button type="button" aria-expanded={expanded} className={styles.toggle}>
            {expanded ? translate("İlk 5", "Top 5") : translate("İlk 10", "Top 10")}
            <ChevronDown size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <ol className={styles.list}>
        {visible.map((entry, index) => (
          <li key={index}>
            <b>{String(index + 1).padStart(2, "0")}</b>
            <span>{entry.ad}</span>
            <time>{formatTime(entry.ms)}</time>
          </li>
        ))}
        {Array.from({ length: emptyRows }, (_, index) => (
          <li key={`empty-${index}`} className={styles.vacant} aria-hidden="true">
            <b>{String(visible.length + index + 1).padStart(2, "0")}</b>
            <span />
            <time>--:--.---</time>
          </li>
        ))}
      </ol>
    </div>
  );
}
