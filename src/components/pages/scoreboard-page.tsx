"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createTranslator, type Locale, type TranslateFn } from "@/i18n";
import { useLocale } from "@/i18n/locale-provider";
import { TournamentLogo } from "@/components/tournament/tournament-branding";
import { LiveScoreRegion } from "@/components/a11y/live-score-region";
import { LIVE_POLL_MS, localizeMatchLabel, sortMatches, tournamentLiveFingerprint, type Match, type Tournament } from "@/lib/tournament";

type Props = {
  id: string;
  demo: Tournament | null;
  publicPath: string;
  publicUrl: string;
  qr: string | null;
  stream: boolean;
  language?: Locale;
};

type Feed = { tournament: Tournament | null; state: "loading" | "live" | "stale" | "missing" | "demo"; event: { message: string } | null };

function useBoardFeed(id: string, demo: Tournament | null, message: string) {
  const [feed, setFeed] = useState<Feed>(() => ({
    tournament: demo, state: demo ? "demo" : "loading", event: null,
  }));
  useEffect(() => {
    if (demo) return;
    let timer: number | undefined;
    let active: AbortController | null = null;
    let disposed = false;

    async function poll() {
      if (disposed || active) return;
      window.clearTimeout(timer);
      const controller = new AbortController();
      active = controller;
      const timeout = window.setTimeout(() => controller.abort(), 9000);
      try {
        const response = await fetch(`/api/tournaments/${encodeURIComponent(id)}`, { cache: "no-store", signal: controller.signal });
        if (disposed) return;
        if (response.status === 404) {
          setFeed({ tournament: null, state: "missing", event: null });
          return;
        }
        if (!response.ok) throw new Error();
        const { tournament } = (await response.json()) as { tournament?: Tournament };
        if (!tournament || tournament.id !== id || !Array.isArray(tournament.matches) || !Array.isArray(tournament.teams)) {
          throw new Error();
        }
        if (disposed) return;
        setFeed((previous) => ({
          tournament, state: "live",
          event: previous.tournament && tournamentLiveFingerprint(previous.tournament) !== tournamentLiveFingerprint(tournament)
            ? { message } : previous.event,
        }));
      } catch {
        if (!disposed) setFeed((previous) => ({ ...previous, state: "stale" }));
      } finally {
        window.clearTimeout(timeout);
        active = null;
        if (!disposed) timer = window.setTimeout(() => void poll(), LIVE_POLL_MS);
      }
    }

    const reconnect = () => { void poll(); };
    void poll();
    window.addEventListener("online", reconnect);
    return () => {
      disposed = true;
      window.removeEventListener("online", reconnect);
      window.clearTimeout(timer);
      active?.abort();
    };
  }, [demo, id, message]);
  return feed;
}

