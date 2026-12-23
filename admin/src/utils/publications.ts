export interface Publication {
  slug: string;
  channelId: string;
  channelTitle: string;
  videoId: string;
  title: string;
  privacyStatus: string;
  publishAt: string | null;
  sentAt: string;
  source: 'upload' | 'manual';
  archiveUrl?: string;
  fileName: string | null;
  digest: string | null;
  version: string | null;
  thumbnail: 'skipped' | 'pending' | 'applied' | 'failed';
}

export interface UploadContext {
  channelId: string;
  channelTitle: string;
  fileName: string;
  digest: string;
  version: string | null;
  state: 'current' | 'stale' | 'unknown';
  duplicate?: Publication;
}

export const privacyLabel = (status: string) =>
  status === 'private' ? 'Riêng tư' : status === 'unlisted' ? 'Không công khai' : status === 'public' ? 'Công khai' : 'Chưa rõ';

export const vietnamTime = (iso: string) => new Date(iso).toLocaleString('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit',
  day: '2-digit', month: '2-digit', year: 'numeric',
});

export function scheduledTime(value: string) {
  return value ? value + ':00+07:00' : undefined;
}
