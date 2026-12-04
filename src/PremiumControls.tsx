import React from 'react';
import { useEffect, useState } from 'react';
import { assetUrl, type Project, type Scene } from './project';
import {
  commercialIssues,
  hasSceneMedia,
  sceneApproved,
  sceneRevision,
  voiceRevision,
} from './premium';

const assetBase = '/assets/';
type Device = {
  cpu: string;
  logicalCores: number;
  ramGiB: number;
  gpus: { name: string; vramMiB: number | null }[];
  models: { speech: string; video: string; preferred: string };
};
type Props = {
  project: Project;
  index: number;
  update: (value: Partial<Project>) => void;
  changeScene: (index: number, value: Partial<Scene>) => void;
};

const gains = { voice: 'Голос', music: 'Музыка', effects: 'Эффекты' } as const;
const roles = {
  logo: 'Логотип',
  bottle: 'Референс флакона',
  voice: 'Озвучка',
  music: 'Музыка',
  effects: 'Эффекты',
} as const;

export function SceneReview({ project, index, changeScene }: Props) {
  const scene = project.scenes[index];
  return (
    <>
      <div className="grid thirds">
        <label>
          Обрезка с кадра
          <input
            type="number"
            min={0}
            max={108000}
            value={scene.trim}
            onChange={(e) => {
              const n = e.target.valueAsNumber;
              if (Number.isInteger(n) && n >= 0 && n <= 108000)
                changeScene(index, { trim: n });
            }}
          />
        </label>
        <label>
          Наплыв, кадры
          <input
            type="number"
            min={0}
            max={24}
            value={scene.transition}
            disabled={index === 0}
            onChange={(e) => {
              const n = e.target.valueAsNumber;
              if (Number.isInteger(n) && n >= 0 && n <= 24)
                changeScene(index, { transition: n });
            }}
          />
        </label>
      </div>
      <div className="grid thirds">
        {(
          [
            ['exposure', 'Экспозиция', -1, 1],
            ['contrast', 'Контраст', 0.75, 1.35],
            ['saturation', 'Насыщенность', 0, 1.5],
          ] as const
        ).map(([key, label, min, max]) => (
          <label key={key}>
            {label} {scene.grade[key].toFixed(2)}
            <input
              type="range"
              min={min}
              max={max}
              step=".01"
              value={scene.grade[key]}
              onChange={(e) =>
                changeScene(index, {
                  grade: { ...scene.grade, [key]: e.target.valueAsNumber },
                })
              }
            />
          </label>
        ))}
      </div>
      {project.premiumMode === 'lite' && scene.media === 'image' && (
        <div className="fields">
          <label>
            Камера
            <select
              value={scene.camera}
              onChange={(e) =>
                changeScene(index, {
                  camera: e.target.value as Scene['camera'],
                })
              }
            >
              <option value="still">Статичный кадр</option>
              <option value="push">Мягкое приближение</option>
              <option value="pull">Мягкий отъезд</option>
              <option value="slide">Боковое движение</option>
            </select>
          </label>
          <div className="toggles">
            <label>
              <input
                type="checkbox"
                checked={scene.light}
                onChange={(e) =>
                  changeScene(index, { light: e.target.checked })
                }
              />{' '}
              Мягкий свет
            </label>
            <label>
              <input
                type="checkbox"
                checked={scene.productLayer}
                onChange={(e) =>
                  changeScene(index, { productLayer: e.target.checked })
                }
              />{' '}
              Слой фото флакона
            </label>
            {scene.productLayer && (
              <label>
                <input
                  type="checkbox"
                  checked={scene.reflection}
                  onChange={(e) =>
                    changeScene(index, { reflection: e.target.checked })
                  }
                />{' '}
                Отражение
              </label>
            )}
          </div>
        </div>
      )}
      <div className="json">
        <button
          disabled={
            !hasSceneMedia(scene, project) || sceneApproved(scene, project)
          }
          onClick={() =>
            changeScene(index, { approval: sceneRevision(scene, project) })
          }
        >
          Утвердить сцену
        </button>
        <small>
          {sceneApproved(scene, project)
            ? 'Текущая версия утверждена'
            : 'Ожидает утверждения'}
        </small>
      </div>
    </>
  );
}

