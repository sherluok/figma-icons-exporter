import assert from 'node:assert/strict';
import test from 'node:test';
import { createExportDraft, createExportOptions, createSelectedNode, defaultHttpServerEndpoint, patchPresetWithDraft } from './draft.ts';
import type { Preset } from './protocol.ts';

test('createExportDraft fills optional fields with safe defaults', () => {
  const preset: Preset = {
    id: 1,
    name: 'Temporary',
  };

  assert.deepEqual(createExportDraft(preset), {
    sourceNodeId: '',
    sourceNodeName: '',
    createFigmaComponent: false,
    figmaComponentNodeId: '',
    figmaComponentNodeName: '',
    sendToHttpServer: false,
    httpServerEndpoint: defaultHttpServerEndpoint,
    generateJsonFile: false,
    generateJsonDeclarationFile: false,
    generateIconDefinationsFile: false,
    generateReactElementsFile: false,
    generateReactComponentsFile: false,
  });
});

test('patchPresetWithDraft keeps preset identity while syncing export state', () => {
  const preset: Preset = {
    id: 2,
    name: 'Library',
  };

  const nextPreset = patchPresetWithDraft(preset, {
    sourceNodeId: '10:20',
    sourceNodeName: 'Icons',
    createFigmaComponent: true,
    figmaComponentNodeId: '20:30',
    figmaComponentNodeName: 'Assets',
    sendToHttpServer: true,
    httpServerEndpoint: 'http://localhost:3974/api/figma-icons-exporter?filePathWithoutExtension=G:/tmp/icons',
    generateJsonFile: true,
    generateJsonDeclarationFile: true,
    generateIconDefinationsFile: true,
    generateReactElementsFile: false,
    generateReactComponentsFile: true,
  });

  assert.equal(nextPreset.id, preset.id);
  assert.equal(nextPreset.name, preset.name);
  assert.deepEqual(nextPreset.sourceNode, {
    id: '10:20',
    name: 'Icons',
  });
  assert.deepEqual(nextPreset.exportOptions, createExportOptions(createExportDraft(nextPreset)));
});

test('createSelectedNode omits empty selections', () => {
  assert.equal(createSelectedNode('', ''), undefined);
  assert.deepEqual(createSelectedNode('1:2', 'Output'), {
    id: '1:2',
    name: 'Output',
  });
});
