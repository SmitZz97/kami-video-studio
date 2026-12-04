import imaginationLite from '../projects/lv-imagination-premium-lite.json';
import { PremiumReview, SceneReview } from './PremiumControls';
import { commercialIssues } from './premium';
import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Player, type PlayerRef } from '@remotion/player';
import { Video } from './Video';
import {
  duration,
  FPS,
  HEIGHT,
  projectSchema,
  timeline,
  WIDTH,
  type Project,
  type Scene,
} from './project';
import './studio.css';

const names = {
  reveal: 'Появление',
  mirror: 'Отражение',
  notes: 'Ноты',
  close: 'Крупный план',
  end: 'Финал',
};
const picture = '.png,.jpg,.jpeg,.webp';
const sound = '.wav,.mp3,.m4a,.aac,.flac,.ogg';
const motion = '.mp4,.webm,.mov';
type Job = {
  id: string;
  progress: number;
  state: 'running' | 'done' | 'failed';
  error?: string;
  report?: { audio: { lufs: number | null; truePeakDbtp: number | null } };
};

async function api(url: string, options?: RequestInit) {
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || `Ошибка HTTP ${response.status}`);
  return result;
}

function App() {
  const [project, setProject] = useState<Project>();
  const [index, setIndex] = useState(0);
  const [job, setJob] = useState<Job>();
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const player = useRef<PlayerRef>(null);
  useEffect(() => {
    void api('/api/project')
      .then((data) => setProject(projectSchema.parse(data)))
      .catch((e) => setError(e.message));
  }, []);
  const jobId = job?.state === 'running' ? job.id : undefined;
  useEffect(() => {
    if (!jobId) return;
    const timer = setInterval(() => {
      void api('/api/render/' + jobId)
        .then(setJob)
        .catch((e) => {
          setError(e.message);
          setJob(undefined);
        });
    }, 1200);
    return () => clearInterval(timer);
  }, [jobId]);
  function update(change: Partial<Project>) {
    setProject((p) => p && { ...p, ...change });
  }
  function changeScene(i: number, change: Partial<Scene>) {
    setProject(
      (p) =>
        p && {
          ...p,
          scenes: p.scenes.map((s, j) => (j === i ? { ...s, ...change } : s)),
        },
    );
  }
  async function upload(file: File, apply: (name: string) => void) {
    const body = new FormData();
    body.append('file', file);
    setBusy('Загрузка материала');
    setError('');
    setMessage('');
    try {
      const result = await api('/api/assets', { method: 'POST', body });
      apply(result.name);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }
  async function submit(render: boolean) {
    if (!project) return;
    setError('');
    setMessage('');
    setBusy(render ? 'Запуск рендера' : 'Сохранение');
    try {
      const valid = projectSchema.safeParse(project);
      if (!valid.success)
        throw new Error(valid.error.issues.map((i) => i.message).join('. '));
      const body = JSON.stringify(valid.data);
      const headers = { 'Content-Type': 'application/json' };
      await api('/api/project', { method: 'PUT', headers, body });
      if (render) {
        const issues = commercialIssues(valid.data);
        if (issues.length) throw new Error(issues.join('. '));
        setJob(await api('/api/render', { method: 'POST', headers, body }));
      } else setMessage('JSON сохранён');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }
  function downloadConfig() {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(project, null, 2)], {
        type: 'application/json',
      }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = 'kami-project.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importConfig(file: File) {
    setError('');
    try {
      setProject(projectSchema.parse(JSON.parse(await file.text())));
      setIndex(0);
      setMessage('JSON загружен в редактор');
    } catch (e) {
      setError((e as Error).message);
    }
  }
  if (!project)
    return (
      <main className="loading" role="status">
        {error || 'Загрузка студии…'}
      </main>
    );
  const scene = project.scenes[index];
  const frames = duration(project);
  const entries = timeline(project);
  function seekScene(i: number) {
    const { start, cue } = entries[i];
    setIndex(i);
    player.current?.seekTo(start + Math.floor((cue[0] + cue[1] - 1) / 2));
  }
  const total = (frames / FPS).toLocaleString('ru', {
    maximumFractionDigits: 2,
  });
  const displayName = (file?: string) =>
    file?.startsWith('demo-')
      ? 'Демо-материал'
      : file
        ? 'Файл загружен'
        : 'Выбрать файл';
  return (
    <>
      <header className="topbar">
        <div className="identity">
          <span className="mark" aria-hidden="true">
            K
          </span>
          <strong>
            KAMI <span>VIDEO STUDIO</span>
          </strong>
        </div>
        <div className="actions">
          <button onClick={() => void submit(false)} disabled={!!busy}>
            Сохранить проект
          </button>
          <button
            className="primary"
            onClick={() => void submit(true)}
            disabled={!!busy || job?.state === 'running'}
          >
            Рендер MP4
          </button>
        </div>
      </header>
      <main className="workspace">
        <div className="heading">
          <div>
            <p className="breadcrumb">РЕДАКТОР ВИДЕО</p>
            <h1>{project.title || 'Новый ролик'}</h1>
          </div>
          <span className="spec">
            1080 × 1920 <i /> 30 FPS <i /> {total} с
          </span>
        </div>
        {(message || busy || error || job) && (
          <div
            className={`status ${error || job?.state === 'failed' ? 'error' : ''}`}
            role="status"
          >
            {error ||
              busy ||
              message ||
              (job?.state === 'running'
                ? `Рендеринг · ${job.progress}%`
                : job?.state === 'failed'
                  ? job.error
                  : 'MP4 готов')}
            {job?.state === 'running' && (
              <progress max="100" value={job.progress} />
            )}
            {job?.state === 'done' && (
              <a href={`/api/render/${job.id}/mp4`}>Скачать MP4</a>
            )}
          </div>
        )}
        <div className="layout">
          <section className="preview panel" aria-label="Предпросмотр">
            <div className="panelTitle">
              <h2>Предпросмотр</h2>
              <span>9:16</span>
            </div>
            <div className="monitor">
              <Player
                ref={player}
                component={Video}
                inputProps={{ project, assetBase: '/assets/', audio: true }}
                durationInFrames={frames}
                compositionWidth={WIDTH}
                compositionHeight={HEIGHT}
                fps={FPS}
                controls
                style={{ width: '100%', aspectRatio: '9 / 16' }}
              />
            </div>
            <div className="timeline" aria-label="Сцены">
              {entries.map((entry, i) => (
                <button
                  className={i === index ? 'active' : ''}
                  key={i}
                  aria-pressed={i === index}
                  onClick={() => seekScene(i)}
                >
                  <strong>{names[entry.kind]}</strong>
                  <small>
                    {(entry.start / FPS).toLocaleString('ru', {
                      maximumFractionDigits: 2,
                    })}{' '}
                    с
                  </small>
                </button>
              ))}
            </div>
          </section>
          <div className="editor">
            <section className="panel form">
              <div className="panelTitle">
                <h2>Проект</h2>
                <span>
                  {project.demo
                    ? 'Демонстрационный режим'
                    : project.premiumMode === 'lite'
                      ? 'Premium Lite'
                      : 'Premium Video'}
                </span>
              </div>
              <div className="fields">
                <label>
                  Название аромата
                  <input
                    maxLength={72}
                    value={project.title}
                    onChange={(e) => update({ title: e.target.value })}
                  />
                </label>
                <label>
                  Надпись в финале
                  <input
                    maxLength={54}
                    value={project.cta}
                    onChange={(e) => update({ cta: e.target.value })}
                  />
                </label>
                <label>
                  Telegram
                  <input
                    maxLength={32}
                    value={project.telegram}
                    onChange={(e) => update({ telegram: e.target.value })}
                  />
                </label>
                <div className="toggles">
                  <label>
                    <input
                      type="checkbox"
                      checked={project.subtitles}
                      onChange={(e) => update({ subtitles: e.target.checked })}
                    />{' '}
                    Субтитры
                  </label>
                  <label>
                    <input
                      type="checkbox"
                      checked={project.demo}
                      onChange={(e) => {
                        if (e.target.checked) {
                          update({ demo: true });
                          return;
                        }
                        update({
                          demo: false,
                          premiumMode: 'lite',
                          assets: Object.fromEntries(
                            Object.entries(project.assets).filter(
                              ([, name]) => !name?.startsWith('demo-'),
                            ),
                          ),
                          scenes: project.scenes.map((s) =>
                            s.background?.startsWith('demo-')
                              ? {
                                  ...s,
                                  background: undefined,
                                  media: undefined,
                                  approval: undefined,
                                }
                              : s,
                          ),
                        });
                      }}
                    />{' '}
                    Маркировка демо
                  </label>
                </div>
                {!project.demo && (
                  <label>
                    Режим монтажа
                    <select
                      value={project.premiumMode}
                      onChange={(e) =>
                        update({
                          premiumMode: e.target.value as Project['premiumMode'],
                        })
                      }
                    >
                      <option value="lite">Premium Lite · фото и видео</option>
                      <option value="video">
                        Premium Video · внешние клипы
                      </option>
                    </select>
                  </label>
                )}
                <div className="json">
                  <button
                    onClick={() => {
                      setProject(projectSchema.parse(imaginationLite));
                      setIndex(0);
                      setMessage('Шаблон Imagination открыт');
                      setError('');
                    }}
                  >
                    Шаблон Imagination Lite
                  </button>
                  <button onClick={downloadConfig}>Скачать JSON</button>
                  <label className="fileButton">
                    Открыть JSON
                    <input
                      type="file"
                      accept=".json"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void importConfig(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            </section>
            <section className="panel form">
              <div className="panelTitle">
                <h2>Сценарий</h2>
                <select
                  aria-label="Активная сцена"
                  value={index}
                  onChange={(e) => seekScene(+e.target.value)}
                >
                  {project.scenes.map((s, i) => (
                    <option key={i} value={i}>
                      {i + 1}. {names[s.kind]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="fields">
                <label>
                  Реплика и субтитр
                  <textarea
                    maxLength={120}
                    rows={2}
                    value={scene.text}
                    onChange={(e) =>
                      changeScene(index, { text: e.target.value })
                    }
                  />
                </label>
                <div className="grid thirds">
                  <label>
                    Длина, кадры
                    <input
                      type="number"
                      min={15}
                      max={1800}
                      step={1}
                      value={scene.frames}
                      onChange={(e) => {
                        const n = e.target.valueAsNumber;
                        if (!Number.isInteger(n) || n < 15 || n > 1800) return;
                        changeScene(index, {
                          frames: n,
                          cue: [
                            Math.min(scene.cue[0], n - 1),
                            Math.min(scene.cue[1], n),
                          ],
                        });
                      }}
                    />
                  </label>
                  <label>
                    Текст с кадра
                    <input
                      type="number"
                      min={0}
                      max={scene.cue[1] - 1}
                      value={scene.cue[0]}
                      onChange={(e) => {
                        const n = e.target.valueAsNumber;
                        if (Number.isInteger(n) && n >= 0 && n < scene.cue[1])
                          changeScene(index, { cue: [n, scene.cue[1]] });
                      }}
                    />
                  </label>
                  <label>
                    До кадра
                    <input
                      type="number"
                      min={scene.cue[0] + 1}
                      max={scene.frames}
                      value={scene.cue[1]}
                      onChange={(e) => {
                        const n = e.target.valueAsNumber;
                        if (
                          Number.isInteger(n) &&
                          n > scene.cue[0] &&
                          n <= scene.frames
                        )
                          changeScene(index, { cue: [scene.cue[0], n] });
                      }}
                    />
                  </label>
                </div>
                <div className="asset">
                  <span>
                    {project.demo || project.premiumMode === 'lite'
                      ? 'Фон сцены'
                      : 'Видеоклип сцены'}
                    <small>{displayName(scene.background)}</small>
                  </span>
                  <label className="fileButton">
                    Загрузить
                    <input
                      aria-label="Загрузить фон сцены"
                      type="file"
                      accept={
                        project.demo
                          ? picture + ',' + motion
                          : project.premiumMode === 'lite'
                            ? picture + ',.mp4,.webm'
                            : '.mp4,.webm'
                      }
                      disabled={!!busy}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f)
                          void upload(f, (name) =>
                            changeScene(index, {
                              background: name,
                              media: /\.(mp4|mov|webm)$/i.test(name)
                                ? 'video'
                                : 'image',
                              ...(/\.(mp4|mov|webm)$/i.test(name)
                                ? { productLayer: false, reflection: false }
                                : {}),
                            }),
                          );
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {scene.background && (
                    <button
                      aria-label="Убрать фон"
                      onClick={() =>
                        changeScene(index, {
                          background: undefined,
                          media: undefined,
                        })
                      }
                    >
                      ×
                    </button>
                  )}
                </div>
                {!project.demo && (
                  <SceneReview
                    project={project}
                    index={index}
                    update={update}
                    changeScene={changeScene}
                  />
                )}
              </div>
            </section>
            <section className="panel form">
              <div className="panelTitle">
                <h2>Материалы</h2>
              </div>
              <div className="fields assets">
                {(
                  [
                    [
                      'bottle',
                      project.demo
                        ? 'Фото флакона'
                        : 'Референс флакона / фото ChatGPT',
                      picture,
                    ],
                    ['logo', 'Логотип', picture],
                    ['voice', 'Озвучка', sound],
                    ['music', 'Музыка', sound],
                    ['effects', 'Звуковые эффекты', sound],
                  ] as const
                ).map(([key, label, accept]) => (
                  <div className="asset" key={key}>
                    <span>
                      {label}
                      <small>{displayName(project.assets[key])}</small>
                    </span>
                    <label className="fileButton">
                      Загрузить
                      <input
                        type="file"
                        aria-label={`Загрузить: ${label}`}
                        accept={accept}
                        disabled={!!busy}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f)
                            void upload(f, (name) =>
                              setProject(
                                (p) =>
                                  p && {
                                    ...p,
                                    assets: { ...p.assets, [key]: name },
                                    ...(key === 'bottle'
                                      ? { productPhotoConfirmed: false }
                                      : {}),
                                    ...(key === 'voice'
                                      ? {
                                          voiceSource: undefined,
                                          voiceApproval: undefined,
                                        }
                                      : {}),
                                  },
                              ),
                            );
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {project.assets[key] && (
                      <button
                        aria-label={`Убрать: ${label}`}
                        onClick={() =>
                          update({
                            assets: { ...project.assets, [key]: undefined },
                            ...(key === 'bottle'
                              ? { productPhotoConfirmed: false }
                              : {}),
                          })
                        }
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                {!project.demo && project.assets.bottle && (
                  <img
                    className="material-reference"
                    alt="Референс флакона"
                    src={'/assets/' + encodeURIComponent(project.assets.bottle)}
                  />
                )}
              </div>
            </section>
            {!project.demo && (
              <PremiumReview
                project={project}
                index={index}
                update={update}
                changeScene={changeScene}
              />
            )}
          </div>
        </div>
      </main>
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