export function PremiumReview({ project, index, update }: Props) {
  const [configured, setConfigured] = useState(false);
  const [text, setText] = useState(() =>
    project.scenes.map((s) => s.text).join('\n'),
  );
  const [speaker, setSpeaker] = useState('ru_dmitriy');
  const [tempo, setTempo] = useState(1);
  const [sample, setSample] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [device, setDevice] = useState<Device>();
  useEffect(() => {
    fetch('/api/silero')
      .then((r) => r.json())
      .then((r) => setConfigured(r.configured === true))
      .catch(() => {});
  }, []);
  const activeMaterials = new Map<string, string>();
  for (const key of Object.keys(roles) as (keyof typeof roles)[]) {
    const name = project.assets[key];
    if (name) activeMaterials.set(name, roles[key]);
  }
  project.scenes.forEach((scene, i) => {
    if (scene.background)
      activeMaterials.set(scene.background, `Сцена ${i + 1}`);
  });
  const issues = commercialIssues(project);
  const approved =
    Boolean(project.assets.voice) &&
    project.voiceApproval === voiceRevision(project);

  async function generate() {
    setBusy(true);
    setMessage('');
    setSample(undefined);
    try {
      const result = await fetch('/api/silero', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text, speaker, tempo }),
      });
      const response = await result.json();
      if (!result.ok) throw new Error(response.error);
      setSample(response.name);
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function evidence(name: string, key: 'terms' | 'evidence', value: string) {
    const record = project.licenses[name] ?? { terms: '', evidence: '' };
    const next = { ...record, [key]: value };
    update({ licenses: { ...project.licenses, [name]: next } });
  }
  return (
    <>
      <section className="panel form">
        <div className="panelTitle">
          <h2>Звук и согласование</h2>
        </div>
        <div className="fields">
          <div className="grid thirds">
            {(Object.keys(gains) as (keyof typeof gains)[]).map((key) => (
              <label key={key}>
                {gains[key]} · {Math.round(project.mix[key] * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step=".01"
                  value={project.mix[key]}
                  onChange={(e) =>
                    update({
                      mix: { ...project.mix, [key]: e.target.valueAsNumber },
                    })
                  }
                />
              </label>
            ))}
          </div>
          <label>
            Источник озвучки
            <select
              value={project.voiceSource ?? ''}
              onChange={(e) =>
                update({
                  voiceSource: (e.target.value ||
                    undefined) as Project['voiceSource'],
                })
              }
            >
              <option value="">Выберите источник</option>
              <option value="recording">Запись диктора</option>
              <option value="silero-cis">Silero v5_cis_base</option>
              <option value="elevenlabs">
                Ранее полученный файл ElevenLabs
              </option>
            </select>
          </label>
          {project.assets.voice && (
            <>
              <audio
                className="audio-preview"
                aria-label="Прослушать озвучку"
                src={assetUrl(assetBase, project.assets.voice)}
                controls
                preload="metadata"
              />
              <div className="json">
                <button
                  disabled={approved || !project.voiceSource}
                  onClick={() =>
                    update({ voiceApproval: voiceRevision(project) })
                  }
                >
                  Утвердить озвучку
                </button>
                <small>
                  {approved ? 'Озвучка утверждена' : 'Ожидает утверждения'}
                </small>
              </div>
            </>
          )}
          <details>
            <summary>Локальная проба Silero</summary>
            <div className="fields">
              <label>
                Текст с ударениями
                <textarea
                  rows={3}
                  maxLength={2000}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </label>
              <div className="json">
                <button onClick={() => setText(project.scenes[index].text)}>
                  Взять реплику сцены
                </button>
                <select
                  aria-label="Голос Silero"
                  value={speaker}
                  onChange={(e) => setSpeaker(e.target.value)}
                >
                  <option value="ru_dmitriy">Дмитрий</option>
                  <option value="ru_anatoliy">Анатолий</option>
                  <option value="ru_bogdan">Богдан</option>
                  <option value="ru_larisa">Лариса</option>
                  <option value="ru_zhadyra">Жадыра</option>
                </select>
              </div>
              <label>
                Темп · {tempo.toFixed(2)}×
                <input
                  type="range"
                  min=".75"
                  max="1.25"
                  step=".05"
                  value={tempo}
                  onChange={(e) => setTempo(e.target.valueAsNumber)}
                />
              </label>
              <button
                disabled={!configured || busy || !text.trim()}
                onClick={() => void generate()}
              >
                {busy ? 'Синтез…' : 'Создать пробу'}
              </button>
              {!configured && (
                <small>
                  Для синтеза укажите локальный файл модели по инструкции.
                  Готовый WAV можно импортировать вручную.
                </small>
              )}
              {message && <small role="alert">{message}</small>}
              {sample && (
                <>
                  <audio
                    className="audio-preview"
                    aria-label="Прослушать пробу Silero"
                    src={assetUrl(assetBase, sample)}
                    controls
                  />
                  <a href={assetUrl(assetBase, sample)} download>
                    Скачать WAV
                  </a>
                  <button
                    onClick={() =>
                      update({
                        assets: { ...project.assets, voice: sample },
                        voiceSource: 'silero-cis',
                        voiceApproval: undefined,
                        licenses: {
                          ...project.licenses,
                          [sample]: {
                            terms: 'MIT — Silero v5_cis_base',
                            evidence:
                              'https://github.com/snakers4/silero-models/blob/master/LICENSE_CIS',
                          },
                        },
                      })
                    }
                  >
                    Использовать как дорожку
                  </button>
                </>
              )}
            </div>
          </details>
        </div>
      </section>
      <section className="panel form">
        <div className="panelTitle">
          <h2>Права на материалы и экспорт</h2>
        </div>
        <div className="fields">
          {[...activeMaterials].map(([name, label]) => (
            <fieldset key={name} className="license-record">
              <legend>{label}</legend>
              <label>
                Лицензия или тип разрешения
                <input
                  maxLength={150}
                  value={project.licenses[name]?.terms ?? ''}
                  onChange={(e) => evidence(name, 'terms', e.target.value)}
                />
              </label>
              <label>
                Ссылка или номер документа
                <input
                  maxLength={300}
                  value={project.licenses[name]?.evidence ?? ''}
                  onChange={(e) => evidence(name, 'evidence', e.target.value)}
                />
              </label>
            </fieldset>
          ))}
          {project.premiumMode === 'lite' && (
            <label className="toggles">
              <input
                type="checkbox"
                checked={project.productPhotoConfirmed}
                disabled={!project.assets.bottle}
                onChange={(e) =>
                  update({ productPhotoConfirmed: e.target.checked })
                }
              />
              Подтверждаю, что загружено фото подлинного флакона
            </label>
          )}
          <label className="toggles">
            <input
              type="checkbox"
              checked={project.rightsConfirmed}
              onChange={(e) => update({ rightsConfirmed: e.target.checked })}
            />
            Проверил разрешение на коммерческое использование для каждого файла
          </label>
          {issues.length ? (
            <details>
              <summary>Экспорт заблокирован · {issues.length}</summary>
              <ul>
                {issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </details>
          ) : (
            <small>Обязательные материалы и утверждения добавлены</small>
          )}
        </div>
      </section>
      <section className="panel form">
        <div className="panelTitle">
          <h2>Локальное оборудование</h2>
        </div>
        <div className="fields">
          <button
            onClick={() =>
              void fetch('/api/hardware')
                .then((r) => {
                  if (!r.ok)
                    throw new Error('Диагностика оборудования недоступна');
                  return r.json();
                })
                .then(setDevice)
                .catch((error) => setMessage(error.message))
            }
          >
            Проверить компьютер
          </button>
          {device && (
            <div>
              <p>
                {device.cpu} · {device.logicalCores} логических ядер ·{' '}
                {device.ramGiB} ГиБ RAM
              </p>
              <p>
                {device.gpus.length
                  ? device.gpus
                      .map(
                        (gpu) =>
                          `${gpu.name} (${gpu.vramMiB === null ? 'VRAM не определена' : gpu.vramMiB + ' МиБ'})`,
                      )
                      .join(', ')
                  : 'Видеокарта не определена'}
              </p>
              <p>{device.models.preferred}</p>
              <p>{device.models.video}</p>
              <p>{device.models.speech}</p>
            </div>
          )}
        </div>
      </section>
    </>
  );
}
