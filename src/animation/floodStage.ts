export type V = [number, number, number];
export const ease = (x: number) => {
  const u = Math.max(0, Math.min(1, x));
  return u * u * (3 - 2 * u);
};
export function floodStage(ch: number, t: number) {
  const roof = ch >= 5 && !(ch === 8 && t >= 36),
    pool = ch === 8 && !roof;
  const water = pool
    ? -0.45
    : roof
      ? -0.94 + Math.min(1, ((ch - 5) * 90 + t) / 260) * 0.91
      : -2.3 + (ch - 1 + t / 90) * 0.5;
  const raft = ch === 3 || ch === 4 || (ch === 2 && t > 52);
  const slide = ch === 3 ? Math.sin(t * 0.055) * 2 : ch === 4 ? ease((t - 75) / 11) * 7 : 0;
  const lift = ch === 7 ? ease((t - 79) / 10) : ch === 8 && !pool ? 1 : 0;
  const bob = Math.sin(t * 2) * 0.075;
  const deck = raft ? water + 0.32 + bob : 0;
  const h: V = roof
    ? [-4, 3.15 * ease(lift / 0.79), -4.3 * ease((lift - 0.37) / 0.63)]
    : [
        pool ? -2 : -2.2 + (ch === 4 && t > 74 ? 0 : slide),
        pool ? -0.74 * ease((t - 55) / 3) : ch === 4 && t > 74 ? 0 : deck,
        pool ? 1.65 * ease((t - 55) / 3) : 0,
      ];
  const m: V = roof ? [0.1, 3.15, -4.5] : [2.2 + slide, deck, 0];
  const opening = ch === 1;
  const slip = ease((t - 50.6) / 1.1);
  if (opening) h[0] -= 0.87 * slip;
  const actors: Record<string, V> = {huss: h, mimi: m};
  if (opening && t >= 24 && t < 42) actors.ryan = [7, 1.1, -1];
  if (ch === 4 || roof)
    actors.ethan = roof
      ? [ch === 7 ? 8.5 - 18 * ease((t - 37) / 9) : ch === 8 ? -9.5 : 8.5, 3.15, -7.9]
      : [6.4 + slide, deck, 0];
  if (roof) actors.ryan = [4.3, 3.15, -4.6];
  return {roof, pool, water, raft, slide, lift, deck, h, m, opening, slip, actors};
}