function BoardMatches({ matches, tournament, t, kind }: {
  matches: Match[];
  tournament: Tournament;
  t: TranslateFn;
  kind: "results" | "upcoming";
}) {
  const heading = `board-${kind}`;
  return (
    <section aria-labelledby={heading} className="board-panel">
      <h2 id={heading}>{t(kind === "results" ? "board.results" : "board.upcoming")}</h2>
      {matches.length === 0 ? <p>{t(kind === "results" ? "board.noResults" : "board.noUpcoming")}</p> : (
        <ul className="board-matches">
          {matches.map((match) => {
            const home = tournament.teams.find((team) => team.id === match.homeTeamId)?.name ?? t("matches.waiting");
            const away = tournament.teams.find((team) => team.id === match.awayTeamId)?.name ?? t("matches.waiting");
            return (
              <li key={match.id}>
                <p className="board-round">{localizeMatchLabel(match, tournament.groups, t)}</p>
                <div className="board-match-row">
                  <span>{home}</span>
                  <span className="board-score">
                    {kind === "results" ? `${match.homeScore} : ${match.awayScore}` : <span aria-hidden="true">–</span>}
                  </span>
                  <span>{away}</span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const noSubscribe = () => () => {};
const originInBrowser = () => window.location.origin;
const originOnServer = () => null;

export function ScoreboardPage({ id, demo, publicPath, publicUrl, qr, stream, language }: Props) {
  const localeContext = useLocale();
  const locale = language ?? localeContext.locale;
  const t = language ? createTranslator(language) : localeContext.t;
  const { tournament, state, event } = useBoardFeed(id, demo, t("public.liveUpdated"));
  const root = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState(false);
  const [fullError, setFullError] = useState(false);
  const [copied, setCopied] = useState(false);
  const linkField = useRef<HTMLInputElement>(null);
  const boardPath = `/board/${encodeURIComponent(id)}`;
  const origin = useSyncExternalStore(noSubscribe, originInBrowser, originOnServer);
  const streamPath = `${boardPath}?mode=stream${locale === "en" ? "&lang=en" : ""}`;

  useEffect(() => {
    const changed = () => setFull(document.fullscreenElement === root.current);
    document.addEventListener("fullscreenchange", changed);
    return () => document.removeEventListener("fullscreenchange", changed);
  }, []);

  const canPlay = tournament ? sortMatches(tournament.matches.filter((match) => match.homeTeamId && match.awayTeamId)) : [];
  const completed = canPlay.filter((match) => match.homeScore !== null && match.awayScore !== null).reverse().slice(0, 3);
  const upcoming = canPlay.filter((match) => match.homeScore === null || match.awayScore === null).slice(0, 3);
  const statusText = t(state === "live" ? "board.live" : state === "stale" ? "board.stale" :
    state === "demo" ? "board.demo" : state === "missing" ? "public.notFoundTitle" : "public.loading");

  async function toggleFullscreen() {
    setFullError(false);
    try {
      if (document.fullscreenElement === root.current) await document.exitFullscreen();
      else if (root.current?.requestFullscreen) await root.current.requestFullscreen();
      else setFullError(true);
    } catch { setFullError(true); }
  }

  return (
    <div ref={root} data-scoreboard data-stream={stream ? "true" : "false"} className="scoreboard" lang={locale}>
      <LiveScoreRegion event={event} />
      <div className="board-inner">
        <header className="board-header">
          <div>
            <TournamentLogo src={tournament?.branding?.logoDataUrl} className="board-tournament-logo" />
            <p className="board-brand">ScoreLive <span>· {t("board.title")}</span></p>
            <h1>{tournament?.name ?? t("board.title")}</h1>
            {tournament && <p>{tournament.sport}</p>}
          </div>
          <p role="status" data-feed-state={state} className="board-status">{statusText}</p>
        </header>

        {!stream && (
          <nav aria-label={t("board.controls")} className="board-controls">
            <Link href={publicPath}>{t("board.back")}</Link>
            <button type="button" onClick={() => void toggleFullscreen()}>{t(full ? "board.exitFull" : "board.full")}</button>
            <Link href={streamPath}>Streamlabs</Link>
            <Link href={`${boardPath}?lang=${locale === "en" ? "bg" : "en"}`}>{locale === "en" ? "Български" : "English"}</Link>
          </nav>
        )}
        {fullError && <p role="status">{t("board.fullFailed")}</p>}

        {tournament ? (
          <div className="board-content">
            <BoardMatches matches={completed} tournament={tournament} t={t} kind="results" />
            <BoardMatches matches={upcoming} tournament={tournament} t={t} kind="upcoming" />
          </div>
        ) : state === "missing" ? <p>{t("public.notFoundBody")}</p> : null}

        {tournament && (
          <footer className="board-footer">
            <div className="board-share">
              {qr && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="" width={112} height={112} />
              )}
              <div>
                <p>{t(qr ? "board.scan" : "board.publicPage")}</p>
                <a href={publicUrl}>{t("board.publicPage")}</a>
              </div>
            </div>
            {!stream && (
              <div className="board-copy">
                <label htmlFor="board-stream-url">{t("board.streamLabel")}</label>
                <input ref={linkField} id="board-stream-url" readOnly value={new URL(streamPath, origin ?? publicUrl).href} />
                <button type="button" onClick={async () => {
                  setCopied(false);
                  const input = linkField.current;
                  if (!input) return;
                  try { await navigator.clipboard.writeText(input.value); setCopied(true); }
                  catch { input.focus(); input.select(); }
                }}>{t("board.copy")}</button>
                {copied && <span role="status">{t("share.copied")}</span>}
              </div>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}
