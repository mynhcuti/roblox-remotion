export const groups = [
  'Tất cả',
  'Sản phẩm & ứng dụng',
  'Shorts',
  'AI & công nghệ',
  'Phim tài liệu',
  'Kinh tế & bản đồ',
  'Khoa học & 3D',
  'Khóa học & sách',
  'Sáng tạo & thương hiệu',
];
export const visuals = {
  auto: 'Tự chọn',
  demo: 'Trích demo gốc',
  eclipse: 'Nhật thực',
  orbit: 'Quỹ đạo',
  earth: 'Trái Đất',
  signal: 'Mạng tín hiệu',
  wave: 'Sóng âm',
  prism: 'Khối lăng trụ',
  ripple: 'Sóng nước',
  lens: 'Thấu kính',
  type: 'Chữ động',
};
export const voices = {
  'vi-VN-HoaiMyNeural': 'Hoài My · Việt',
  'vi-VN-NamMinhNeural': 'Nam Minh · Việt',
  'en-US-AriaNeural': 'Aria · Anh',
  'en-US-ChristopherNeural': 'Christopher · Anh',
  upload: 'Bản thu của tôi',
  none: 'Không lời',
};
export const music = {
  auto: 'Theo phong cách',
  none: 'Tắt nhạc',
  editorial_pulse: 'Nhịp phóng sự',
  minimal_pad: 'Tối giản',
  cyber_grid: 'Điện tử',
  docu_drone: 'Tài liệu',
  bento_warm: 'Ấm áp',
  finance_drive: 'Sôi động',
};
export const cameras = {in: 'Tiến gần', out: 'Lùi xa', pan: 'Lia ngang', rotate: 'Xoay nhẹ'};
export const cuts = {
  cut: 'Cắt thẳng',
  flash: 'Chớp sáng',
  iris: 'Khẩu độ',
  shutter: 'Màn trập',
  paper: 'Lật giấy',
  glitch: 'Nhiễu',
};
export const sounds = {
  none: 'Không',
  chime: 'Chuông',
  whoosh: 'Vút',
  pop: 'Bật',
  radar_ping: 'Radar',
  paper_flip: 'Lật giấy',
  riser: 'Cao trào',
  data_tick: 'Nhịp số',
};
export type Aspect = '9:16' | '16:9';
export type Style = {
  id: string;
  name: string;
  group: number;
  palette: string[];
  bgm: string;
  description: string;
  demo: string;
};
export type Scene = {
  text: string;
  label: string;
  seconds: number;
  visual: keyof typeof visuals;
  camera: keyof typeof cameras;
  cut: keyof typeof cuts;
  sound: keyof typeof sounds;
  style: string;
  offset?: number;
};
export type Film = {
  title: string;
  style: string;
  aspect: Aspect;
  scenes: Scene[];
  voice: keyof typeof voices;
  music: keyof typeof music;
  captions: boolean;
  audio?: string;
  needsReview: boolean;
  reviewReason?: string;
};
export type Result = {
  revision: string;
  id: string;
  aspect: Aspect;
  seconds: number;
  mp4: string;
  poster: string;
  srt: string;
  mix: string;
};
export type SavedFilm = {slug: string; film: Film; revision: string; updated: string; results: Result[]};
export type Cue = {start: number; end: number; text: string};
export const eclipseScript = [
  'Vì sao giữa ban ngày, bầu trời lại đột nhiên tối sầm?',
  'Hãy lùi ra xa, để thấy vị trí của Mặt Trăng.',
  'Mặt Trăng đi vào giữa Trái Đất và Mặt Trời.',
  'Bóng của nó lướt qua một vùng nhỏ trên Trái Đất.',
  'Đứng trong vùng bóng tối, bạn sẽ thấy nhật thực toàn phần.',
  'Ra ngoài rìa, Mặt Trời trông như bị khuyết một miếng.',
  'Nhưng mỗi tháng đều có trăng mới. Sao nhật thực lại hiếm?',
  'Vì quỹ đạo Mặt Trăng hơi nghiêng so với quỹ đạo Trái Đất.',
  'Phần lớn thời gian, chiếc bóng ấy đi trượt qua chúng ta.',
  'Chỉ khi cả ba thẳng hàng, bóng mới chạm tới mặt đất.',
].join('\n');
export const examples = [
  {title: 'Vì sao có nhật thực?', script: eclipseScript, style: 'nasa-cosmos-sim'},
  {
    title: 'Vì sao có tiếng vang?',
    script:
      'Bạn hét giữa thung lũng. Một lúc sau, ai vừa trả lời vậy?\nÂm thanh truyền qua không khí dưới dạng sóng.\nKhi gặp vách đá, một phần sóng âm phản xạ trở lại.\nQuãng đường càng dài, tiếng trả lời càng đến muộn.\nNgười vừa trả lời bạn hóa ra lại chính là bạn.',
    style: 'clean-vector-explainer',
  },
  {
    title: 'Internet vượt đại dương bằng cách nào?',
    script:
      'Một tin nhắn vừa rời điện thoại. Nó có bay lên vệ tinh không?\nPhần lớn dữ liệu liên lục địa lại đi dưới đáy biển.\nTín hiệu được biến thành những xung ánh sáng trong sợi quang.\nDọc đường, các bộ khuếch đại giúp tín hiệu đi xa hơn.\nTới bờ bên kia, dữ liệu lại theo mạng nội địa đến người nhận.',
    style: '3d-globe-network',
  },
];
export function direct(text: string, i: number): Scene {
  const visual = /nhật thực|eclipse/i.test(text)
    ? 'eclipse'
    : /quỹ đạo|mặt trăng|orbit|moon/i.test(text)
      ? 'orbit'
      : /trái đất|earth/i.test(text)
        ? 'earth'
        : /sóng âm|âm thanh|tiếng vang/i.test(text)
          ? 'wave'
          : /internet|dữ liệu|tin nhắn|tín hiệu/i.test(text)
            ? 'signal'
            : 'auto';
  return {
    text,
    label: '',
    seconds: Math.max(2, Math.round((text.trim().split(/\s+/).length / 3.25) * 10) / 10),
    visual,
    camera: (['out', 'pan', 'in', 'rotate'] as const)[i % 4],
    cut: i % 4 === 1 ? 'iris' : 'cut',
    sound: i > 0 && i % 4 === 0 ? 'whoosh' : 'none',
    style: '',
  };
}
export function storyboard(source: string): Scene[] {
  const parts: string[] = [];
  for (const line of source.trim().split(/\n+/)) {
    const words = line.trim().split(/\s+/).filter(Boolean);
    while (words.length) {
      let n = Math.min(words.length, 16);
      if (words.length > 16) {
        const pause = words.slice(6, 16).findLastIndex((w) => /[.!?,;:]$/.test(w));
        n = pause >= 0 ? pause + 7 : Math.min(16, words.length - 6);
      }
      parts.push(words.splice(0, n).join(' '));
    }
  }
  return parts.map(direct);
}
// Extract complete sentences in source order. Preserve the opening for context,
// rank the remainder by repeated terms and avoid duplicate boilerplate.
export function extractScript(source: string, seconds: number) {
  const sentences = [
    ...new Set(
      source
        .split(/\n+|(?<=[.!?])\s+/u)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  ];
  const tokens = (s: string) => s.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const stop = new Set(
    'những các cũng trên trong cho khi một này được nhưng không hoặc như của với thì đến the and for from that this with have'.split(
      ' ',
    ),
  );
  const counts = new Map<string, number>();
  const candidates = sentences.map((s, i) => {
    const terms = new Set(tokens(s).filter((t) => t.length >= 3 && !stop.has(t)));
    for (const word of terms) counts.set(word, (counts.get(word) || 0) + 1);
    return {s, i, terms, length: s.split(/\s+/).length};
  });
  const score = (row: (typeof candidates)[number]) =>
    row.i === 0
      ? 1e6
      : [...row.terms].reduce((a, w) => a + Math.log(counts.get(w)!), 0) / Math.sqrt(row.length);
  const selected: number[] = [];
  let budget = Math.round(seconds * 3.2);
  for (const row of candidates.sort((a, b) => score(b) - score(a))) {
    if (row.length > budget || selected.length >= 60) continue;
    selected.push(row.i);
    budget -= row.length;
  }
  if (!selected.length)
    return source
      .trim()
      .split(/\s+/)
      .slice(0, Math.round(seconds * 3.2))
      .join(' ');
  return selected
    .sort((a, b) => a - b)
    .map((i) => sentences[i])
    .join('\n');
}
export function newFilm(sample = examples[0]): Film {
  const scenes = storyboard(sample.script);
  if (sample.script === eclipseScript) {
    const sequence: Scene['visual'][] = [
      'eclipse',
      'orbit',
      'earth',
      'earth',
      'eclipse',
      'eclipse',
      'orbit',
      'orbit',
      'earth',
      'eclipse',
    ];
    scenes.forEach((s, i) => (s.visual = sequence[i] || 'auto'));
  }
  return {
    title: sample.title,
    style: sample.style,
    scenes,
    aspect: '9:16',
    voice: 'vi-VN-HoaiMyNeural',
    music: 'auto',
    captions: true,
    needsReview: false,
  };
}
export function timeline(film: Film, styles: Style[], speech?: {duration: number; words: Cue[]}) {
  const duration = speech?.duration ?? film.scenes.reduce((a, s) => a + s.seconds, 0);
  const weights = film.scenes.map((s) =>
    speech?.words.length ? Math.max(1, s.text.trim().split(/\s+/).length) : s.seconds,
  );
  const total = weights.reduce((a, b) => a + b, 0);
  let cursor = 0,
    start = 0;
  const words = speech?.words || [];
  const scenes = film.scenes.map((s, i) => {
    cursor += weights[i];
    const idx = Math.round((cursor / total) * words.length);
    const end = i === film.scenes.length - 1 ? duration : (words[idx]?.start ?? (cursor / total) * duration);
    const style = styles.find((x) => x.id === (s.style || film.style))!;
    const item = {...s, start, end, palette: style.palette, group: style.group, styleId: style.id};
    start = end;
    return item;
  });
  const cues: Cue[] = [];
  for (const s of scenes) {
    const tokens = s.text.trim().split(/\s+/).filter(Boolean);
    for (let j = 0; j < tokens.length; j += 6) {
      const at = (n: number) => s.start + (s.end - s.start) * Math.min(1, n / tokens.length);
      cues.push({text: tokens.slice(j, j + 6).join(' '), start: at(j), end: at(j + 6)});
    }
  }
  if (words.length) {
    cues.length = 0;
    for (let i = 0; i < words.length;) {
      const a = i++;
      while (i < words.length && i - a < 6 && words[i].start - words[i - 1].end < 0.38) i++;
      cues.push({
        text: words
          .slice(a, i)
          .map((w) => w.text)
          .join(' '),
        start: words[a].start,
        end: Math.min(words[i]?.start ?? duration, words[i - 1].end + 0.14),
      });
    }
  }
  return {title: film.title, scenes, duration, captions: film.captions, cues};
}
