"use client";

import dynamic from "next/dynamic";
import { Check, CircleCheck, Crown, Eye, Lock, MessagesSquare, Rocket, Scale, Share2, VenetianMask, Vote } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { UI, type Lang } from "@/lib/i18n";
import { TopControls, TopControlsSpace } from "@/components/TopControls";
import { cleanCode, reviewNotes, speakerAt, type Draft, type Note, type Review, type Text } from "@/lib/game";
import { SecretCard } from "@/components/SecretCard";
import type { View } from "@/lib/room";
import { RoomSettings } from "@/components/RoomSettings";
import { winners } from "@/lib/stats";
import { api, apiText, errorKey, loadIdentity, readSaved, saveIdentity, takeInitialView, writeSaved, type Identity } from "@/lib/roomClient";
import { btn, card, field, ghost, press } from "@/lib/ui";

const WordForm = dynamic(() => import("@/components/WordForm").then((m) => m.WordForm), { ssr: false });
const ExplainWord = dynamic(() => import("@/components/ExplainWord").then((m) => m.ExplainWord), { ssr: false });
const VoteTimeline = dynamic(() => import("@/components/VoteTimeline").then((m) => m.VoteTimeline), { ssr: false });
const Stats = dynamic(() => import("@/components/Stats").then((m) => m.Stats), { ssr: false });
const TurnGuide = dynamic(() => import("@/components/TurnGuide").then((m) => m.TurnGuide), { ssr: false });
const GuessForm = dynamic(() => import("@/components/GuessForm").then((m) => m.GuessForm), { ssr: false });
const Verdict = dynamic(() => import("@/components/Verdict").then((m) => m.Verdict), { ssr: false });

const noop = () => () => {};
const ACTIVE_POLL_MS = 900;
const IDLE_POLL_MS = 1500;
const BACKOFF_MS = 5000;
const pollDelay = (phase?: View["phase"]) =>
  phase === "write" || phase === "reveal" || phase === "discuss" || phase === "vote" || phase === "guess" ? ACTIVE_POLL_MS : IDLE_POLL_MS;

