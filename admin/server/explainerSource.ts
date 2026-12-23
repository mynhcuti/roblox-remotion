import https from 'node:https';
import {lookup} from 'node:dns/promises';
import {isIP} from 'node:net';
import ipaddr from 'ipaddr.js';
import {Parser} from 'htmlparser2';
import {examples, newFilm, storyboard} from '../shared/explainer';

// Resolve once and pin a public IPv4 address on every hop, including redirects.
async function loadHtml(url: string, hops = 0): Promise<string> {
  const u = new URL(url);
  if (
    u.protocol !== 'https:' ||
    u.port ||
    u.username ||
    u.password ||
    isIP(u.hostname) ||
    u.hostname.includes(':') ||
    hops > 3
  )
    throw Error('Chỉ nhận bài viết HTTPS công khai.');
  const {address} = await lookup(u.hostname, {family: 4});
  if (ipaddr.parse(address).range() !== 'unicast') throw Error('Địa chỉ không công khai.');
  return new Promise<string>((resolve, reject) => {
    const request = https.get(
      u,
      {family: 4, lookup: (_name, _options, cb) => cb(null, address, 4), signal: AbortSignal.timeout(12000)},
      (res) => {
        res.on('error', reject);
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400 && res.headers.location) {
          res.destroy();
          try {
            resolve(loadHtml(new URL(res.headers.location, u).href, hops + 1));
          } catch (err) {
            reject(err);
          }
          return;
        }
        if (res.statusCode !== 200 || !res.headers['content-type']?.includes('text/html')) {
          res.destroy();
          reject(Error('Không đọc được bài viết HTML. Hãy dán nội dung.'));
          return;
        }
        let buffer = '';
        res.setEncoding('utf8');
        res.on('data', (s) => {
          buffer += s;
          if (buffer.length > 2400000) {
            reject(Error('Bài viết quá lớn.'));
            res.destroy();
          }
        });
        res.on('end', () => resolve(buffer));
      },
    );
    request.on('error', reject);
  });
}
export async function article(url: string): Promise<string> {
  const html = await loadHtml(url);
  const lines: string[] = [];
  let p = '',
    inside = false;
  const parser = new Parser({
    onopentag(name) {
      if (name === 'p') {
        inside = true;
        p = '';
      }
    },
    ontext(value) {
      if (inside) p += value;
    },
    onclosetag(name) {
      if (name === 'p') {
        inside = false;
        if (p.trim().length >= 40) lines.push(p.trim().replace(/\s+/g, ' '));
      }
    },
  });
  parser.end(html);
  if (!lines.length) throw Error('Không tìm thấy nội dung đoạn văn. Hãy dán kịch bản.');
  return lines.join('\n').slice(0, 60000);
}
export async function draft(topic: string, seconds: number) {
  const title = topic.trim().slice(0, 120);
  if (!title) throw Error('Nhập chủ đề.');
  const ready = examples.find((x) => x.title.toLowerCase() === title.toLowerCase());
  if (ready) return newFilm(ready);
  const base = 'http://127.0.0.1:11434';
  let model = process.env.EXPLAINER_OLLAMA_MODEL;
  if (!model) {
    try {
      const list = await fetch(base + '/api/tags', {signal: AbortSignal.timeout(1500)});
      model = (await list.json()).models?.[0]?.name;
    } catch {
      /* Local writer is optional. */
    }
  }
  if (model) {
    const response = await fetch(base + '/api/generate', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      signal: AbortSignal.timeout(180000),
      body: JSON.stringify({
        model,
        stream: false,
        prompt:
          'Viết lời kể video giải thích bằng tiếng Việt về ' +
          JSON.stringify(title) +
          '. Khoảng ' +
          Math.round(seconds / 4) +
          ' dòng, mỗi dòng 11–15 tiếng. Mở bằng câu hỏi bất ngờ, giải thích cơ chế qua ví dụ, kết lại bằng câu trả lời cụ thể. Chỉ trả lời bằng lời kể, mỗi cảnh một dòng, không đánh số, không ghi chú.',
      }),
    });
    const script = (await response.json()).response;
    if (typeof script !== 'string' || !script.trim()) throw Error('Mô hình cục bộ chưa trả về kịch bản.');
    const scenes = storyboard(script);
    if (scenes.length > 100) throw Error('Kịch bản dài hơn 100 cảnh.');
    return {
      ...newFilm(),
      title,
      scenes,
      needsReview: true,
      reviewReason: 'Bản viết bằng ' + model + '. Hãy kiểm tra thông tin trước khi duyệt.',
    };
  }
  return {
    ...newFilm(),
    title,
    style: 'clean-vector-explainer',
    needsReview: true,
    reviewReason: 'Chưa có mô hình Ollama. Đây là dàn ý cần viết lời kể và duyệt trước khi xuất.',
    scenes: storyboard(
      [
        title,
        '[Đặt vấn đề bằng một tình huống bất ngờ.]',
        '[Giải thích cơ chế đầu tiên.]',
        '[Minh họa bằng một ví dụ cụ thể.]',
        '[Nêu điều thường bị hiểu sai.]',
        '[Kết bằng câu trả lời cho câu hỏi mở đầu.]',
      ].join('\n'),
    ),
  };
}
