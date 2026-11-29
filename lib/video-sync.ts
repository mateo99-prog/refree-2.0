export type VideoCommand =
  | { action: "seek"; seconds: number }
  | { action: "step"; delta: number }
  | { action: "speed"; speed: number }
  | { action: "clip"; start: number; end: number; speed: number }
  | { action: "stop" };

export type VideoPlaybackState = {
  seconds: number;
  playing: boolean;
  speed: number;
  rates: number[];
};

export const videoChannelTopic = (userId: string, sessionId: string) =>
  `ref-video:${userId}:${sessionId}`;
