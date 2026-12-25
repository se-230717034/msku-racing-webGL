"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { MouseEvent } from "react";
import { Logo } from "./logo";
import { useLanguage } from "./language-provider";
import styles from "./pit-stop.module.css";

type Phase = "briefing" | "entry" | "tires" | "check" | "exit" | "finish";
const phases = ["entry", "tires", "check", "exit"] as const;
const bestKey = "msku-pit-stop-48-best";
const seconds = (ms: number) => (ms / 1000).toFixed(1);

export function PitStopLogo() {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const taps = useRef(0);
  const tapTimer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let sequence = "";
    let lastKey = 0;
    function handleKey(event: KeyboardEvent) {
      if (event.repeat || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
        (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) ||
        document.querySelector('[role="dialog"], dialog[open]')) return;
      const key = event.key.toLowerCase();
      if (performance.now() - lastKey > 1500) sequence = "";
      sequence = "pit".startsWith(sequence + key) ? sequence + key : key === "p" ? "p" : "";
      lastKey = performance.now();
      if (sequence === "pit") {
        sequence = "";
        setOpen(true);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.clearTimeout(tapTimer.current);
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const panel = dialog.current;
    const previousOverflow = document.body.style.overflow;
    panel?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      panel?.close();
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function handleLogoClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!event.detail || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey ||
      !window.matchMedia("(any-pointer: coarse)").matches) return;
    event.preventDefault();
    window.clearTimeout(tapTimer.current);
    taps.current += 1;
    if (taps.current === 3) {
      taps.current = 0;
      setOpen(true);
      return;
    }
    tapTimer.current = window.setTimeout(() => {
      taps.current = 0;
      router.push("/");
    }, 650);
  }

  return <>
    <Logo onClick={handleLogoClick} />
    {open && <dialog className={styles.dialog} ref={dialog} aria-labelledby="pit-stop-title" onCancel={(event) => {
      event.preventDefault();
      setOpen(false);
    }}>
      <PitStop onClose={() => setOpen(false)} />
    </dialog>}
  </>;
}

