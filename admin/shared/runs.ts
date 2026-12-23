export type Stage = 'tts' | 'thumbnail' | 'render';
export type Run = {
  id: string;
  aspect?: '9:16'|'16:9';
  slug: string;
  title: string;
  revision: string;
  action: Stage | 'run';
  stage: Stage;
  status: 'queued' | 'running' | 'done' | 'error' | 'cancelled' | 'interrupted' | 'blocked';
  createdAt: string;
  startedAt?: string;
  endedAt?: string;
  frame?: number;
  concurrency?: number;
  message: string;
  logs: string[];
  files: Partial<Record<Stage|'srt'|'mix', string>>;
};
