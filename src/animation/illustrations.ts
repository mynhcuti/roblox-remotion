/** Stored inside a UniversalShort story. Beat IDs survive reordering and voice edits.
 *  Times within the first and last beat are unit fractions, not absolute seconds. */
export const pictures = {
  eclipse: 'Nhật thực',
  orbit: 'Quỹ đạo',
  earth: 'Trái Đất',
  signal: 'Mạng tín hiệu',
  wave: 'Sóng âm',
  prism: 'Lăng trụ',
  ripple: 'Sóng nước',
  lens: 'Thấu kính',
} as const;
export const moves = {in: 'Tiến gần', out: 'Lùi xa', pan: 'Lia ngang', rotate: 'Xoay nhẹ'} as const;
export const transitions = {
  cut: 'Cắt thẳng',
  flash: 'Chớp sáng',
  iris: 'Khẩu độ',
  shutter: 'Màn trập',
  paper: 'Lật giấy',
  glitch: 'Nhiễu',
} as const;
export type Picture = keyof typeof pictures;
export type Illustration = {
  from: string;
  through: string;
  start: number;
  end: number;
  visual: Picture;
  camera: keyof typeof moves;
  cut: keyof typeof transitions;
  style: string;
  palette: string[];
};
export type FrameSpan = {id: string; startFrame: number; endFrame: number};
export type IllustrationSpan = FrameSpan & {clip: Illustration};
const named = (obj: object, key: unknown) =>
  typeof key === 'string' && Object.prototype.hasOwnProperty.call(obj, key);
export function checkIllustrations(beats: {id: string}[], clips?: Illustration[]): string {
  if (clips === undefined) return '';
  if (!Array.isArray(clips) || clips.length > beats.length) return 'Số cảnh minh họa không hợp lệ.';
  if (!clips.length) return '';
  const order = new Map(beats.map((b, i) => [b.id, i]));
  if (order.size !== beats.length) return 'Mã câu thoại bị trùng. Hãy sửa trước khi chèn minh họa.';
  const occupied = new Set<string>();
  for (const clip of clips) {
    if (
      !clip ||
      typeof clip.from !== 'string' ||
      typeof clip.through !== 'string' ||
      !order.has(clip.from) ||
      !order.has(clip.through)
    )
      return 'Câu thoại gắn với minh họa đã bị xóa. Gỡ hoặc đặt lại minh họa ở Cảnh quay.';
    const i = order.get(clip.from)!,
      j = order.get(clip.through)!;
    if (
      i > j ||
      !Number.isFinite(clip.start) ||
      !Number.isFinite(clip.end) ||
      clip.start < 0 ||
      clip.start >= 1 ||
      clip.end <= 0 ||
      clip.end > 1 ||
      (i === j && clip.start >= clip.end)
    )
      return 'Khoảng minh họa phải có điểm kết thúc sau điểm bắt đầu.';
    if (
      !named(pictures, clip.visual) ||
      !named(moves, clip.camera) ||
      !named(transitions, clip.cut) ||
      typeof clip.style !== 'string' ||
      !/^[\w-]{1,120}$/.test(clip.style) ||
      !Array.isArray(clip.palette) ||
      clip.palette.length < 3 ||
      clip.palette.length > 32 ||
      !clip.palette.every((c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c))
    )
      return 'Thiết lập hình minh họa không hợp lệ.';
    for (const beat of beats.slice(i, j + 1)) {
      if (occupied.has(beat.id))
        return 'Hai minh họa cùng dùng câu ' + (order.get(beat.id)! + 1) + '. Chọn lại phạm vi.';
      occupied.add(beat.id);
    }
  }
  return '';
}
export function resolveIllustrations(
  beats: FrameSpan[],
  clips: Illustration[] | undefined,
  frames: number,
): IllustrationSpan[] {
  if (!clips?.length) return [];
  const issue = checkIllustrations(beats, clips);
  if (issue) throw Error(issue);
  const byId = new Map(beats.map((b) => [b.id, b]));
  const at = (b: FrameSpan, x: number) => Math.round(b.startFrame + x * (b.endFrame - b.startFrame));
  const spans = clips
    .map((clip) => ({
      id: clip.from,
      clip,
      startFrame: at(byId.get(clip.from)!, clip.start),
      endFrame: Math.min(frames, at(byId.get(clip.through)!, clip.end)),
    }))
    .sort((a, b) => a.startFrame - b.startFrame);
  if (
    spans.some(
      (s, i) =>
        !Number.isInteger(s.startFrame) ||
        !Number.isInteger(s.endFrame) ||
        s.startFrame < 0 ||
        s.endFrame <= s.startFrame ||
        s.startFrame < (spans[i - 1]?.endFrame ?? 0),
    )
  )
    throw Error('Minh họa quá ngắn, chồng cảnh hoặc vượt thời lượng giọng. Kiểm tra lại mốc câu.');
  return spans;
}
export function suggestedPicture(text: string): Picture | undefined {
  const patterns: [Picture, RegExp][] = [
    ['eclipse', /nhật thực|\beclipse\b/i],
    [
      'orbit',
      /mặt trăng|thiên thạch|quỹ đạo|hành tinh|vũ trụ|\b(moon|orbit|planets?|asteroid|meteor|outer space|solar system)\b/i,
    ],
    ['earth', /trái đất|địa cầu|toàn cầu|\b(earth|globe|worldwide)\b/i],
    ['signal', /mạng lưới|tín hiệu|dữ liệu|kết nối|\b(wi-?fi|internet|signals?|data|network)\b/i],
    ['wave', /sóng âm|âm thanh|tiếng vang|tần số|\b(sound waves?|frequency|echo)\b/i],
    ['ripple', /mặt nước|thủy triều|sóng biển|\b(ripples?|tides?|ocean waves?)\b/i],
    ['lens', /ống kính|kính hiển vi|\b(lens|microscope)\b/i],
    ['prism', /lăng trụ|khối lập phương|\b(cube|prism)\b/i],
  ];
  return patterns.find(([, re]) => re.test(text))?.[0];
}