function PitStop({ onClose }: { onClose: () => void }) {
  const { translate: t } = useLanguage();
  const [phase, setPhase] = useState<Phase>("briefing");
  const [started, setStarted] = useState(0);
  const [phaseStarted, setPhaseStarted] = useState(0);
  const [now, setNow] = useState(0);
  const [splits, setSplits] = useState<number[]>([]);
  const [wheel, setWheel] = useState(0);
  const [operation, setOperation] = useState(0);
  const [operationStarted, setOperationStarted] = useState(0);
  const [checks, setChecks] = useState<number[]>([]);
  const [notice, setNotice] = useState("");
  const [best, setBest] = useState<number | null>(null);
  const [run, setRun] = useState(0);
  const controls = useRef<HTMLElement>(null);
  const dock = 35 + (run % 4) * 9;
  const elapsed = Math.max(0, now - phaseStarted);
  const driven = elapsed / 220 % 140;
  const position = Math.max(0, 70 - Math.abs(driven - 70));
  const operationElapsed = Math.max(0, now - operationStarted);
  const toolReady = operationElapsed >= 3600;
  const torque = Math.max(0, operationElapsed - 3600) / 44 % 100;
  const traffic = elapsed % 6400;
  const gap = traffic >= 3950 && traffic < 5450;
  const names = [t("Pit girişi", "Pit entry"), t("Teker değişimi", "Tire change"), t("Son kontrol", "Final checks"), t("Piste dönüş", "Release")];
  const corners = [t("Sol ön", "Front left"), t("Sağ ön", "Front right"), t("Sol arka", "Rear left"), t("Sağ arka", "Rear right")];

  useEffect(() => {
    if (phase !== "briefing") controls.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus({ preventScroll: true });
  }, [phase]);

  useEffect(() => {
    if (phase === "briefing" || phase === "finish") return;
    let frame = 0;
    const tick = () => {
      setNow(performance.now());
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [phase]);

  function restart() {
    const at = performance.now();
    setStarted(at);
    setNow(at);
    setPhaseStarted(at);
    setSplits([]);
    setWheel(0);
    setOperation(0);
    setOperationStarted(at);
    setChecks([]);
    setNotice("");
    setRun((value) => value + 1);
    setPhase("entry");
  }

  function advance(next: Phase) {
    const at = performance.now();
    setSplits([...splits, at - phaseStarted]);
    setPhaseStarted(at);
    setNow(at);
    setNotice("");
    setPhase(next);
    if (next === "tires") setOperationStarted(at);
    if (next === "finish") {
      const total = at - started;
      try {
        const previous = Number(localStorage.getItem(bestKey));
        const record = previous > 0 ? Math.min(previous, total) : total;
        localStorage.setItem(bestKey, String(record));
        setBest(record);
      } catch {
        setBest(total);
      }
    }
  }

  function serviceWheel() {
    if (!toolReady) return;
    setNotice("");
    if (operation < 2) {
      setOperation(operation + 1);
      setOperationStarted(performance.now());
      return;
    }
    if (torque < 66 || torque > 83) {
      setNotice(t("Tork aralık dışında. Bu tekeri yeniden sık.", "Torque out of range. Tighten this wheel again."));
      return;
    }
    if (wheel === 3) advance("check");
    else {
      setWheel(wheel + 1);
      setOperation(0);
      setOperationStarted(performance.now());
    }
  }

  const stage = phases.findIndex((item) => item === phase);
  const firstWheel = (run + 3) % 4;
  const activeWheel = (firstWheel + wheel) % 4;
  const progress = phase === "entry" ? position : phase === "tires" ? torque : traffic / 64;
  const target = phase === "entry" ? [dock - 5, dock + 5] : phase === "tires" ? [66, 83] : [3950 / 64, 5450 / 64];
  const inTarget = phase === "entry" ? Math.abs(position - dock) <= 5 : phase === "tires" ? torque >= 66 && torque <= 83 : gap;
  const showMeter = phase === "entry" || (phase === "tires" && operation === 2) || phase === "exit";
  const lifted = phase === "tires" || phase === "check";

  return <div className={styles.panel}>
    <header className={styles.header}>
      <div><p>MSKU RACING / #48</p><h2 id="pit-stop-title">PIT STOP 48</h2></div>
      <button type="button" className={styles.close} onClick={onClose} aria-label={t("Kapat", "Close")}>×</button>
    </header>
    <div className={styles.garage} data-phase={phase} data-lifted={lifted}>
      <div className={styles.pitStripe} aria-hidden="true" />
      <div className={styles.jack} aria-hidden="true" />
      <div className={styles.carriage} style={{ left: phase === "entry" ? `${18 + position * .84}%` : undefined }}>
        <div className={styles.carShell} aria-hidden="true"><span>48</span></div>
        {corners.map((corner, index) => {
          const serviced = (index - firstWheel + 4) % 4 < wheel || ["check", "exit", "finish"].includes(phase);
          const active = phase === "tires" && index === activeWheel;
          const status = active ? (["loosen", "removed", "fitted"][operation]) : serviced ? "done" : "original";
          return <button
            key={index}
            type="button"
            tabIndex={active ? 0 : -1}
            disabled={!active}
            aria-disabled={!active || !toolReady}
            aria-label={`${corner} · ${[t("Bijonu sök", "Remove nut"), t("Lastiği tak", "Fit tire"), t("Bijonu kilitle", "Lock nut")][operation]}`}
            className={styles.wheel}
            data-corner={index}
            data-status={status}
            onClick={serviceWheel}
          >
            <span className={styles.hub} />
            <span className={styles.tire} />
            {active && operation !== 1 && <span className={styles.gun} aria-hidden="true" />}
          </button>;
        })}
      </div>
      <div className={styles.garageLabel} aria-hidden="true">
        <span>PIT BOX / 48</span>
        {phase === "tires" && <strong>{corners[activeWheel]} · {t("Teker", "Wheel")} {wheel + 1}/4</strong>}
      </div>
      {phase === "exit" && <div className={styles.traffic} aria-hidden="true" data-gap={gap}>
        <span style={{ left: `${traffic / 64}%` }} />
      </div>}
    </div>
    <ol className={styles.steps} aria-label={t("Aşamalar", "Stages")}>
      {names.map((name, index) => <li key={name} aria-current={stage === index ? "step" : undefined}>{name}</li>)}
    </ol>
    <section className={styles.controls} ref={controls}>
      {phase === "briefing" && <>
        <h3>{t("48 bu tur pite giriyor.", "Car 48 is boxing this lap.")}</h3>
        <p>{t("Yaklaşık 1–2 dakika. Aracı durdur, dört lastiği değiştir, kontrolleri bitir ve trafiği kollayıp piste dön.", "About 1–2 minutes. Stop the car, change four tires, complete the checks, then release into a gap.")}</p>
        <button onClick={restart}>{t("Pit ekibi hazır", "Crew ready")}</button>
      </>}
      {phase === "entry" && <>
        <h3>{names[0]}</h3><p>{t("İşaretçi yeşil pit kutusundayken frenle.", "Brake when the marker reaches the green pit box.")}</p>
        <button onClick={() => inTarget ? advance("tires") : setNotice(t("Pit kutusu kaçtı. Tekrar hizalan.", "Missed the box. Line up again."))}>{t("Frenle", "Brake")}</button>
      </>}
      {phase === "tires" && <>
        <h3>{corners[activeWheel]} · {wheel + 1}/4</h3>
        <p>{operation === 2 ? t("Tork işaretçisi yeşile geldiğinde bijonu kilitle.", "Lock the wheel nut when the torque marker reaches green.") : t("Bijonu sök, yeni lastiği tak ve sık.", "Remove the wheel nut, fit the new tire, then tighten.")}</p>
        <button aria-disabled={!toolReady} onClick={serviceWheel}>{[t("Bijonu sök", "Remove nut"), t("Lastiği tak", "Fit tire"), t("Bijonu kilitle", "Lock nut")][operation]}</button>
        <progress className={styles.toolProgress} aria-label={t("Ekipman hazırlığı", "Tool preparation")} value={Math.min(operationElapsed, 3600)} max={3600} />
      </>}
      {phase === "check" && <>
        <h3>{names[2]}</h3><p>{t("Dört tekeri onayla ve krikoyu indir.", "Confirm all four wheels and lower the jack.")}</p>
        <div className={styles.checks}>{corners.map((corner, index) => <button key={corner} className={styles.secondary} disabled={checks.includes(index)} onClick={() => setChecks([...checks, index])}>{checks.includes(index) ? "✓ " : ""}{corner}</button>)}</div>
        <button disabled={checks.length !== 4} onClick={() => advance("exit")}>{t("Krikoyu indir", "Lower jack")}</button>
      </>}
      {phase === "exit" && <>
        <h3>{names[3]}</h3><p>{t("Pit yolundaki boşluk yeşilken 48’i bırak.", "Release car 48 when the pit lane gap turns green.")}</p>
        <button onClick={() => gap ? advance("finish") : setNotice(t("Trafik var. Bir sonraki boşluğu bekle.", "Traffic is passing. Wait for the next gap."))}>{t("Piste bırak", "Release car")}</button>
      </>}
      {showMeter && <div className={styles.meter} aria-hidden="true">
        <span className={styles.target} style={{ left: `${target[0]}%`, width: `${target[1] - target[0]}%` }} />
        <span className={styles.marker} style={{ left: `${progress}%` }} />
      </div>}
      {notice && <p className={styles.notice} role="status">{notice}</p>}
      {phase === "finish" && <>
        <h3>{t("48 piste döndü", "Car 48 is back on track")}</h3>
        <p>{t("Toplam süre", "Total time")} · <strong>{seconds(now - started)} s</strong>{best !== null && ` · ${t("Kişisel rekor", "Personal best")} ${seconds(best)} s`}</p>
        <dl className={styles.splits}>{splits.map((split, index) => <div key={names[index]}><dt>{names[index]}</dt><dd>{seconds(split)} s</dd></div>)}</dl>
        <p>{t("En uzun aşama", "Longest stage")} · {names[splits.indexOf(Math.max(...splits))]}</p>
        <button onClick={restart}>{t("Tekrar dene", "Run again")}</button>
      </>}
    </section>
  </div>;
}
