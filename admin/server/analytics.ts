import type {YouTubeOverview, YouTubeVideoItem} from '../src/types';

type Channel = {
  id: string;
  snippet: {title: string; customUrl?: string; thumbnails?: {default?: {url: string}}};
  statistics?: {subscriberCount?: string; videoCount?: string; viewCount?: string};
  contentDetails?: {relatedPlaylists?: {uploads?: string}};
};

export async function youtubeGet<T>(token: string, url: string, request = fetch): Promise<T> {
  const response = await request(url, {headers: {Authorization: `Bearer ${token}`}});
  if (!response.ok) throw new Error(`YouTube HTTP ${response.status}`);
  return response.json() as Promise<T>;
}

const base = 'https://www.googleapis.com/youtube/v3';
const reportUrl = 'https://youtubeanalytics.googleapis.com/v2/reports?';
const pacificDate = new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Los_Angeles'});

export async function myChannel(token: string, request = fetch): Promise<Channel> {
  const data = await youtubeGet<{items: Channel[]}>(
    token,
    base + '/channels?part=snippet,statistics,contentDetails&mine=true',
    request,
  );
  const channel = data.items?.[0];
  if (!channel?.id) throw new Error('Chưa tìm thấy kênh YouTube.');
  return channel;
}

function count(value?: string) {
  return value && Number.isFinite(Number(value)) ? Number(value) : null;
}

type Video = {
  id: string;
  snippet: {title: string; publishedAt: string; channelId: string; thumbnails?: {medium?: {url: string}}};
  statistics?: {viewCount?: string; likeCount?: string; commentCount?: string};
  status?: {privacyStatus?: string; publishAt?: string};
  contentDetails?: {duration?: string};
};

export async function videosById(token: string, ids: string[], request = fetch) {
  if (!ids.length) return [];
  const {items} = await youtubeGet<{items: Video[]}>(
    token,
    base + '/videos?part=snippet,statistics,status,contentDetails&id=' + ids.map(encodeURIComponent).join(','),
    request,
  );
  return items;
}

export function videoDuration(iso?: string) {
  const parts = iso?.match(/^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!parts) return '';
  const minutes = Number(parts[1] || 0) * 1440 + Number(parts[2] || 0) * 60 + Number(parts[3] || 0);
  return String(minutes) + ':' + (parts[4] || '0').padStart(2, '0');
}

async function latestVideos(token: string, playlist: string, request: typeof fetch): Promise<YouTubeVideoItem[]> {
  const list = await youtubeGet<{items: {contentDetails: {videoId: string}}[]}>(
    token,
    base + '/playlistItems?part=contentDetails&maxResults=25&playlistId=' + encodeURIComponent(playlist),
    request,
  );
  const videos = await videosById(
    token,
    list.items.map((i) => i.contentDetails.videoId),
    request,
  );
  return videos.map((v) => {
    return {
      id: v.id,
      title: v.snippet.title,
      publishedAt: pacificDate.format(new Date(v.snippet.publishedAt)),
      status: v.status?.privacyStatus || 'unknown',
      thumbnail: v.snippet.thumbnails?.medium?.url || '',
      views: count(v.statistics?.viewCount),
      likes: count(v.statistics?.likeCount),
      comments: count(v.statistics?.commentCount),
      duration: videoDuration(v.contentDetails?.duration),
      url: 'https://www.youtube.com/watch?v=' + encodeURIComponent(v.id),
    };
  });
}

type Metrics = [number, number, number, number, number, number];
type Row = [string, ...Metrics];

function kpis([views, minutes, likes, subscribersGained, comments, subscribersLost]: Metrics) {
  return {
    views, watchHours: Number((minutes / 60).toFixed(1)), likes, comments,
    subscribersGained, subscribersLost, subscribersNet: subscribersGained - subscribersLost,
  };
}

