"use client";

import { useEffect, useRef, useState } from "react";
import type { RealtimeChannel, Session } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabase";
import { videoChannelTopic, type VideoCommand, type VideoPlaybackState } from "@/lib/video-sync";

type Player = {
  getCurrentTime: () => number;
  getPlayerState: () => number;
  getPlaybackRate: () => number;
  getAvailablePlaybackRates: () => number[];
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  setPlaybackRate: (speed: number) => void;
  destroy: () => void;
};
type PlayerWindow = Window & {
  YT?: { Player: new (element: HTMLElement, options: {
    videoId: string;
    playerVars: Record<string, number>;
    events: { onReady: () => void; onStateChange: () => void };
  }) => Player };
  onYouTubeIframeAPIReady?: () => void;
};

export default function RemoteVideo() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [video, setVideo] = useState<{ id: string; title: string } | null>(null);
  const [status, setStatus] = useState("Conectando…");
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const mountRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<Player | null>(null);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const clipRef = useRef<{ start: number; end: number } | null>(null);
  const initialTimeRef = useRef(0);
  const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
  const gameId = params?.get("game") || "";
  const sessionId = params?.get("session") || "";
  const validLink = Boolean(gameId && /^[0-9a-f-]{36}$/i.test(sessionId));

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthLoaded(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      setAuthLoaded(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session || !validLink) return;
    let active = true;
    void supabase.from("user_states").select("payload").eq("user_id", session.user.id).maybeSingle().then(({ data, error }) => {
      if (!active) return;
      if (error) { setStatus("No se pudo cargar el vídeo."); return; }
      const games = (data?.payload as { recordedGames?: Array<{ id: string; title: string; youtubeId: string }> } | null)?.recordedGames || [];
      const game = games.find((item) => item.id === gameId);
      if (game && /^[\w-]{11}$/.test(game.youtubeId)) setVideo({ id: game.youtubeId, title: game.title });
      else setStatus("No se encuentra este partido en tu cuenta. Vuelve a abrir el enlace desde RefFlow.");
    });
    const channel = supabase.channel(videoChannelTopic(session.user.id, sessionId), { config: { private: true } });
    channelRef.current = channel;
    channel.on("broadcast", { event: "hello" }, ({ payload }) => {
      if (!active || !payload || !/^[\w-]{11}$/.test(String(payload.videoId))) return;
      setVideo({ id: String(payload.videoId), title: String(payload.title || "Partido") });
      if (Number.isFinite(payload.seconds)) {
        initialTimeRef.current = Math.max(0, Number(payload.seconds));
        if (playerRef.current && playerRef.current.getCurrentTime() < 1 && initialTimeRef.current > 0)
          playerRef.current.seekTo(initialTimeRef.current, true);
      }
    });
    channel.on("broadcast", { event: "command" }, ({ payload }) => {
      const command = payload as VideoCommand;
      const player = playerRef.current;
      if (!player || !command) return;
      if (command.action === "seek" && Number.isFinite(command.seconds)) {
        clipRef.current = null;
        player.seekTo(Math.max(0, command.seconds), true);
      } else if (command.action === "step" && Number.isFinite(command.delta)) {
        clipRef.current = null;
        player.pauseVideo();
        player.seekTo(Math.max(0, player.getCurrentTime() + command.delta), true);
      } else if (command.action === "speed" && Number.isFinite(command.speed)) {
        player.setPlaybackRate(command.speed);
      } else if (command.action === "clip" && Number.isFinite(command.start) && Number.isFinite(command.end) && command.end > command.start) {
        clipRef.current = { start: command.start, end: command.end };
        player.seekTo(command.start, true);
        player.setPlaybackRate(command.speed);
        player.playVideo();
      } else if (command.action === "stop") {
        clipRef.current = null;
        player.pauseVideo();
      }
    });
    channel.subscribe((state) => {
      if (!active) return;
      setStatus(state === "SUBSCRIBED" ? "Conectado a RefFlow" : state === "CHANNEL_ERROR" || state === "TIMED_OUT" ? "Error de conexión. Comprueba que has iniciado sesión con la misma cuenta." : "Conectando…");
      if (state === "SUBSCRIBED") void channel.send({ type: "broadcast", event: "request", payload: {} });
    });
    return () => {
      active = false;
      if (channelRef.current === channel) channelRef.current = null;
      void supabase.removeChannel(channel);
    };
  }, [session?.user.id, gameId, sessionId, validLink]);

  useEffect(() => {
    if (!video || !mountRef.current) return;
    let cancelled = false;
    setReady(false);
    const mount = mountRef.current;
    const sendState = () => {
      const player = playerRef.current;
      if (!player || !channelRef.current) return;
      const state: VideoPlaybackState = {
        seconds: player.getCurrentTime(),
        playing: player.getPlayerState() === 1,
        speed: player.getPlaybackRate(),
        rates: player.getAvailablePlaybackRates() || [1],
      };
      setPlaying(state.playing);
      void channelRef.current.send({ type: "broadcast", event: "playback", payload: state });
    };
    const createPlayer = () => {
      const yt = (window as PlayerWindow).YT;
      if (cancelled || !yt?.Player) return;
      playerRef.current = new yt.Player(mount, {
        videoId: video.id,
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1 },
        events: {
          onReady: () => {
            if (initialTimeRef.current > 0) playerRef.current?.seekTo(initialTimeRef.current, true);
            setReady(true);
            sendState();
          },
          onStateChange: sendState,
        },
      });
    };
    const ytWindow = window as PlayerWindow;
    if (ytWindow.YT?.Player) createPlayer();
    else {
      ytWindow.onYouTubeIframeAPIReady = createPlayer;
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const script = document.createElement("script");
        script.src = "https://www.youtube.com/iframe_api";
        document.head.appendChild(script);
      }
    }
    const timer = window.setInterval(() => {
      const current = playerRef.current?.getCurrentTime();
      if (clipRef.current && current !== undefined && (current >= clipRef.current.end || current < clipRef.current.start - 0.5)) {
        playerRef.current?.seekTo(clipRef.current.start, true);
        playerRef.current?.playVideo();
      }
      sendState();
    }, 500);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, [video?.id]);

  return <main className="remote-video-page">
    <header>
      <div><strong>RefFlow · Vídeo separado</strong><p>{video?.title || "Reproductor para otra pantalla"}</p></div>
      <span role="status">{status}</span>
    </header>
    {!validLink ? <section className="remote-video-help">El enlace de esta sesión no es válido. Ábrelo desde «Partidos grabados» en RefFlow.</section>
      : authLoaded && !session ? <section className="remote-video-help"><h1>Inicia sesión para ver el partido</h1><p>Usa la misma cuenta de RefFlow en este dispositivo. Después, vuelve a esta pestaña.</p><a href="/" target="_blank" rel="noreferrer">Abrir inicio de sesión</a></section>
      : <>
        <div className="remote-video-frame" ref={frameRef}><div ref={mountRef} /></div>
        <footer>
          <button type="button" disabled={!ready} onClick={() => playing ? playerRef.current?.pauseVideo() : playerRef.current?.playVideo()}>{playing ? "Pausar" : "Reproducir"}</button>
          <button type="button" onClick={() => frameRef.current?.requestFullscreen?.()}>Pantalla completa</button>
          <span>Controla las anotaciones desde la otra pantalla. Si YouTube bloquea el inicio automático, pulsa Reproducir aquí.</span>
        </footer>
      </>}
  </main>;
}
