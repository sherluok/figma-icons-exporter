import type { ExportOptions, Preset, SelectedNode } from './protocol.ts';

export const defaultHttpServerEndpoint = 'http://localhost:3974/api/figma-icons-exporter';

export type ExportDraft = {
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

export function createExportDraft(preset: Preset): ExportDraft {
  return {
    sourceNodeId: preset.sourceNode?.id ?? '',
    sourceNodeName: preset.sourceNode?.name ?? '',
    createFigmaComponent: !!preset.exportOptions?.createFigmaComponent,
    figmaComponentNodeId: preset.exportOptions?.figmaComponentNodeId ?? '',
    figmaComponentNodeName: preset.exportOptions?.figmaComponentNodeName ?? '',
    sendToHttpServer: !!preset.exportOptions?.sendToHttpServer,
    httpServerEndpoint: preset.exportOptions?.httpServerEndpoint ?? defaultHttpServerEndpoint,
    generateJsonFile: !!preset.exportOptions?.generateJsonFile,
    generateJsonDeclarationFile: !!preset.exportOptions?.generateJsonDeclarationFile,
    generateIconDefinationsFile: !!preset.exportOptions?.generateIconDefinationsFile,
    generateReactElementsFile: !!preset.exportOptions?.generateReactElementsFile,
    generateReactComponentsFile: !!preset.exportOptions?.generateReactComponentsFile,
  };
}

export function createExportOptions(draft: ExportDraft): ExportOptions {
  return {
    sourceNodeId: draft.sourceNodeId,
    sourceNodeName: draft.sourceNodeName,
    createFigmaComponent: draft.createFigmaComponent,
    figmaComponentNodeId: draft.figmaComponentNodeId,
    figmaComponentNodeName: draft.figmaComponentNodeName,
    sendToHttpServer: draft.sendToHttpServer,
    httpServerEndpoint: draft.httpServerEndpoint,
    generateJsonFile: draft.generateJsonFile,
    generateJsonDeclarationFile: draft.generateJsonDeclarationFile,
    generateIconDefinationsFile: draft.generateIconDefinationsFile,
    generateReactElementsFile: draft.generateReactElementsFile,
    generateReactComponentsFile: draft.generateReactComponentsFile,
  };
}

export function patchPresetWithDraft(preset: Preset, draft: ExportDraft): Preset {
  return {
    ...preset,
    sourceNode: createSelectedNode(draft.sourceNodeId, draft.sourceNodeName),
    exportOptions: createExportOptions(draft),
  };
}

export function createSelectedNode(id: string, name: string): SelectedNode | undefined {
  const trimmedName = name.trim();
  if (!id && !trimmedName) {
    return undefined;
  }

  return {
    id,
    name: trimmedName,
  };
}
