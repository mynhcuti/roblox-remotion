import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import {randomUUID} from 'node:crypto';
import {readJson, atomicJson} from './artifacts';
import {revision} from './review';
import {renderFilm, prepareAudio} from './explainerRender';
import {article, draft} from './explainerSource';
import type {Queue} from './queue';
import type {Run} from '../shared/runs';
import {
  cameras,
  cuts,
  sounds,
  visuals,
  voices,
  music,
  type Style,
  type Film,
  type SavedFilm,
} from '../shared/explainer';

const slugPattern = /^exp-[a-f0-9-]{36}$/;
export function validateFilm(f: Film, styles: Style[]) {
  const validStyle = (id: string) => styles.some((s) => s.id === id);
  if (
    typeof f?.title !== 'string' ||
    !f.title.trim() ||
    f.title.length > 160 ||
    !validStyle(f.style) ||
    !['9:16', '16:9'].includes(f.aspect) ||
    !Object.hasOwn(voices, f.voice) ||
    !Object.hasOwn(music, f.music) ||
    typeof f.voice !== 'string' ||
    typeof f.music !== 'string' ||
    typeof f.captions !== 'boolean' ||
    typeof f.needsReview !== 'boolean' ||
    (f.reviewReason != null && typeof f.reviewReason !== 'string') ||
    (f.audio != null && (typeof f.audio !== 'string' || !/^[-a-f0-9]{36}\.(mp3|wav)$/.test(f.audio))) ||
    !Array.isArray(f.scenes) ||
    !f.scenes.length ||
    f.scenes.length > 100
  )
    throw Error('Kiểm tra tiêu đề, phong cách, giọng đọc và số cảnh (1–100).');
  let total = 0;
  const demos = new Set<string>();
  for (const s of f.scenes) {
    if (s?.visual === 'demo') demos.add(s.style || f.style);
    if (s?.offset !== undefined && (!Number.isFinite(s.offset) || s.offset < 0 || s.offset > 600))
      throw Error('Mốc bắt đầu demo không hợp lệ.');
    if (
      typeof s?.text !== 'string' ||
      s.text.length > 500 ||
      typeof s.label !== 'string' ||
      s.label.length > 80 ||
      !(s.style === '' || validStyle(s.style)) ||
      typeof s.visual !== 'string' ||
      !Object.hasOwn(visuals, s.visual) ||
      !Object.hasOwn(cameras, s.camera) ||
      !Object.hasOwn(cuts, s.cut) ||
      !Object.hasOwn(sounds, s.sound) ||
      typeof s.camera !== 'string' ||
      typeof s.cut !== 'string' ||
      typeof s.sound !== 'string' ||
      !Number.isFinite(s.seconds) ||
      s.seconds < 1 ||
      s.seconds > 60
    )
      throw Error('Mỗi cảnh cần 1–60 giây, tối đa 500 ký tự và thiết lập hợp lệ.');
    total += s.seconds;
  }
  if (demos.size > 3) throw Error('Tối đa 3 demo gốc khác nhau trong một tập để giới hạn bộ nhớ GPU.');
  if (total > 600 || f.scenes.reduce((n, s) => n + s.text.length, 0) > 12000)
    throw Error('Tối đa 600 giây và 12.000 ký tự mỗi tập.');
}
export function createExplainer(admin: string) {
  const router = express.Router();
  const root = path.join(admin, 'data/explainer'),
    engine = path.resolve(admin, '../explainer-video');
  const stylesRoot = path.join(engine, 'styles');
  let cache: Style[] | undefined;
  function styles() {
    if (!cache)
      cache = fs
        .readdirSync(stylesRoot)
        .filter((name) => fs.existsSync(path.join(stylesRoot, name, 'style.json')))
        .map((name) => JSON.parse(fs.readFileSync(path.join(stylesRoot, name, 'style.json'), 'utf8')))
        .sort((a, b) => a.order - b.order)
        .map((x) => ({
          id: x.id,
          name: x.titleEn,
          group: parseInt(x.station),
          palette: x.palette,
          bgm: x.bgm,
          description: x.taglineEn,
          demo: x.demoTitleEn,
        }));
    return cache;
  }
  const file = (slug: string) => {
    if (!slugPattern.test(slug)) throw Error('Sai mã Explainer.');
    return path.join(root, slug + '.json');
  };
  const get = (slug: string) => readJson<SavedFilm | null>(file(slug), null);
  const list = () =>
    fs.existsSync(root)
      ? fs
          .readdirSync(root)
          .filter((n) => n.endsWith('.json') && slugPattern.test(n.slice(0, -5)))
          .map((n) => get(n.slice(0, -5))!)
          .sort((a, b) => b.updated.localeCompare(a.updated))
      : [];
  function check(slug: string, rev: string) {
    const p = get(slug);
    if (!p || p.revision !== rev) return 'Bản dựng đã thay đổi. Mở dự án và tạo lượt mới.';
    const f = p.film;
    validateFilm(f, styles());
    if (f.needsReview || f.scenes.some((s) => !s.text.trim() || /^\s*\[.*\]\s*$/.test(s.text)))
      return 'Viết đủ lời kể và duyệt kịch bản trước khi xuất.';
    if (f.voice === 'upload' && (!f.audio || !fs.existsSync(path.join(root, 'audio', f.audio))))
      return 'Thiếu bản ghi âm.';
    return '';
  }
  async function perform(r: Run, signal: AbortSignal, log: (s: string) => void) {
    const p = get(r.slug)!;
    const result = await renderFilm(admin, p.film, styles(), r, signal, log);
    const current = get(r.slug)!;
    current.results.unshift(result);
    atomicJson(file(r.slug), current);
  }
  const publications = () =>
    list().flatMap((p) =>
      p.results.map((v) => ({
        slug: p.slug + '-' + v.id,
        title: p.film.title + ' · ' + v.aspect,
        videoFileName: v.id + '.mp4',
        thumbnailFileName: v.id + '.jpg',
        artifacts: {
          video: {
            version: v.id,
            state: v.revision === p.revision ? ('current' as const) : ('stale' as const),
          },
        },
      })),
    );
  function mount(queue: Queue, auditionBusy: () => boolean) {
    const api = '/api/explainer/engine';
    router.use('/engine/factory', express.static(path.join(engine, 'factory')));
    router.use('/engine/node_modules/three', express.static(path.join(engine, 'node_modules/three')));
    function moduleText(file: string) {
      return fs
        .readFileSync(file, 'utf8')
        .replace(/(["'])\/(core\/runtime|node_modules\/three|styles)\//g, '$1' + api + '/$2/');
    }
    router.get('/engine/core/runtime/:module', (req, res) => {
      const name = req.params.module;
      if (!/^[\w-]+\.js$/.test(name)) return res.sendStatus(404);
      res.type('js').send(moduleText(path.join(engine, 'core/runtime', name)));
    });
    router.get('/engine/styles/:id/demo/index.html', (req, res) => {
      if (!styles().some((s) => s.id === req.params.id)) return res.sendStatus(404);
      res.type('html').send(moduleText(path.join(stylesRoot, req.params.id, 'demo/index.html')));
    });
    router.use('/engine/styles', express.static(stylesRoot));
    router.get('/styles', (_req, res) => res.json(styles()));
    router.get('/projects', (_req, res) => res.json(list()));
    router.post('/projects', (req, res) => {
      const {slug, film, base} = req.body;
      validateFilm(film, styles());
      const old = slug ? get(slug) : null;
      if (slug && (!old || base !== old.revision))
        return res.status(409).json({error: 'Bản lưu đã đổi ở cửa sổ khác. Tải lại hoặc lưu bản sao.'});
      const item: SavedFilm = {
        slug: slug || 'exp-' + randomUUID(),
        film,
        revision: revision(film),
        updated: new Date().toISOString(),
        results: old?.results || [],
      };
      atomicJson(file(item.slug), item);
      res.json(item);
    });
    router.post(
      '/audio',
      express.raw({type: ['audio/*', 'application/octet-stream'], limit: '40mb'}),
      (req, res) => {
        const buf = req.body;
        if (!Buffer.isBuffer(buf) || buf.length < 44) throw Error('Tệp âm thanh không hợp lệ.');
        const ext =
          buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WAVE'
            ? 'wav'
            : buf.toString('ascii', 0, 3) === 'ID3' || (buf[0] === 255 && (buf[1] & 224) === 224)
              ? 'mp3'
              : null;
        if (!ext) throw Error('Chỉ nhận WAV hoặc MP3.');
        const audio = randomUUID() + '.' + ext;
        fs.mkdirSync(path.join(root, 'audio'), {recursive: true});
        fs.writeFileSync(path.join(root, 'audio', audio), buf);
        res.json({audio});
      },
    );
    router.use('/audio', express.static(path.join(root, 'audio')));
    let previewBusy = false;
    router.get('/mix/:name', (req, res) => {
      if (!/^[a-f0-9]{24}\.wav$/.test(req.params.name)) return res.sendStatus(404);
      res.sendFile(path.join(root, 'cache', req.params.name));
    });
    router.post('/preview', (req, res, next) => {
      const f = req.body as Film;
      validateFilm(f, styles());
      if (f.needsReview || f.scenes.some((s) => !s.text.trim() || /^\s*\[.*\]\s*$/.test(s.text)))
        throw Error('Hoàn thiện và duyệt lời kể trước.');
      if (f.voice === 'upload' && !f.audio) throw Error('Thiếu bản ghi âm.');
      if (previewBusy || auditionBusy() || queue.active)
        throw Error('Máy đang bận. Thử lại khi hàng đợi trống.');
      previewBusy = true;
      const ctrl = new AbortController();
      res.on('close', () => ctrl.abort());
      void prepareAudio(admin, f, styles(), ctrl.signal, () => {})
        .then(({url, speech}) => res.json({url, speech}))
        .catch(next)
        .finally(() => {
          previewBusy = false;
        });
    });
    router.post('/article', (req, res) =>
      article(req.body.url)
        .then((text) => res.json({text}))
        .catch(() =>
          res
            .status(400)
            .json({error: 'Không đọc được bài viết công khai. Hãy dán văn bản vào mục Kịch bản.'}),
        ),
    );
    router.post('/draft', (req, res) =>
      draft(String(req.body.topic || ''), [120, 150, 180].includes(req.body.seconds) ? req.body.seconds : 150)
        .then((f) => res.json(f))
        .catch((e) => res.status(400).json({error: e.message})),
    );
    router.post('/render', (req, res) => {
      const {slug, base, aspects} = req.body;
      const error = check(slug, base);
      if (error || previewBusy || auditionBusy()) throw Error(error || 'Đang nghe thử giọng, hãy thử lại.');
      if (
        !Array.isArray(aspects) ||
        !aspects.length ||
        aspects.length > 2 ||
        new Set(aspects).size !== aspects.length ||
        aspects.some((a) => !['9:16', '16:9'].includes(a))
      )
        throw Error('Tỷ lệ không hợp lệ.');
      const p = get(slug)!;
      if (
        queue
          .all()
          .some(
            (r) =>
              r.slug === slug &&
              r.revision === base &&
              aspects.includes(r.aspect) &&
              ['running', 'queued'].includes(r.status),
          )
      )
        throw Error('Bản này đã có trong hàng đợi.');
      res
        .status(202)
        .json(
          aspects.map(
            (aspect) =>
              queue.add({
                slug,
                title: p.film.title + ' · ' + aspect,
                revision: base,
                action: 'render',
                stage: 'render',
                aspect,
              }).id,
          ),
        );
    });
    router.use(((e, _req, res, _next) => {
      res.status(400).json({error: e.message});
    }) as express.ErrorRequestHandler);
    return router;
  }
  return {mount, check, perform, publications,styles};
}
