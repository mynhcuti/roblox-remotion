import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import express from 'express';
import {atomicJson, readJson} from './artifacts';
import {myChannel, overviewForRange, videosById} from './analytics';
import type {Publication, UploadContext} from '../src/utils/publications';

type Project = {
  slug: string;
  title: string;
  videoFileName: string | null;
  thumbnailFileName: string | null;
  artifacts?: {video: {state: UploadContext['state'] | 'missing'; version: string | null}};
};

type Dependencies = {
  projects: () => Project[];
  token: () => Promise<string | null>;
  outDir: string;
  historyPath: string;
  request?: typeof fetch;
};

class PublicationError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

function snapshot(project: Project, root: string) {
  const fileName = project.videoFileName;
  const artifact = project.artifacts?.video;
  if (
    !fileName ||
    artifact?.state === 'missing' ||
    !fileName.endsWith('.mp4') ||
    path.basename(fileName) !== fileName
  ) {
    throw new PublicationError('Tập chưa có MP4. Hãy xuất video trước.', 404);
  }
  const file = path.join(root, fileName);
  if (!fs.existsSync(file) || !fs.lstatSync(file).isFile()) throw new PublicationError('Không tìm thấy MP4.', 404);
  const buffer = fs.readFileSync(file);
  if (!buffer.length) throw new PublicationError('MP4 trống.');
  const digest = createHash('sha256').update(buffer).digest('hex');
  return {buffer, fileName, digest, state: artifact?.state ?? 'unknown', version: artifact?.version ?? null};
}

function metadata(body: Record<string, unknown>) {
  const {privacyStatus = 'private', title, description = '', publishAt, categoryId = '20', madeForKids} = body;
  if (typeof title !== 'string' || !title.trim() || title.trim().length > 100 || typeof description !== 'string') {
    throw new PublicationError('Kiểm tra tiêu đề và mô tả video.');
  }
  if (privacyStatus !== 'private' && privacyStatus !== 'unlisted' && privacyStatus !== 'public') {
    throw new PublicationError('Quyền xem không hợp lệ.');
  }
  const status: {privacyStatus: string; selfDeclaredMadeForKids: boolean; publishAt?: string} = {
    privacyStatus,
    selfDeclaredMadeForKids: madeForKids === true,
  };
  if (publishAt != null) {
    if (
      privacyStatus !== 'private' ||
      typeof publishAt !== 'string' ||
      !/(Z|[+-]\d\d:\d\d)$/.test(publishAt) ||
      !(Date.parse(publishAt) > Date.now())
    ) {
      throw new PublicationError('Chọn giờ hẹn trong tương lai có múi giờ, với quyền xem riêng tư.');
    }
    status.publishAt = new Date(publishAt).toISOString();
  }
  const tags = (v: unknown): string[] =>
    Array.isArray(v)
      ? v
          .filter((x) => typeof x === 'string')
          .map((x) => x.trim())
          .filter(Boolean)
      : [];
  const hashtags = tags(body.hashtags).map((tag) => (tag.startsWith('#') ? tag : '#' + tag));
  return {
    snippet: {
      title: title.trim(),
      categoryId,
      description: [description.trim(), hashtags.join(' ')].filter(Boolean).join('\n\n').slice(0, 5000),
      tags: [...new Set([...tags(body.tags), ...hashtags.map((tag) => tag.slice(1))])].slice(0, 30),
    },
    status,
  };
}

