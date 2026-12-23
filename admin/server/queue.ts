import {randomUUID} from 'node:crypto';
import type {Run} from '../shared/runs';
import {atomicJson, readJson} from './artifacts';

type Input = Pick<Run, 'slug' | 'title' | 'revision' | 'action' | 'stage' | 'frame' | 'concurrency'|'aspect'>;
const now = () => new Date().toISOString();
export class Queue {
  private rows: Run[];
  private worker?: AbortController;
  private busy = false;
  constructor(
    private file: string,
    private check: (r: Run) => string,
    private perform: (r: Run, signal: AbortSignal) => Promise<void>,
    private notify: (r?: Run) => void,
  ) {
    this.rows = readJson<Run[]>(file, []);
    let changed = false;
    for (const r of this.rows) {
      if (r.status === 'running' || r.status === 'queued') {
        r.status = r.status === 'running' ? 'interrupted' : 'blocked';
        r.message = 'Máy chủ vừa khởi động lại. Kiểm tra trước khi chạy lại.';
        r.endedAt = now();
        changed = true;
      }
    }
    if (changed) atomicJson(this.file, this.rows);
  }
  all() {
    return this.rows;
  }
  get active() {
    return this.rows.find((r) => r.status === 'running');
  }
  get pending() {
    return this.rows.filter((r) => r.status === 'queued');
  }
  private flush(r?: Run) {
    atomicJson(this.file, this.rows);
    this.notify(r ?? this.active);
  }
  add(input: Input) {
    if (
      this.rows.some(
        (r) =>
          (r.status === 'queued' || r.status === 'running') &&
          r.slug === input.slug &&
          r.aspect === input.aspect &&
          r.action === input.action &&
          r.revision === input.revision &&
          r.frame === input.frame,
      )
    )
      throw Error('Lượt này đã có trong hàng đợi.');
    const r: Run = {
      ...input,
      id: randomUUID(),
      status: 'queued',
      createdAt: now(),
      message: 'Đang chờ',
      logs: [],
      files: {},
    };
    this.rows.push(r);
    try {
      this.flush();
    } catch (e) {
      this.rows.pop();
      throw e;
    }
    void this.pump();
    return r;
  }
  move(id: string, direction: 'up' | 'down' | 'remove') {
    const list = this.pending;
    const i = list.findIndex((r) => r.id === id);
    if (i < 0) throw Error('Lượt này không còn chờ.');
    const r = list[i];
    if (direction === 'remove') {
      r.status = 'cancelled';
      r.endedAt = now();
      r.message = 'Đã bỏ khỏi hàng đợi';
    } else {
      const other = list[i + (direction === 'up' ? -1 : 1)];
      if (!other) throw Error('Đã đến cuối danh sách.');
      const a = this.rows.indexOf(r),
        b = this.rows.indexOf(other);
      [this.rows[a], this.rows[b]] = [other, r];
    }
    this.flush();
  }
  cancel(slug: string, id: string) {
    const r = this.active;
    if (!r || r.slug !== slug || r.id !== id || !this.worker)
      throw Error('Lượt chạy đã thay đổi. Hãy kiểm tra lại.');
    r.message = 'Đang dừng…';
    this.worker.abort();
    this.flush(r);
  }
  get cancelling() {
    return !!this.worker?.signal.aborted;
  }
  private async pump() {
    if (this.busy) return;
    this.busy = true;
    try {
      while (this.pending.length) {
        const r = this.pending[0];
        const ctrl = (this.worker = new AbortController());
        try {
          const issue = this.check(r);
          if (issue) {
            r.status = 'blocked';
            r.message = issue;
            continue;
          }
          r.status = 'running';
          r.startedAt = now();
          const steps = r.action === 'run' ? (['tts', 'thumbnail', 'render'] as const) : [r.action];
          for (const stage of steps.slice(steps.indexOf(r.stage))) {
            r.stage = stage;
            const problem = this.check(r);
            if (problem) {
              r.status = 'blocked';
              r.message = problem;
              break;
            }
            r.message = {tts: 'Đang tạo giọng', thumbnail: 'Đang dựng ảnh bìa', render: 'Đang dựng MP4'}[stage];
            this.flush(r);
            await this.perform(r, ctrl.signal);
            if (ctrl.signal.aborted) break;
          }
          if (r.status === 'running') {
            r.status = 'done';
            r.message = 'Hoàn tất';
          }
        } catch (e) {
          r.status = 'error';
          r.message = String(e).slice(0, 500);
        } finally {
          if (ctrl.signal.aborted) {
            r.status = 'cancelled';
            r.message = 'Đã dừng theo yêu cầu';
          }
          r.endedAt = now();
          this.worker = undefined;
          r.logs = r.logs.slice(-60).map((l) => l.slice(0, 400));
          this.flush(r);
        }
      }
    } catch (e) {
      console.error('Không thể lưu hàng đợi', e);
    } finally {
      this.busy = false;
    }
  }
}
