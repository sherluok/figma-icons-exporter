import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Observable } from 'rxjs';
import { openTunnel } from '../base/rpc.ts';
import { createExportDraft, createExportOptions, type ExportDraft, patchPresetWithDraft } from './draft.ts';
import { createLabelsGetter } from './i18n.ts';
import type { ExportLog, Language, MainProcessService, Preset, Presets, RenderProcessService } from './protocol.ts';
import { Button, Checkbox, SegmentedControl, SegmentedItem, Select, TextArea, TextInput } from './styled.tsx';
import * as s from './ui.css.ts';

const tunnel = openTunnel({
  encode: (message) => message,
  decode: (encoded) => encoded,
  listen() {
    return new Observable((observer) => {
      window.addEventListener('message', (event) => {
        observer.next(event.data.pluginMessage);
      });
    });
  },
  send(encoded) {
    window.parent.postMessage({ pluginMessage: encoded }, '*');
  },
});

tunnel.serve<RenderProcessService>({
  async test(): Promise<number> {
    return 5678;
  },
});

const client = tunnel.proxy<MainProcessService>();

type Configuration = {
  language: Language;
  presets: Presets;
};

async function getConfiguration(): Promise<Configuration> {
  const language = await client.getLanguage();
  const presets = await client.getPresets();
  const config = {
    language,
    presets,
  };
  console.log('getConfiguration():', config);
  return config;
}

function getCurrentPreset(presets: Presets, selectedPresetId: number): Preset {
  const preset = presets.options.find((option) => option.id === selectedPresetId) ?? presets.options[0];
  if (!preset) {
    throw new Error('No presets available.');
  }
  return preset;
}

function updateDraftField<K extends keyof ExportDraft>(draft: ExportDraft, field: K, value: ExportDraft[K]): ExportDraft {
  return {
    ...draft,
    [field]: value,
  };
}