export default function Room() {
  const code = cleanCode(useParams<{ code: string }>().code);
  const router = useRouter();
  // server + hydration render nothing, so localStorage-derived state never mismatches
  const hydrated = useSyncExternalStore(noop, () => true, () => false);
  const [saved] = useState(() => (typeof window === "undefined" ? {} : readSaved<{ lang: Lang; myName: string }>()));
  const [initialView] = useState(() => (typeof window === "undefined" ? null : takeInitialView<View>(code)));
  const [lang, setLangState] = useState<Lang>(saved.lang ?? "en");
  const [id, setId] = useState<Identity | null>(() => (typeof window === "undefined" ? null : loadIdentity(code)));
  const [v, setV] = useState<View | null>(initialView);
  const [err, setErr] = useState("");
  const [name, setName] = useState(saved.myName ?? "");
  const [draft, setDraft] = useState<Draft[]>([]);
  const [notes, setNotes] = useState<(Note | null)[]>([]);
  const [confirmable, setConfirmable] = useState(""); // corrected draft shown; sending it unchanged = accepted
  const [shown, setShown] = useState(false);
  const [seen, setSeen] = useState(false); // revealed at least once this phase: "I'm ready" stays enabled after hiding again
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState("");
  const [copied, setCopied] = useState(false);

  const L: Lang = lang; // every player keeps their own app language
  const W: Lang = v?.settings.lang ?? lang; // the host picks the language of the secret words
  const t = (k: keyof typeof UI) => UI[k][L];
  const f = (k: keyof typeof UI, name: string) => t(k).replace("{name}", name);
  const tx = (x: Text) => (typeof x === "string" ? x : x[L]);
  const tw = (x: Text) => (typeof x === "string" ? x : x[W]); // words and word hints
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    writeSaved({ lang: l });
  }, []);
  const url = typeof window === "undefined" ? "" : `${location.origin}/r/${code}`;

  // stop polling on terminal errors / dead-end screens; ignore stale poll responses racing with mutations
  const gone = useRef(false);
  const lastJsonRef = useRef(initialView ? JSON.stringify(initialView) : "");
  const etagRef = useRef("");
  const phaseRef = useRef<View["phase"] | undefined>(initialView?.phase);
  const seqRef = useRef(0);
  const ctrlRef = useRef<AbortController | null>(null);

  const applyView = useCallback((next: View, raw?: string, etag?: string) => {
    const serialized = raw ?? JSON.stringify(next);
    etagRef.current = etag ?? "";
    phaseRef.current = next.phase;
    if (next.me < 0 && next.phase !== "lobby") gone.current = true;
    if (serialized === lastJsonRef.current) return;
    lastJsonRef.current = serialized;
    setV(next);
  }, []);

  const refresh = useCallback(async (signal?: AbortSignal): Promise<number> => {
    const seq = ++seqRef.current;
    try {
      const res = await apiText<View>(`/${code}`, id, signal, etagRef.current);
      if (seq !== seqRef.current) return pollDelay(phaseRef.current);
      if (res.notModified) {
        etagRef.current = res.etag;
        setErr("");
        return pollDelay(phaseRef.current);
      }
      applyView(res.data, res.text, res.etag);
      setErr("");
      if (res.data.me >= 0 || res.data.phase === "lobby") gone.current = false;
      return pollDelay(res.data.phase);
    } catch (e) {
      if ((e as Error).name === "AbortError" || seq !== seqRef.current) return pollDelay(phaseRef.current);
      const msg = (e as Error).message;
      setErr(msg);
      if (msg === "not_found" || msg === "no_storage") {
        gone.current = true;
        return 0;
      }
      return msg === "rate_limited" || msg === "offline" ? BACKOFF_MS : pollDelay(phaseRef.current);
    }
  }, [code, id, applyView]);

  // chained timeout (never piles up overlapping polls), paused while hidden, stopped on terminal screens
  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    gone.current = false;
    etagRef.current = "";

    const schedule = (delay: number) => {
      if (!active || gone.current || delay <= 0 || document.visibilityState !== "visible") return;
      timer = setTimeout(loop, delay);
    };
    const loop = async () => {
      if (!active || gone.current || document.visibilityState !== "visible") return;
      ctrlRef.current?.abort();
      const ctrl = new AbortController();
      ctrlRef.current = ctrl;
      const next = await refresh(ctrl.signal);
      schedule(next);
    };
    const onVis = () => {
      if (timer) clearTimeout(timer);
      if (document.visibilityState === "visible" && !gone.current) void loop();
    };

    // always load once on mount, even if opened in a background tab
    timer = setTimeout(() => {
      if (!active || gone.current) return;
      ctrlRef.current?.abort();
      const first = new AbortController();
      ctrlRef.current = first;
      void refresh(first.signal).then(schedule);
    }, 0);

    document.addEventListener("visibilitychange", onVis);
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
      ctrlRef.current?.abort();
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // prefetch the next phase's lazy chunks so transitions render without chunk-load flicker
  const curPhase = v?.phase;
  const aiOn = !!v?.settings.ai;
  const earlyOn = !!v?.settings.earlyVote;
  const guessOn = !!v?.settings.guess;
  const customMode = v?.settings.mode === "custom";
  useEffect(() => {
    if (!curPhase) return;
    const timer = setTimeout(() => {
      if (curPhase === "lobby" || curPhase === "write") {
        void import("@/components/TurnGuide");
        if (customMode) void import("@/components/WordForm");
        if (aiOn) void import("@/components/ExplainWord");
      } else if (curPhase === "reveal") {
        void import("@/components/TurnGuide");
        void import("@/components/Verdict");
        if (earlyOn) void import("@/components/VoteTimeline");
      } else if (curPhase === "discuss" || curPhase === "vote") {
        void import("@/components/Verdict");
        void import("@/components/Stats");
        if (guessOn) void import("@/components/GuessForm");
        if (earlyOn) void import("@/components/VoteTimeline");
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [curPhase, aiOn, earlyOn, guessOn, customMode]);

  const joined = !!v && v.me >= 0;
  // the QR code only shows in the lobby once joined: don't download qrcode on the join screen
  const inLobby = joined && v?.phase === "lobby";
  useEffect(() => {
    if (!url || !inLobby || qr) return;
    import("qrcode")
      .then((m) => m.default.toDataURL(url, { margin: 1, width: 480, color: { dark: "#0b132b", light: "#ffffff" } }))
      .then(setQr, () => {});
  }, [url, inLobby, qr]);

  // new phase or round → hide the card again, reset seen/confirmable, fresh word fields
  const phaseKey = v ? `${v.phase}-${v.roundNo}-${v.missing}` : ""; // missing changes when someone clashes with my word
  const [seenPhase, setSeenPhase] = useState("");
  if (phaseKey !== seenPhase) {
    setSeenPhase(phaseKey);
    setShown(false);
    setSeen(false);
    setConfirmable("");
    // same round, one more word needed (clash) → keep what's already typed
    const sameRound = v && seenPhase.startsWith(`${v.phase}-${v.roundNo}-`);
    if (v?.phase === "write") setDraft(Array.from({ length: v.missing }, (_, i) => (sameRound && draft[i]) || { word: "", clue: "" }));
    setNotes([]);
  }

  const send = async (body: object) => {
    setBusy(true);
    try {
      const res = await api<{ view?: View } | undefined>(`/${code}`, { ...id, ...body });
      if (res?.view) {
        seqRef.current++; // supersede any poll started before this mutation
        applyView(res.view);
        setErr("");
      } else {
        await refresh();
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // in a room, AI follows the room (host signed in, AI on), not the player's own account; the server looks the word up itself
  const explain = () => api<{ text: string | null }>(`/${code}`, { ...id, type: "explain", lang: L }).then((d) => d.text, () => null);

  // start the room's AI check while the player pauses (all required fields filled): "Done" then finds it cached on the server
  const aiRoom = !!v?.settings.ai && v.phase === "write" && !v.iDone;
  const jokerOn = !!v?.settings.joker;
  useEffect(() => {
    if (!aiRoom || !draft.length || !draft.every((d) => d.word.trim() && (!jokerOn || d.clue.trim())) || JSON.stringify(draft) === confirmable) return;
    const timer = setTimeout(() => api(`/${code}`, { ...id, type: "precheck", words: draft, lang: W }).catch(() => {}), 1000);
    return () => clearTimeout(timer);
  }, [aiRoom, jokerOn, draft, confirmable, code, id, W]);

  const submitWords = async () => {
    setBusy(true);
    try {
      const confirm = JSON.stringify(draft) === confirmable;
      const r = await api<{ reviews?: Review[]; view?: View } | undefined>(`/${code}`, { ...id, type: "words", words: draft, lang: W, confirm });
      if (r?.reviews) {
        const { fixed, notes } = reviewNotes(draft, r.reviews);
        setDraft(fixed);
        setNotes(notes);
        setConfirmable(notes.every((n) => n === null || n === "corrected") ? JSON.stringify(fixed) : "");
        await refresh();
      } else if (r?.view) {
        seqRef.current++;
        applyView(r.view);
        setErr("");
      } else {
        await refresh();
      }
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    setBusy(true);
    try {
      const r = await api<Identity & { view?: View }>(`/${code}`, { type: "join", name });
      saveIdentity(code, { pid: r.pid, token: r.token });
      writeSaved({ myName: name });
      if (r.view) {
        seqRef.current++;
        applyView(r.view);
        setErr("");
      }
      setId({ pid: r.pid, token: r.token });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    try {
      if (navigator.share) return await navigator.share({ title: "Imposter", url });
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {} // user cancelled the share sheet
  };

  if (!hydrated) return <main className="flex-1" />; // no start-screen splash here: the room layout differs, it would jump

  const errMsg = err ? t(errorKey(err)) : "";
  const names = v?.players ?? [];
  const hostName = v ? names[v.hostIndex] : "";

  const waiting = (text: string) => (
    <p className="enter flex items-center justify-center gap-2 text-muted">
      <span className="inline-block size-2 animate-pulse rounded-full bg-primary" /> {text}
    </p>
  );
  const progressText = v ? `${t("waitingOthers")} · ${v.done}/${names.length}` : "";
  // a phone dropped out: only the host can move the room on without it
  // early voting: my current suspect, changeable any time during the talk (hidden from the others)
  const suspectPicker = v?.settings.earlyVote && v.me >= 0 && (
    <section className="enter w-full text-left" aria-label={t("yourSuspect")}>
      <h3 className="font-semibold">{t("yourSuspect")}</h3>
      <p className="mb-2 text-sm text-muted">{t("yourSuspectHelp")}</p>
      <div className="flex flex-wrap gap-2">
        {names.map((n, i) =>
          i === v.me ? null : (
            <button
              key={i}
              onClick={() => send({ type: "lean", target: i })}
              disabled={busy}
              aria-pressed={v.myLean === i}
              className={`min-h-11 rounded-full border px-4 font-medium ${press} ${v.myLean === i ? "border-primary-dark bg-primary-dark text-on-primary" : "border-line text-ink"}`}
            >
              {n}
            </button>
          ),
        )}
      </div>
    </section>
  );
  const force = v?.isHost && (
    <button onClick={() => confirm(t("continueConfirm")) && send({ type: "force" })} disabled={busy} className={`${ghost} text-muted`}>
      {t("continueWithout")}
    </button>
  );

  const theCard = () =>
    v?.card &&
    (!shown ? (
      <button
        onClick={() => {
          setShown(true);
          setSeen(true);
        }}
        aria-label={t("tapReveal")}
        className={`card-back enter relative grid aspect-card w-full max-w-64 short:aspect-square tiny:aspect-auto tiny:min-h-36 place-items-center self-center rounded-3xl p-4 text-white shadow-card ${press}`}
      >
        <span aria-hidden className="pointer-events-none absolute inset-3 rounded-2xl border border-white/25" />
        <span className="relative">
          <Eye className="mx-auto size-11 text-white" strokeWidth={1.75} aria-hidden />
          <span className="mt-3 block text-base font-semibold text-white">{t("tapReveal")}</span>
        </span>
      </button>
    ) : (
      <SecretCard
        lang={L}
        onClick={() => setShown(false)}
        card={
          v.card.imposter
            ? { imposter: true, clue: v.card.clue ? tx(v.card.clue) : null, jokerHint: v.card.jokerHint ? tw(v.card.jokerHint) : null }
            : { imposter: false, word: tw(v.card.word), clue: tx(v.card.clue) }
        }
      />
    ));

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 pt-safe pb-safe">
      <header className="mb-6 flex items-center justify-between gap-3 short:mb-3 tiny:mb-1">
        <button
          onClick={() => (!joined || v?.phase === "lobby" || confirm(t("leaveConfirm"))) && router.push("/")}
          aria-label={t("leave")}
          className={`${ghost} -ml-3 flex items-center gap-1 whitespace-nowrap text-muted`}
        >
          <span className="text-2xl leading-none">×</span>
          <span className="font-mono font-bold tracking-widest text-ink">{code}</span>
        </button>
        <TopControlsSpace />
      </header>
      <TopControls lang={L} setLang={setLang} />

      {errMsg && (
        <p role="alert" className="enter mb-4 rounded-2xl bg-tint px-4 py-3 text-center font-medium text-primary-ink">
          {errMsg}
        </p>
      )}
      {!v && (err === "not_found" || err === "no_storage") && (
        <button onClick={() => router.push("/")} className={`${ghost} self-center border border-line`}>
          ← {t("home")}
        </button>
      )}

      {/* join form: new visitor, or identity lost */}
      {v && !joined && v.phase === "lobby" && (
        <div key="join" className="enter flex flex-1 flex-col justify-center gap-4 text-center short:gap-2">
          <p className="flex items-center justify-center gap-1.5 text-muted"><Crown className="size-4" aria-hidden /> {hostName}</p>
          <h1 className="font-display text-4xl font-extrabold tracking-tight short:text-3xl">{t("joinTitle")}</h1>
          <p className="font-mono text-3xl font-bold tracking-code text-primary-ink">{code}</p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (busy || !name.trim()) return;
              join();
            }}
            className="mt-4 flex flex-col gap-3 short:mt-2"
          >
            <input
              autoFocus
              value={name}
              maxLength={24}
              autoComplete="nickname"
              aria-label={t("yourName")}
              placeholder={t("yourName")}
              onChange={(e) => setName(e.target.value)}
              className={`${field} text-center font-semibold`}
            />
            <button disabled={busy || !name.trim()} className={btn}>
              {t("join")}
            </button>
          </form>
        </div>
      )}

      {v && !joined && v.phase !== "lobby" && (
        <div className="enter flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <Lock className="size-16 text-primary-ink" strokeWidth={1.5} aria-hidden />
          <p className="text-lg">{t("errStarted")}</p>
          <button onClick={() => router.push("/")} className={`${ghost} border border-line`}>
            ← {t("home")}
          </button>
        </div>
      )}

      {joined && v.phase === "lobby" && (
        <div key="lobby" className="enter flex flex-1 flex-col gap-4">
          <section className={`${card} flex flex-col items-center gap-3 text-center`}>
            <p className="text-muted">{t("scanToJoin")}</p>
            {qr && (
              // eslint-disable-next-line @next/next/no-img-element -- local data: URL, nothing to optimise
              <img src={qr} alt={`QR ${code}`} width={220} height={220} className="pop rounded-2xl bg-white p-2" />
            )}
            <p className="font-mono text-4xl font-bold tracking-code text-primary-ink">{code}</p>
            <div className="flex flex-wrap justify-center gap-2">
              <button onClick={share} className={`${ghost} border border-divider/70 bg-surface`}>
                <span className="flex items-center gap-2">{copied ? <Check className="size-5 shrink-0" aria-hidden /> : <Share2 className="size-5 shrink-0" aria-hidden />}{t(copied ? "copied" : "share")}</span>
              </button>
              {/* straight into a WhatsApp chat with a ready-made invite (wa.me works on phones and desktop) */}
              <a
                href={`https://wa.me/?text=${encodeURIComponent(`${f("invite", code)} ${url}`)}`}
                target="_blank"
                rel="noopener noreferrer"
                className={`${ghost} flex items-center gap-2 border border-divider/70 bg-surface`}
              >
                <WhatsAppIcon /> {t("whatsapp")}
              </a>
            </div>
          </section>
          <section className={card}>
            <div className="mb-2 flex items-baseline justify-between">
              <h2 className="text-lg font-semibold">{t("players")}</h2>
              <span key={names.length} className="pop inline-block text-muted tabular-nums">
                {names.length}
              </span>
            </div>
            <ul className="flex flex-wrap gap-2">
              {names.map((n, i) => (
                <li key={i} className="pop rounded-full bg-tint px-4 py-2 font-medium text-primary-ink">
                  {n}
                  {i === v.hostIndex && <Crown className="ml-1 inline size-4 -translate-y-px" aria-label={t("host")} />}
                  {i === v.me && <span className="text-muted"> ({t("you")})</span>}
                </li>
              ))}
            </ul>
          </section>
          <RoomSettings settings={v.settings} lang={L} />
          <div className="sticky bottom-0 z-20 -mx-4 mt-auto bg-gradient-to-t from-canvas from-70% to-transparent px-4 pt-6 pb-safe">
            {v.isHost ? (
              <button onClick={() => send({ type: "start" })} disabled={busy || names.length < 3} className={btn}>
                {names.length < 3 ? t("needThree") : <><Rocket className="size-5 shrink-0" aria-hidden />{t("start")}</>}
              </button>
            ) : (
              waiting(t("waitingHost"))
            )}
          </div>
        </div>
      )}

      {joined && v.phase === "write" && (
        <div key="write" className="flex flex-1 flex-col justify-center gap-5 short:gap-3 tiny:gap-2">
          {v.iDone ? (
            <div className="enter flex flex-col items-center gap-4 text-center">
              <CircleCheck className="pop size-16 text-primary-ink" strokeWidth={1.5} aria-hidden />
              {waiting(progressText)}
              {force}
            </div>
          ) : (
            <WordForm
              draft={draft}
              setDraft={setDraft}
              notes={notes}
              joker={v.settings.joker}
              busy={busy}
              lang={L}
              banner={v.lostWord ? t("replaceWord") : undefined}
              onSubmit={submitWords}
            />
          )}
        </div>
      )}

      {joined && v.phase === "reveal" && (
        <div key="reveal" className="flex flex-1 flex-col justify-center gap-6 text-center short:gap-3 tiny:gap-2">
          <p className="enter text-base leading-relaxed text-muted tiny:hidden">{t("keepSecret")}</p>
          {theCard()}
          {shown && v.card && !v.card.imposter && v.settings.ai && <ExplainWord word={tw(v.card.word)} lang={L} explain={explain} />}
          {/* side by side on a phone turned sideways: plenty of width, little height */}
          <div className="flex flex-col gap-3 tiny:flex-row tiny:items-center tiny:gap-2">
            {!v.iReady ? (
              <button
                onClick={() => {
                  setShown(false);
                  void send({ type: "ready" });
                }}
                disabled={busy || !seen}
                className={`${btn} enter anim-delay-200 tiny:flex-1`}
              >
                <Check className="size-5 shrink-0" aria-hidden /> {t("ready")}
              </button>
            ) : (
              <div className="tiny:flex-1">{waiting(f("readyCount", `${v.ready}/${names.length}`))}</div>
            )}
            {v.isHost && (
              <button onClick={() => send({ type: "discuss" })} disabled={busy} className={`${ghost} flex items-center justify-center gap-2 text-muted tiny:flex-1`}>
                <MessagesSquare className="size-5 shrink-0" aria-hidden /> {t("startDiscussion")}
              </button>
            )}
          </div>
        </div>
      )}

      {joined && v.phase === "discuss" && v.starter !== null && (
        <div key="discuss" className="flex flex-1 flex-col items-center justify-center gap-5 text-center short:gap-3 tiny:gap-2">
          <p className="text-sm text-muted">
            {t("round")} {v.history.length + 1} / {v.settings.rounds}
          </p>
          <TurnGuide
            names={names}
            starter={v.starter}
            spoken={v.spoken}
            wordRound={v.wordRound}
            me={v.me}
            canAdvance={v.isHost || speakerAt(v.starter, v.spoken, names.length) === v.me}
            disabled={busy}
            onSaid={() => send({ type: "spoke" })}
            lang={L}
          />
          {suspectPicker}
          <button onClick={() => setShown(!shown)} className={`${ghost} border border-divider/70 bg-surface`}>
            <span className="flex items-center gap-2"><Eye className="size-5 shrink-0" aria-hidden /> {t("myCard")}</span>
          </button>
          {shown && theCard()}
          {shown && v.card && !v.card.imposter && v.settings.ai && <ExplainWord word={tw(v.card.word)} lang={L} explain={explain} />}
          <div className="flex w-full flex-col gap-2">
            {v.isHost ? (
              <>
                {v.spoken >= names.length && (
                  <button onClick={() => send({ type: "moreWords" })} disabled={busy} className={`${ghost} flex items-center justify-center gap-2 border border-divider/70 bg-surface`}>
                    <MessagesSquare className="size-5 shrink-0" aria-hidden /> {t("moreWords")}
                  </button>
                )}
                <button onClick={() => send({ type: "startVote" })} disabled={busy} className={`${v.spoken >= names.length ? btn : `${ghost} border border-divider/70 bg-surface`} flex items-center justify-center gap-2`}>
                  <Vote className="size-5 shrink-0" aria-hidden /> {t("vote")}
                </button>
                <button onClick={() => send({ type: "skipVote" })} disabled={busy} className={`${ghost} text-muted`}>
                  {t("skipVote")}
                </button>
              </>
            ) : (
              v.spoken >= names.length && waiting(t("hostNext"))
            )}
          </div>
        </div>
      )}

      {joined && v.phase === "vote" && (
        <div key="vote" className="flex flex-1 flex-col justify-center gap-5 text-center short:gap-3 tiny:gap-2">
          {v.iDone ? (
            <div className="enter flex flex-col items-center gap-4">
              <Vote className="pop size-16 text-primary-ink" strokeWidth={1.5} aria-hidden />
              {waiting(progressText)}
              {force}
            </div>
          ) : (
            <div className="enter flex flex-col gap-4">
              <h2 className="font-display text-3xl font-bold tracking-tight">{t("whoIs")}</h2>
              <div className="grid grid-cols-2 gap-2">
                {names.map((n, i) =>
                  i === v.me ? null : (
                    <button
                      key={i}
                      onClick={() => send({ type: "vote", target: i })}
                      disabled={busy}
                      style={{ animationDelay: `${i * 40}ms` }}
                      className={`enter min-h-16 rounded-2xl border border-line bg-surface px-3 text-lg font-semibold break-words hover:border-primary ${press}`}
                    >
                      {n}
                    </button>
                  ),
                )}
              </div>
              <p className="text-sm text-muted">
                {v.done}/{names.length}
              </p>
            </div>
          )}
        </div>
      )}

      {joined && v.phase === "tie" && (
        <div key="tie" className="flex flex-1 flex-col items-center justify-center gap-5 text-center short:gap-3 tiny:gap-2">
          <Scale className="pop size-16 text-primary-ink" strokeWidth={1.5} aria-hidden />
          <h2 className="font-display enter text-4xl font-extrabold tracking-tight">{t("tie")}</h2>
          <p className="enter max-w-xs text-muted">{t("tieHelp")}</p>
          {suspectPicker}
          <ul className="enter flex w-full flex-col gap-2">
            {(v.counts ?? [])
              .map((c, i) => ({ c, i }))
              .filter((x) => x.c > 0)
              .sort((a, b) => b.c - a.c)
              .map(({ c, i }) => (
                <li key={i} className="flex items-center justify-between rounded-2xl bg-surface px-4 py-3">
                  <span className="font-semibold">{names[i]}</span>
                  <span className="text-muted tabular-nums">
                    {c} {t(c === 1 ? "voteOne" : "votes")}
                  </span>
                </li>
              ))}
          </ul>
          {v.isHost ? (
            <button onClick={() => send({ type: "discuss" })} disabled={busy} className={`${btn} enter mt-4`}>
              <MessagesSquare className="size-5 shrink-0" aria-hidden /> {t("discussAgain")}
            </button>
          ) : (
            waiting(t("hostNext"))
          )}
        </div>
      )}

      {joined && v.phase === "guess" && v.accused !== null && (
        <div key="guess" className="flex flex-1 flex-col items-center justify-center gap-6 text-center short:gap-3 tiny:gap-2">
          {v.accused === v.me ? (
            <GuessForm lang={L} busy={busy} onGuess={(text) => send({ type: "guess", text: text ?? "" })} />
          ) : (
            <>
              <VenetianMask className="pop size-16 text-primary-ink" strokeWidth={1.5} aria-hidden />
              {waiting(f("isGuessing", names[v.accused]))}
              {force}
            </>
          )}
        </div>
      )}

      {joined && v.phase === "result" && v.result && (
        <div key="result" className="flex flex-1 flex-col justify-center gap-3 text-center">
          <Verdict
            names={names}
            imposters={v.result.imposters}
            accused={v.result.accused}
            word={tw(v.result.word)}
            guess={v.guess}
            joker={v.settings.joker}
            lang={L}
          />
          {!!v.voteLog?.length && (
            <div className={`${card} enter anim-delay-300`}>
              <VoteTimeline log={v.voteLog} names={names} imposters={v.result.imposters} lang={L} />
            </div>
          )}
          <div className="enter mt-6 flex flex-col gap-3 anim-delay-340">
            {v.gameOver && (
              <>
                <p className="font-display pop text-3xl font-extrabold tracking-tight">{t("gameOver")}</p>
                <p className="text-lg text-primary-ink">{((w) => f(w.length > 1 ? "winGameTie" : "winsGame", new Intl.ListFormat(L).format(w)))(winners(v.history))}</p>
              </>
            )}
            {v.isHost ? (
              <button onClick={() => send({ type: v.gameOver ? "newGame" : "start" })} disabled={busy} className={btn}>
                {v.gameOver
                  ? t("newGame")
                  : v.settings.mode === "custom" && !v.poolLeft
                    ? t("writeNew")
                    : `${t("playAgain")} · ${t("round")} ${v.history.length + 1}/${v.settings.rounds}`}
              </button>
            ) : (
              waiting(t("hostNext"))
            )}
          </div>
          <Stats history={v.history} lang={L} />
        </div>
      )}

      {!v && !errMsg && waiting("…")}
    </main>
  );
}

// WhatsApp glyph (Simple Icons, CC0); lucide has no brand icons
function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-5 shrink-0 fill-whatsapp" aria-hidden>
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413Z" />
    </svg>
  );
}
