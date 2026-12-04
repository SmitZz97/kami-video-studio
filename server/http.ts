import express from 'express';
import multer from 'multer';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import demo from '../projects/demo.json';
import { projectSchema } from '../src/project';
import { dataDir, demoDir, exportsDir, initStorage, uploadDir } from './assets';
import { ffprobe } from './process';
import { hardware } from './hardware';
import { sileroConfigured, speechRequest, synthesize } from './silero';
import { commercialIssues } from '../src/premium';
import { render } from './render';

const current = join(dataDir, 'project.json');
const kinds: Record<string, string> = {
  '.png': 'png',
  '.jpg': 'mjpeg',
  '.jpeg': 'mjpeg',
  '.webp': 'webp',
  '.mp4': 'video',
  '.webm': 'video',
  '.mov': 'video',
  '.wav': 'audio',
  '.mp3': 'audio',
  '.m4a': 'audio',
  '.aac': 'audio',
  '.flac': 'audio',
  '.ogg': 'audio',
};

export async function start(port = 3000, host = '127.0.0.1') {
  await initStorage();
  const app = express();
  const server = createServer(app);
  const storage = multer.diskStorage({
    destination: uploadDir,
    filename: (_req, file, cb) =>
      cb(null, randomUUID() + extname(file.originalname).toLowerCase()),
  });
  const upload = multer({
    storage,
    limits: { fileSize: 200 * 1024 * 1024, files: 1, fields: 0 },
    fileFilter: (_req, file, cb) => {
      const supported = Object.hasOwn(
        kinds,
        extname(file.originalname).toLowerCase(),
      );
      if (supported) cb(null, true);
      else cb(new Error('Формат материала не поддерживается'));
    },
  });
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  });
  app.use('/assets', express.static(demoDir), express.static(uploadDir));
  app.use('/api', express.json({ limit: '128kb' }), (req, res, next) => {
    const origin = req.get('origin');
    if (
      req.method !== 'GET' &&
      origin &&
      new URL(origin).host !== req.get('host')
    ) {
      res.status(403).json({ error: 'Запрос с другого сайта запрещён' });
      return;
    }
    next();
  });
  app.get('/api/hardware', async (_req, res) => res.json(await hardware()));
  app.get('/api/silero', (_req, res) =>
    res.json({ configured: sileroConfigured() }),
  );
  let synthesizing = false;
  app.post('/api/silero', async (req, res) => {
    if (synthesizing) {
      res.status(409).json({ error: 'Дождитесь окончания синтеза' });
      return;
    }
    const input = speechRequest.parse(req.body);
    synthesizing = true;
    try {
      res.json({ name: await synthesize(input) });
    } finally {
      synthesizing = false;
    }
  });
  app.get('/api/project', async (_req, res) => {
    try {
      res.json(
        projectSchema.parse(JSON.parse(await readFile(current, 'utf8'))),
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      res.json(demo);
    }
  });
  app.put('/api/project', async (req, res) => {
    const project = projectSchema.parse(req.body);
    const temp = current + '.' + randomUUID();
    try {
      await writeFile(temp, JSON.stringify(project, null, 2) + '\n');
      await rename(temp, current);
    } finally {
      await rm(temp, { force: true });
    }
    res.json(project);
  });
  app.post('/api/assets', upload.single('file'), async (req, res) => {
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Выберите файл' });
      return;
    }
    try {
      const { stdout } = await ffprobe([
        '-show_entries',
        'stream=codec_type,codec_name',
        '-of',
        'json',
        file.path,
      ]);
      const streams: { codec_type: string; codec_name: string }[] =
        JSON.parse(stdout).streams;
      const kind = kinds[extname(file.filename)];
      if (
        !streams.some((stream) =>
          kind === 'audio' || kind === 'video'
            ? stream.codec_type === kind
            : stream.codec_name === kind,
        )
      ) {
        throw new Error('Содержимое файла не соответствует формату');
      }
      res.json({ name: file.filename });
    } catch (error) {
      await rm(file.path, { force: true });
      throw error;
    }
  });
  let active = false;
  type Job = {
    id: string;
    progress: number;
    state: 'running' | 'done' | 'failed';
    report?: Awaited<ReturnType<typeof render>>;
    error?: string;
  };
  const jobs = new Map<string, Job>();
  app.post('/api/render', (req, res) => {
    if (active) {
      res.status(409).json({ error: 'Дождитесь окончания текущего рендера' });
      return;
    }
    const project = projectSchema.parse(req.body);
    const issues = commercialIssues(project);
    if (issues.length) {
      res.status(400).json({ error: issues.join('. ') });
      return;
    }
    const id = randomUUID();
    const job: Job = { id, progress: 0, state: 'running' };
    const address = server.address();
    if (!address || typeof address === 'string')
      throw new Error('Сервер не запущен');
    active = true;
    jobs.set(id, job);
    res.status(202).json(job);
    void render(
      project,
      `http://127.0.0.1:${address.port}/assets/`,
      join(exportsDir, id + '.mp4'),
      (p) => {
        job.progress = p;
      },
    )
      .then((report) => {
        job.report = report;
        job.state = 'done';
      })
      .catch((error) => {
        job.state = 'failed';
        job.error = String(error.message ?? error);
      })
      .finally(() => {
        active = false;
      });
  });
  app.get('/api/render/:id', (req, res) => {
    const job = jobs.get(req.params.id);
    if (!job) {
      res.sendStatus(404);
      return;
    }
    res.json(job);
  });
  app.get('/api/render/:id/mp4', (req, res) => {
    if (!/^[a-f0-9-]{36}$/.test(req.params.id)) {
      res.sendStatus(404);
      return;
    }
    res.download(join(exportsDir, req.params.id + '.mp4'), 'KAMI_video.mp4');
  });
  app.use(express.static(resolve('dist')));
  app.use(
    (
      error: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      res.status(400).json({ error: error.message });
    },
  );
  await new Promise<void>((ok, fail) => {
    server.once('error', fail);
    server.listen(port, host, ok);
  });
  return server;
}