function MainPage({ config }: { config: Configuration }) {
  const [language, setLanguage] = useState<Language>(config.language);
  const [presets, setPresets] = useState<Presets>(config.presets);
  const [selectedPresetId, setSelectedPresetId] = useState<number>(config.presets.selection);
  const currentPreset = getCurrentPreset(presets, selectedPresetId);

  const [draft, setDraft] = useState<ExportDraft>(() => createExportDraft(currentPreset));
  const [isSavingPreset, setSavingPreset] = useState(false);
  const [isExporting, setExporting] = useState(false);
  const [logMessages, setLogMessages] = useState('');
  const [isPickingSourceNode, setPickingSourceNode] = useState(false);
  const [isPickingOutputNode, setPickingOutputNode] = useState(false);

  useEffect(() => {
    setDraft(createExportDraft(currentPreset));
  }, [currentPreset]);

  const i18n = useMemo(() => createLabelsGetter(language), [language]);

  const syncPreset = async (): Promise<Presets> => {
    const nextPresets = await client.updatePreset(
      patchPresetWithDraft(currentPreset, draft),
    );
    setPresets(nextPresets);
    setSelectedPresetId(nextPresets.selection);
    return nextPresets;
  };

  const handlePresetSave = async (): Promise<void> => {
    setSavingPreset(true);
    try {
      await syncPreset();
    } catch (error) {
      console.error(error);
    } finally {
      setSavingPreset(false);
    }
  };

  const handlePresetChange = async (value: number): Promise<void> => {
    setSelectedPresetId(value);
    try {
      const nextPresets = await client.switchPreset(value);
      setPresets(nextPresets);
      setSelectedPresetId(nextPresets.selection);
    } catch (error) {
      console.error(error);
    }
  };

  const handleLanguageChange = (value: Language): void => {
    setLanguage(value);
    client.setLanguage(value).catch(console.error);
  };

  const handlePickSourceNode = async (): Promise<void> => {
    setPickingSourceNode(true);
    try {
      const node = await client.selectFrameNode();
      setDraft((currentDraft) => ({
        ...currentDraft,
        sourceNodeId: node.id,
        sourceNodeName: node.name,
      }));
    } catch (error) {
      console.error(error);
    } finally {
      setPickingSourceNode(false);
    }
  };

  const handlePickOutputNode = async (): Promise<void> => {
    setPickingOutputNode(true);
    try {
      const node = await client.selectFrameNode();
      setDraft((currentDraft) => ({
        ...currentDraft,
        figmaComponentNodeId: node.id,
        figmaComponentNodeName: node.name,
      }));
    } catch (error) {
      console.error(error);
    } finally {
      setPickingOutputNode(false);
    }
  };

  const handleSubmit = async (): Promise<void> => {
    setExporting(true);
    setLogMessages('');

    try {
      await syncPreset();
      client.export(createExportOptions(draft)).subscribe({
        next(log: ExportLog) {
          setLogMessages((value) => value + log.message + '\n');
        },
        complete() {
          setExporting(false);
        },
        error(error: unknown) {
          console.error(error);
          setExporting(false);
        },
      });
    } catch (error) {
      console.error(error);
      setExporting(false);
    }
  };

  return (
    <div>
      <div className={s.group.container}>
        <div className={s.group.header}>
          <span className={s.group.title}>{i18n.presetInGroupTitle}</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', columnGap: 16, rowGap: 12, justifyContent: 'space-between', alignItems: 'center' }}>
          <Select
            placeholder="Choose Preset"
            options={presets.options}
            getValue={(option) => option.id}
            value={selectedPresetId}
            onChange={(value) => {
              void handlePresetChange(value);
            }}
          >
            {(option) => option.name}
          </Select>
          <SegmentedControl value={language} onChange={handleLanguageChange}>
            <SegmentedItem value="zh-CN">中文</SegmentedItem>
            <SegmentedItem value="en-US">English</SegmentedItem>
          </SegmentedControl>
        </div>
      </div>

      <div className={s.group.container}>
        <div className={s.group.header}>
          <span className={s.group.title}>{i18n.sourceNodeInGroupTitle}</span>
        </div>
        <div className={s.nodeNamePickerCombo}>
          <TextInput
            value={draft.sourceNodeName}
            onChange={(value) => {
              setDraft((currentDraft) => ({
                ...currentDraft,
                sourceNodeId: '',
                sourceNodeName: value,
              }));
            }}
            placeholder="Frame node name"
          />
          <Button onClick={handlePickSourceNode} disabled={isPickingSourceNode} pending={isPickingSourceNode}>
            <div className={s.icon.container}>
              <svg className={s.icon.svg} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 512">
                <path fill="currentcolor" d="M302.2 329.1H196.1l55.8 136c3.9 9.4-.6 20-9.4 24l-49.2 21.4c-9.2 4-19.4-.6-23.3-9.7l-53.1-129.1-86.7 89.1C18.7 472.7 0 463.6 0 448V18.3C0 1.9 19.9-6.1 30.3 5.4l284.4 292.5c11.5 11.2 3 31.1-12.5 31.1z" />
              </svg>
            </div>
            <span>Pick</span>
          </Button>
        </div>
      </div>

      <div className={s.group.container}>
        <div className={s.group.header}>
          <span className={s.group.title}>{i18n.exportTypeInGroupTitle}</span>
        </div>
        <div className={s.targets.grid}>
          <Checkbox
            className={s.targets.checkbox}
            checked={draft.createFigmaComponent}
            onChange={(checked) => {
              setDraft((currentDraft) => updateDraftField(currentDraft, 'createFigmaComponent', checked));
            }}
          >
            {i18n.createFigmaComponent}
          </Checkbox>
          <div className={s.targets.desciption}>{i18n.createFigmaComponentDesc}</div>
          {draft.createFigmaComponent ? (
            <div className={s.targets.content}>
              <div className={s.nodeNamePickerCombo}>
                <TextInput
                  value={draft.figmaComponentNodeName}
                  disabled={!draft.createFigmaComponent}
                  onChange={(value) => {
                    setDraft((currentDraft) => ({
                      ...currentDraft,
                      figmaComponentNodeId: '',
                      figmaComponentNodeName: value,
                    }));
                  }}
                  placeholder="Frame node name"
                />
                <Button disabled={!draft.createFigmaComponent || isPickingOutputNode} onClick={handlePickOutputNode} pending={isPickingOutputNode}>
                  <div className={s.icon.container}>
                    <svg className={s.icon.svg} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 512">
                      <path fill="currentcolor" d="M302.2 329.1H196.1l55.8 136c3.9 9.4-.6 20-9.4 24l-49.2 21.4c-9.2 4-19.4-.6-23.3-9.7l-53.1-129.1-86.7 89.1C18.7 472.7 0 463.6 0 448V18.3C0 1.9 19.9-6.1 30.3 5.4l284.4 292.5c11.5 11.2 3 31.1-12.5 31.1z" />
                    </svg>
                  </div>
                  <span>{i18n.useCurrentSelectionButton}</span>
                </Button>
              </div>
            </div>
          ) : null}

          <Checkbox
            className={s.targets.checkbox}
            checked={draft.sendToHttpServer}
            onChange={(checked) => {
              setDraft((currentDraft) => updateDraftField(currentDraft, 'sendToHttpServer', checked));
            }}
          >
            {i18n.sendToHttpServer}
          </Checkbox>
          <div className={s.targets.desciption}>{i18n.sendToHttpServerDesc}</div>
          {draft.sendToHttpServer ? (
            <div className={s.targets.content}>
              <TextArea
                disabled={!draft.sendToHttpServer}
                value={draft.httpServerEndpoint}
                onChange={(value) => {
                  setDraft((currentDraft) => updateDraftField(currentDraft, 'httpServerEndpoint', value));
                }}
                style={{ width: '100%' }}
                rows={4}
                placeholder="The http endpoint address"
              />
            </div>
          ) : null}

          <Checkbox
            className={s.targets.checkbox}
            checked={draft.generateJsonFile}
            onChange={(checked) => {
              setDraft((currentDraft) => updateDraftField(currentDraft, 'generateJsonFile', checked));
            }}
          >
            {i18n.genJson}
          </Checkbox>
          <div className={s.targets.desciption}>{i18n.genJsonDesc}</div>
          {draft.generateJsonFile ? (
            <div className={s.targets.content}>
              <Checkbox
                checked={draft.generateJsonDeclarationFile}
                onChange={(checked) => {
                  setDraft((currentDraft) => updateDraftField(currentDraft, 'generateJsonDeclarationFile', checked));
                }}
              >
                {i18n.genJsonDeclaration}
              </Checkbox>
            </div>
          ) : null}

          <Checkbox
            className={s.targets.checkbox}
            checked={draft.generateIconDefinationsFile}
            onChange={(checked) => {
              setDraft((currentDraft) => updateDraftField(currentDraft, 'generateIconDefinationsFile', checked));
            }}
          >
            {i18n.genTypescript}
          </Checkbox>
          <div className={s.targets.desciption}>{i18n.genTypescriptDesc}</div>

          <Checkbox
            className={s.targets.checkbox}
            checked={draft.generateReactElementsFile}
            onChange={(checked) => {
              setDraft((currentDraft) => updateDraftField(currentDraft, 'generateReactElementsFile', checked));
            }}
          >
            {i18n.genReactElement}
          </Checkbox>
          <div className={s.targets.desciption}>{i18n.genReactElementDesc}</div>

          <Checkbox
            className={s.targets.checkbox}
            checked={draft.generateReactComponentsFile}
            onChange={(checked) => {
              setDraft((currentDraft) => updateDraftField(currentDraft, 'generateReactComponentsFile', checked));
            }}
          >
            {i18n.genReactComponent}
          </Checkbox>
          <div className={s.targets.desciption}>{i18n.genReactComponentDesc}</div>
        </div>
      </div>

      <div className={s.group.container}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', columnGap: 16 }}>
          <Button size="large" disabled={isSavingPreset} pending={isSavingPreset} onClick={handlePresetSave}>
            {i18n.saveToPresetsButton}
          </Button>
          <Button size="large" color="primary" disabled={isExporting} onClick={handleSubmit} pending={isExporting}>
            {i18n.exportButton}
          </Button>
        </div>
        <TextArea readOnly rows={8} placeholder={i18n.exportLoggerPlaceholder} value={logMessages} />
      </div>
    </div>
  );
}

function App() {
  const [config, setConfig] = useState<Configuration | null>(null);
  const [error, setError] = useState<string>('');

  useEffect(() => {
    getConfiguration().then((nextConfig) => {
      setConfig(nextConfig);
    }).catch((nextError: unknown) => {
      console.error(nextError);
      setError(nextError instanceof Error ? nextError.message : String(nextError));
    });
  }, []);

  if (error) {
    return (
      <div className={s.group.container}>
        <div className={s.group.header}>
          <span className={s.group.title}>Initialization Error</span>
        </div>
        <TextArea readOnly rows={8} value={error} />
      </div>
    );
  }

  if (!config) {
    return (
      <div className={s.group.container}>
        <div className={s.group.header}>
          <span className={s.group.title}>Loading</span>
        </div>
      </div>
    );
  }

  return <MainPage config={config} />;
}

const containerElement = document.body.appendChild(document.createElement('div'));
createRoot(containerElement).render(<App />);