export function createYoutubeRouter({historyPath, outDir, projects, token, request = fetch}: Dependencies) {
  const router = express.Router();
  const activeUploads = new Set<string>();
  const records = (): Publication[] => {
    const rows = readJson<Publication[]>(historyPath, []);
    if (!Array.isArray(rows)) throw new PublicationError('Không đọc được lịch xuất bản.', 500);
    return rows;
  };
  function save(entry: Publication) {
    const rows = records().filter((row) => row.videoId !== entry.videoId);
    atomicJson(historyPath, [entry, ...rows]);
  }
  function withArchive(row: Publication) {
    if (!row.version || !/^[\w-]+$/.test(row.version) || !/^[\w-]+$/.test(row.slug)) return row;
    const name = row.version + '.mp4';
    const file = path.join(path.dirname(historyPath), 'versions', row.slug, name);
    return fs.lstatSync(file, {throwIfNoEntry: false})?.isFile()
      ? {...row, archiveUrl: '/media/versions/' + row.slug + '/' + name}
      : row;
  }
  function projectFor(slug: unknown) {
    const project = projects().find((p) => p.slug === slug);
    if (!project) throw new PublicationError('Không tìm thấy dự án.', 404);
    return project;
  }
  async function connection() {
    const access = await token();
    if (!access) throw new PublicationError('Hãy kết nối Google trong Cài đặt.', 401);
    const channel = await myChannel(access, request);
    return {access, channelId: channel.id, channelTitle: channel.snippet.title};
  }

  function endpoint(handler: (req: express.Request) => Promise<unknown>): express.RequestHandler {
    return (req, res) => {
      handler(req)
        .then((data) => res.json(data))
        .catch((error) => {
          if (error instanceof PublicationError) res.status(error.status).json({error: error.message});
          else
            res
              .status(502)
              .json({error: 'Không thể hoàn tất yêu cầu YouTube. Kiểm tra kết nối, quyền truy cập và kênh.'});
        });
    };
  }

  router.get(
    '/overview',
    endpoint(async (req) => overviewForRange(await token(), String(req.query.range), new Date(), request)),
  );
  router.get(
    '/publications',
    endpoint(async () => ({
      publications: records().map(withArchive),
      projects: projects().map(({slug, title}) => ({slug, title})),
    })),
  );

  // Old uploads may not match any current file. Never infer their version or project from the title.
  router.post(
    '/publications/link',
    endpoint(async (req) => {
      const {slug, videoId} = req.body;
      if (typeof videoId !== 'string' || !/^[\w-]{11}$/.test(videoId))
        throw new PublicationError('ID video không hợp lệ.');
      const {access, channelId, channelTitle} = await connection();
      const [video] = await videosById(access, [videoId], request);
      if (!video || video.id !== videoId || video.snippet.channelId !== channelId) {
        throw new PublicationError('Video không thuộc kênh đang kết nối.');
      }
      projectFor(slug);
      if (records().some((row) => row.videoId === videoId))
        throw new PublicationError('Video này đã liên kết.', 409);
      const entry: Publication = {
        slug,
        channelId,
        channelTitle,
        videoId,
        title: video.snippet.title,
        privacyStatus: video.status?.privacyStatus ?? 'unknown',
        publishAt: video.status?.publishAt ?? null,
        sentAt: video.snippet.publishedAt,
        source: 'manual',
        thumbnail: 'skipped',
        fileName: null,
        version: null,
        digest: null,
      };
      save(entry);
      return entry;
    }),
  );

  router.get(
    '/upload-context',
    endpoint(async (req) => {
      const {channelId, channelTitle} = await connection();
      const {digest, version, state, fileName} = snapshot(projectFor(req.query.slug), outDir);
      const duplicate = records().find((row) => row.digest === digest && row.channelId === channelId);
      return {channelId, channelTitle, fileName, digest, version, state, duplicate} satisfies UploadContext;
    }),
  );

  router.post(
    '/upload',
    endpoint(async (req) => {
      const data = metadata(req.body);
      const {access, channelId, channelTitle} = await connection();
      const project = projectFor(req.body.slug);
      const {fileName, digest, version, buffer, state} = snapshot(project, outDir);
      const expected = req.body.expected;
      if (
        !expected ||
        expected.channelId !== channelId ||
        expected.fileName !== fileName ||
        expected.digest !== digest ||
        expected.version !== version ||
        expected.state !== state
      ) {
        throw new PublicationError('Kênh hoặc bản MP4 đã thay đổi. Mở lại cửa sổ để kiểm tra.', 409);
      }
      if (state !== 'current' && req.body.acceptOlder !== true) {
        throw new PublicationError('Cần xác nhận sử dụng bản cũ hoặc chưa xác minh.', 409);
      }
      const key = channelId + ':' + digest;
      if (
        activeUploads.has(key) ||
        records().some((row) => row.channelId === channelId && row.digest === digest)
      ) {
        throw new PublicationError('Bản MP4 này đã gửi hoặc đang gửi lên kênh. Kiểm tra lịch xuất bản.', 409);
      }
      activeUploads.add(key);
      try {
        const auth = {Authorization: 'Bearer ' + access};
        const init = await request(
          'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
          {
            method: 'POST',
            headers: {
              ...auth,
              'Content-Type': 'application/json',
              'X-Upload-Content-Length': String(buffer.length),
              'X-Upload-Content-Type': 'video/mp4',
            },
            body: JSON.stringify(data),
          },
        );
        const url = init.headers.get('location');
        if (!init.ok || !url)
          throw new PublicationError(`YouTube từ chối khởi tạo tải lên (HTTP ${init.status}).`, 502);
        const sent = await request(url, {method: 'PUT', headers: {'Content-Type': 'video/mp4'}, body: buffer});
        if (!sent.ok) throw new PublicationError(`Không gửi được MP4 (HTTP ${sent.status}).`, 502);
        const uploaded = (await sent.json()) as {
          id?: string;
          status?: {privacyStatus?: string; publishAt?: string};
        };
        if (!uploaded.id)
          throw new PublicationError('Thiếu ID phản hồi. Kiểm tra YouTube Studio trước khi gửi lại.', 502);
        const videoId = uploaded.id;
        const entry: Publication = {
          slug: project.slug,
          channelId,
          channelTitle,
          title: data.snippet.title,
          fileName,
          digest,
          version,
          videoId,
          privacyStatus: uploaded.status?.privacyStatus ?? data.status.privacyStatus,
          publishAt: uploaded.status?.publishAt ?? data.status.publishAt ?? null,
          sentAt: new Date().toISOString(),
          source: 'upload',
          thumbnail: req.body.useThumbnail ? 'pending' : 'skipped',
        };
        // Commit the receipt before attempting a thumbnail, including when the remote call throws.
        let warning: string | null = null;
        try {
          save(entry);
        } catch {
          warning = 'Đã gửi MP4 nhưng không lưu được lịch. Lưu ID video và liên kết thủ công. Không gửi lại.';
        }
        if (req.body.useThumbnail) {
          entry.thumbnail = 'failed';
          const thumb = project.thumbnailFileName;
          if (thumb && path.basename(thumb) === thumb && /\.(jpg|png)$/i.test(thumb)) {
            try {
              const file = path.join(outDir, thumb);
              if (fs.lstatSync(file).isFile()) {
                const response = await request(
                  'https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=' +
                    encodeURIComponent(videoId),
                  {
                    method: 'POST',
                    headers: {...auth, 'Content-Type': thumb.endsWith('.png') ? 'image/png' : 'image/jpeg'},
                    body: fs.readFileSync(file),
                  },
                );
                if (response.ok) entry.thumbnail = 'applied';
              }
            } catch {
              /* Only the thumbnail failed. */
            }
          }
          try {
            save(entry);
          } catch {
            warning ??= 'Chưa lưu được trạng thái ảnh bìa.';
          }
        }
        return {
          ok: true,
          videoId,
          warning,
          publication: entry,
          url: 'https://www.youtube.com/watch?v=' + encodeURIComponent(videoId),
          studioUrl: 'https://studio.youtube.com/video/' + encodeURIComponent(videoId) + '/edit',
          thumbnailApplied: entry.thumbnail === 'applied',
          thumbnailWarning:
            entry.thumbnail === 'failed'
              ? 'Không gắn được ảnh bìa. MP4 đã gửi, hãy cập nhật ảnh trong YouTube Studio.'
              : null,
        };
      } finally {
        activeUploads.delete(key);
      }
    }),
  );
  return router;
}
