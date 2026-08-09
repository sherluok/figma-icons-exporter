import type { Observable } from 'rxjs';

export type MainProcessService = {
  test(): Promise<number>;
  getLanguage(): Promise<Language>;
  setLanguage(value: Language): Promise<void>;
  getPresets(): Promise<Presets>;
  createPreset(data: Preset): Promise<Presets>;
  updatePreset(data: Preset): Promise<Presets>;
  switchPreset(id: number): Promise<Presets>;
  deletePreset(id: number): Promise<Presets>;
  selectFrameNode(): Promise<SelectedNode>;
  export(options: ExportOptions): Observable<ExportLog>;
};

export type RenderProcessService = {
  test(): Promise<number>;
};

export type SelectedNode = {
  id: string;
  name: string;
};

export type ExportOptions = {
  sourceNodeId: string;
  sourceNodeName: string;
  createFigmaComponent: boolean;
  figmaComponentNodeId: string;
  figmaComponentNodeName: string;
  sendToHttpServer: boolean;
  httpServerEndpoint: string;
  generateJsonFile: boolean;
  generateJsonDeclarationFile: boolean;
  generateIconDefinationsFile: boolean;
  generateReactElementsFile: boolean;
  generateReactComponentsFile: boolean;
};

export type ExportLog = {
  level: 'info' | 'warn' | 'error';
  message: string;
};

export type Language = 'en-US' | 'zh-CN';

export type Preset = {
  id: number;
  name: string;
  sourceNode?: SelectedNode;
  exportOptions?: ExportOptions;
};

export type Presets = {
  selection: number;
  options: Preset[];
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function parseSelectedNode(value: unknown): SelectedNode | undefined {
  if (!isRecord(value) || !isString(value.id) || !isString(value.name)) {
    return undefined;
  }

  return {
    id: value.id,
    name: value.name,
  };
}

export function parseExportOptions(value: unknown): ExportOptions | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  if (
    !isString(value.sourceNodeId)
    || !isString(value.sourceNodeName)
    || !isBoolean(value.createFigmaComponent)
    || !isString(value.figmaComponentNodeId)
    || !isString(value.figmaComponentNodeName)
    || !isBoolean(value.sendToHttpServer)
    || !isString(value.httpServerEndpoint)
    || !isBoolean(value.generateJsonFile)
    || !isBoolean(value.generateJsonDeclarationFile)
    || !isBoolean(value.generateIconDefinationsFile)
    || !isBoolean(value.generateReactElementsFile)
    || !isBoolean(value.generateReactComponentsFile)
  ) {
    return undefined;
  }

  return {
    sourceNodeId: value.sourceNodeId,
    sourceNodeName: value.sourceNodeName,
    createFigmaComponent: value.createFigmaComponent,
    figmaComponentNodeId: value.figmaComponentNodeId,
    figmaComponentNodeName: value.figmaComponentNodeName,
    sendToHttpServer: value.sendToHttpServer,
    httpServerEndpoint: value.httpServerEndpoint,
    generateJsonFile: value.generateJsonFile,
    generateJsonDeclarationFile: value.generateJsonDeclarationFile,
    generateIconDefinationsFile: value.generateIconDefinationsFile,
    generateReactElementsFile: value.generateReactElementsFile,
    generateReactComponentsFile: value.generateReactComponentsFile,
  };
}

export function parseLanguage(value: unknown): Language | undefined {
  if (value === 'en-US' || value === 'zh-CN') {
    return value;
  }
  return undefined;
}

export function parsePreset(value: unknown): Preset | undefined {
  if (!isRecord(value) || !isNumber(value.id) || !isString(value.name)) {
    return undefined;
  }

  if (typeof value.sourceNode !== 'undefined') {
    const sourceNode = parseSelectedNode(value.sourceNode);
    if (!sourceNode) {
      return undefined;
    }
  }

  if (typeof value.exportOptions !== 'undefined') {
    const exportOptions = parseExportOptions(value.exportOptions);
    if (!exportOptions) {
      return undefined;
    }
  }

  return {
    id: value.id,
    name: value.name,
    sourceNode: typeof value.sourceNode === 'undefined' ? undefined : parseSelectedNode(value.sourceNode),
    exportOptions: typeof value.exportOptions === 'undefined' ? undefined : parseExportOptions(value.exportOptions),
  };
}

export function parsePresets(value: unknown): Presets | undefined {
  if (!isRecord(value) || !isNumber(value.selection) || !Array.isArray(value.options)) {
    return undefined;
  }

  const options: Preset[] = [];
  for (const option of value.options) {
    const preset = parsePreset(option);
    if (!preset) {
      return undefined;
    }
    options.push(preset);
  }

  return {
    selection: value.selection,
    options,
  };
}