function summarize(rows: Row[], dates: string[]) {
  const indexed = new Map<string, Row>();
  for (const row of rows) {
    if (Array.isArray(row) && dates.includes(row[0]) && row.length === 7 && row.slice(1).every(Number.isFinite)) {
      indexed.set(row[0], row);
    }
  }
  const total: Metrics = [0, 0, 0, 0, 0, 0];
  const daily = dates
    .filter((d) => indexed.has(d))
    .map((d) => {
      const [date, ...values] = indexed.get(d)!;
      values.forEach((value, i) => { total[i] += value; });
      const [views, watched, likes] = values;
      return {date, views, watchHours: Number((watched / 60).toFixed(2)), likes};
    });
  const period = {
    startDate: dates[0],
    endDate: dates[dates.length - 1],
    lastDate: daily.at(-1)?.date ?? null,
    missingDays: dates.length - daily.length,
  };
  return {daily, period, kpis: daily.length ? kpis(total) : null};
}

export async function overviewForRange(
  token: string | null,
  range: string,
  now = new Date(),
  request = fetch,
): Promise<YouTubeOverview> {
  const days = range === '7d' ? 7 : range === '90d' ? 90 : 28;
  // Work with calendar dates after converting once, so DST can't skip or repeat a day.
  const end = Date.parse(pacificDate.format(now));
  const dates = Array.from({length: days}, (_, i) =>
    new Date(end - (days - i - 1) * 86400000).toISOString().slice(0, 10),
  );
  if (!token) {
    const demo = dates.map((date, i): Row => {
      const views = Math.round(4200 + i * 115 + Math.sin(i * 0.45) * 1400);
      return [date, views, Math.round(views * 0.68), Math.round(views * 0.082), Math.round(views * 0.009), 14, 2];
    });
    return {
      mode: 'demo',
      channel: {title: 'Kênh minh họa', handle: '', avatar: '', subscriberCount: 14820, videoCount: 4, viewCount: null},
      ...summarize(demo, dates),
      videos: [],
    };
  }
  const ch = await myChannel(token, request);
  const playlist = ch.contentDetails?.relatedPlaylists?.uploads;
  const query = {
    ids: 'channel==MINE',
    startDate: dates[0],
    endDate: dates[days - 1],
    metrics: 'views,estimatedMinutesWatched,likes,subscribersGained,comments,subscribersLost',
  };
  const dailyQuery = new URLSearchParams({...query, dimensions: 'day', sort: 'day'});
  const [report, videos] = await Promise.allSettled([
    youtubeGet<{rows?: Row[]}>(token, reportUrl + dailyQuery, request),
    playlist ? latestVideos(token, playlist, request) : Promise.resolve([]),
  ]);
  const rows = report.status === 'fulfilled' ? report.value.rows : undefined;
  const summary = summarize(Array.isArray(rows) ? rows : [], dates);
  const {lastDate} = summary.period;
  let warning: string | undefined;
  if (report.status === 'rejected') {
    warning = 'Không tải được báo cáo YouTube Analytics. Kiểm tra quyền truy cập hoặc thử lại.';
  } else if (lastDate && dates[summary.daily.length - 1] === lastDate) {
    // Daily watch minutes are rounded. Request the total only for the contiguous days shown.
    const totalQuery = new URLSearchParams({...query, endDate: lastDate});
    const aggregate = await youtubeGet<{rows?: Metrics[]}>(token, reportUrl + totalQuery, request).catch(() => null);
    const total = aggregate?.rows?.[0];
    if (Array.isArray(total) && total.length === 6 && total.every(Number.isFinite)) {
      summary.kpis = kpis(total);
    } else {
      warning = 'Chưa lấy được báo cáo tổng. Tạm cộng từng ngày nên giờ xem có thể lệch do làm tròn.';
    }
  }
  return {
    mode: 'live',
    syncedAt: new Date().toISOString(),
    channelId: ch.id,
    channel: {
      title: ch.snippet.title,
      handle: ch.snippet.customUrl || '',
      avatar: ch.snippet.thumbnails?.default?.url || '',
      subscriberCount: count(ch.statistics?.subscriberCount),
      videoCount: count(ch.statistics?.videoCount),
      viewCount: count(ch.statistics?.viewCount),
    },
    ...summary,
    warning,
    videoWarning: videos.status === 'rejected' || !playlist ? 'Không tải được danh sách video.' : undefined,
    videos: videos.status === 'fulfilled' ? videos.value : [],
  };
}
