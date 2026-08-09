import { Observable, type Observer } from 'rxjs';
import { default as figmaUiHtml } from 'virtual:inline-html';
import { findFrameNodeByIdOrName, outlineStroke, parsePathData, stringifySolidPaint, unionByFillStyle } from '../base/figma.ts';
import { normalizeWindingRule, stringifyPath, translatePath } from '../base/path-data.ts';
import { openTunnel } from '../base/rpc.ts';
import { parseLanguage, parsePresets } from './protocol.ts';
import type { ExportLog, ExportOptions, Language, MainProcessService, Preset, Presets, SelectedNode } from './protocol.ts';

type ExportedPath = {
  d: string;
  opacity: number;
  fill: {
    hex: string;
  } | {
    var: string;
  };
};

type ExportedIcon = {
  width: number;
  height: number;
  paths: ExportedPath[];
};

type FormattedIcon = {
  name: string;
  node: FrameNode;
};

console.clear();

figma.showUI(figmaUiHtml, {
  width: 400,
  height: 720,
  themeColors: true,
});

const tunnel = openTunnel({
  encode: (message) => message,
  decode: (encoded) => encoded,
  listen() {
    return new Observable((observer) => {
      figma.ui.on('message', (pluginMessage: unknown) => {
        observer.next(pluginMessage);
      });
    });
  },
  send(encoded) {
    figma.ui.postMessage(encoded);
  },
});

function createDefaultPresets(): Presets {
  return {
    selection: 0,
    options: [{
      id: 0,
      name: 'Temporary',
    }],
  };
}

async function readPresets(): Promise<Presets> {
  const storageValue = await figma.clientStorage.getAsync('presets');
  return parsePresets(storageValue) ?? createDefaultPresets();
}

async function writePresets(presets: Presets): Promise<Presets> {
  await figma.clientStorage.setAsync('presets', presets);
  return presets;
}

function selectSingleFrameNode(): Promise<SelectedNode> {
  return new Promise((resolve, reject) => {
    figma.ui.hide();
    figma.once('selectionchange', () => {
      figma.ui.show();

      if (figma.currentPage.selection.length !== 1) {
        reject(new Error('The current selection must contain exactly one Frame node.'));
        return;
      }

      const [node] = figma.currentPage.selection;
      if (node.type !== 'FRAME') {
        reject(new Error(`The selected node must be a Frame node, received "${node.type}".`));
        return;
      }

      resolve({
        id: node.id,
        name: node.name,
      });
    });
  });
}

function* collectSourceIcons(parent: FrameNode, observer: Observer<ExportLog>): Generator<FrameNode> {
  for (const child of parent.children) {
    if (child.name === '-') {
      continue;
    }

    if (child.type !== 'FRAME') {
      observer.next({ level: 'warn', message: `Skipped "${child.name}" because it is a "${child.type}" node.` });
      continue;
    }

    if (child.name === '+') {
      yield* collectSourceIcons(child, observer);
      continue;
    }

    if (child.children.length === 0) {
      observer.next({ level: 'warn', message: `Skipped "${child.name}" because it has no children.` });
      continue;
    }

    yield child;
  }
}

function createFormattingContextNode(sourceNode: FrameNode, sampleItemSize: number): FrameNode {
  const formattingContextNodeName = 'Icon Formatted';
  figma.currentPage.findOne((node) => node.type === 'FRAME' && node.name === formattingContextNodeName)?.remove();

  const node = figma.createFrame();
  node.name = formattingContextNodeName;
  node.x = sourceNode.x + sourceNode.width + sampleItemSize;
  node.y = sourceNode.y;
  node.resize(sampleItemSize * 11, sampleItemSize * 11);
  node.fills = [{ type: 'SOLID', color: { r: 0.25, g: 0.25, b: 0.25 } }];
  node.layoutMode = 'HORIZONTAL';
  node.layoutWrap = 'WRAP';
  node.primaryAxisSizingMode = 'FIXED';
  node.counterAxisSizingMode = 'AUTO';
  node.itemSpacing = sampleItemSize;
  node.counterAxisSpacing = sampleItemSize;
  node.paddingTop = sampleItemSize;
  node.paddingLeft = sampleItemSize;
  node.paddingRight = sampleItemSize;
  node.paddingBottom = sampleItemSize;
  return node;
}

async function resolveOutputRootFrame(options: ExportOptions, sourceNode: FrameNode, formattingContextNode: FrameNode): Promise<FrameNode> {
  const existingFrame = await findFrameNodeByIdOrName({
    nodeId: options.figmaComponentNodeId,
    frameNodeName: options.figmaComponentNodeName,
  });
  if (existingFrame) {
    return existingFrame;
  }

  const outputFrame = figma.createFrame();
  outputFrame.name = options.figmaComponentNodeName.trim() || `${sourceNode.name} Output`;
  outputFrame.x = formattingContextNode.x + formattingContextNode.width + sourceNode.width;
  outputFrame.y = sourceNode.y;
  outputFrame.layoutMode = 'VERTICAL';
  outputFrame.primaryAxisSizingMode = 'AUTO';
  outputFrame.counterAxisSizingMode = 'AUTO';
  outputFrame.itemSpacing = 16;
  outputFrame.paddingTop = 16;
  outputFrame.paddingRight = 16;
  outputFrame.paddingBottom = 16;
  outputFrame.paddingLeft = 16;
  outputFrame.fills = [];
  figma.currentPage.appendChild(outputFrame);
  return outputFrame;
}

async function createFigmaComponentSet(options: ExportOptions, sourceNode: FrameNode, formattingContextNode: FrameNode, formattedIcons: FormattedIcon[], observer: Observer<ExportLog>): Promise<void> {
  if (!options.createFigmaComponent || formattedIcons.length === 0) {
    return;
  }

  const outputRootFrame = await resolveOutputRootFrame(options, sourceNode, formattingContextNode);
  const exportCollectionName = `${sourceNode.name} Components`;

  const existingExport = outputRootFrame.children.find((child) => child.name === exportCollectionName);
  existingExport?.remove();

  const componentContainer = figma.createFrame();
  componentContainer.name = exportCollectionName;
  componentContainer.layoutMode = 'HORIZONTAL';
  componentContainer.layoutWrap = 'WRAP';
  componentContainer.primaryAxisSizingMode = 'AUTO';
  componentContainer.counterAxisSizingMode = 'AUTO';
  componentContainer.itemSpacing = 16;
  componentContainer.counterAxisSpacing = 16;
  componentContainer.paddingTop = 16;
  componentContainer.paddingRight = 16;
  componentContainer.paddingBottom = 16;
  componentContainer.paddingLeft = 16;
  componentContainer.fills = [];
  outputRootFrame.appendChild(componentContainer);

  const components: ComponentNode[] = [];
  for (const { name, node } of formattedIcons) {
    componentContainer.appendChild(node);
    node.name = `name=${name}`;
    const component = figma.createComponentFromNode(node);
    component.name = `name=${name}`;
    components.push(component);
  }

  if (components.length === 1) {
    components[0].name = formattedIcons[0].name;
  } else {
    const componentSet = figma.combineAsVariants(components, componentContainer);
    componentSet.name = exportCollectionName;
  }

  observer.next({ level: 'info', message: `Created ${formattedIcons.length} Figma component variants in "${outputRootFrame.name}".` });
}

function buildHttpEndpoint(options: ExportOptions): string {
  const [pathPart, searchPart = '', hashPart = ''] = options.httpServerEndpoint.split(/[\?\#]/);
  const searchParams = searchPart.split('&').filter(Boolean);

  if (options.generateJsonFile) {
    searchParams.push('generateJsonFile');
  }
  if (options.generateJsonDeclarationFile) {
    searchParams.push('generateJsonDeclarationFile');
  }
  if (options.generateIconDefinationsFile) {
    searchParams.push('generateIconDefinationsFile');
  }
  if (options.generateReactElementsFile) {
    searchParams.push('generateReactElementsFile');
  }
  if (options.generateReactComponentsFile) {
    searchParams.push('generateReactComponentsFile');
  }

  const search = searchParams.join('&');
  const hash = hashPart ? `#${hashPart}` : '';
  return `${pathPart}${search ? `?${search}` : ''}${hash}`;
}

tunnel.serve<MainProcessService>({
  async test(): Promise<number> {
    return 1234;
  },
  async getLanguage(): Promise<Language> {
    const storageValue = await figma.clientStorage.getAsync('language');
    return parseLanguage(storageValue) ?? 'en-US';
  },
  async setLanguage(value: Language): Promise<void> {
    await figma.clientStorage.setAsync('language', value);
  },
  async getPresets(): Promise<Presets> {
    return readPresets();
  },
  async createPreset(data: Preset): Promise<Presets> {
    const presets = await readPresets();
    presets.options.push(data);
    presets.selection = data.id;
    return writePresets(presets);
  },
  async switchPreset(id: number): Promise<Presets> {
    const presets = await readPresets();
    presets.selection = id;
    return writePresets(presets);
  },
  async updatePreset(data: Preset): Promise<Presets> {
    const presets = await readPresets();
    const index = presets.options.findIndex((option) => option.id === data.id);
    if (index === -1) {
      presets.options.push(data);
    } else {
      presets.options.splice(index, 1, data);
    }
    presets.selection = data.id;
    return writePresets(presets);
  },
  async deletePreset(id: number): Promise<Presets> {
    const presets = await readPresets();
    const nextOptions = presets.options.filter((option) => option.id !== id);
    if (nextOptions.length === 0) {
      return writePresets(createDefaultPresets());
    }
    presets.options = nextOptions;
    if (!presets.options.some((option) => option.id === presets.selection)) {
      presets.selection = presets.options[0].id;
    }
    return writePresets(presets);
  },
  async selectFrameNode(): Promise<SelectedNode> {
    return selectSingleFrameNode();
  },
  export(options: ExportOptions): Observable<ExportLog> {
    return new Observable((observer) => {
      runExport(options, observer).catch((error) => {
        observer.error(error);
      });
    });
  },
});

async function runExport(options: ExportOptions, observer: Observer<ExportLog>): Promise<void> {
  const sourceNode = await findFrameNodeByIdOrName({
    nodeId: options.sourceNodeId,
    frameNodeName: options.sourceNodeName,
  });

  if (!sourceNode) {
    const sourceNodeLabel = options.sourceNodeName || options.sourceNodeId || 'the configured source node';
    observer.next({ level: 'error', message: `Cannot find source Frame node "${sourceNodeLabel}".` });
    observer.error(new Error('Source Frame node not found.'));
    return;
  }

  if (sourceNode.children.length === 0) {
    observer.next({ level: 'error', message: `Source node "${sourceNode.name}" has no children.` });
    observer.error(new Error('Source Frame node has no children.'));
    return;
  }

  const sourceIcons = [...collectSourceIcons(sourceNode, observer)];
  if (sourceIcons.length === 0) {
    observer.next({ level: 'error', message: `Source node "${sourceNode.name}" does not contain exportable Frame icons.` });
    observer.error(new Error('No exportable icons found.'));
    return;
  }

  const formattingContextNode = createFormattingContextNode(sourceNode, sourceIcons[0].width);
  const localVariables = await figma.variables.getLocalVariablesAsync();
  const allLocalVariables = Object.fromEntries(localVariables.map((variable) => [variable.id, variable] as const));

  const exportedVars: Record<string, string> = {};
  const exportedIcons: Record<string, ExportedIcon> = {};
  const formattedIcons: FormattedIcon[] = [];
  try {
    for (const icon of sourceIcons) {
      const startTime = Date.now();
      const clone = icon.clone();

      try {
        clone.resize(icon.width, icon.height);

        outlineStroke(clone);
        unionByFillStyle(clone);

        const paths: ExportedPath[] = [];
        for (const element of [...clone.children]) {
          if (element.type !== 'VECTOR') {
            observer.next({ level: 'warn', message: `Removed "${clone.name}/${element.name}" because it is a "${element.type}" node.` });
            element.remove();
            continue;
          }

          element.constraints = {
            horizontal: 'SCALE',
            vertical: 'SCALE',
          };

          const fills = element.fills;
          if (typeof fills === 'symbol') {
            observer.next({ level: 'warn', message: `Removed "${clone.name}/${element.name}" because it has mixed fills.` });
            element.remove();
            continue;
          }

          const visiblePaints = fills.filter((paint): paint is SolidPaint => paint.visible !== false && paint.type === 'SOLID');
          if (visiblePaints.length !== 1) {
            observer.next({ level: 'warn', message: `Removed "${clone.name}/${element.name}" because it does not have exactly one visible solid fill.` });
            element.remove();
            continue;
          }

          const [paint] = visiblePaints;
          let fill: ExportedPath['fill'] = {
            hex: stringifySolidPaint(paint, 1),
          };

          if (paint.boundVariables?.color) {
            const localVariable = allLocalVariables[paint.boundVariables.color.id];
            if (localVariable) {
              exportedVars[localVariable.name] = fill.hex;
              fill = {
                var: localVariable.name,
              };
            }
          }

          const opacity = clone.opacity * element.opacity;
          const offsetX = element.x;
          const offsetY = element.y;
          element.x = 0;
          element.y = 0;

          element.vectorPaths = element.vectorPaths
            .filter((path: VectorPath) => path.windingRule !== 'NONE')
            .map((path: VectorPath) => {
              let commands = [...parsePathData(path.data)];
              if (path.windingRule === 'EVENODD') {
                commands = normalizeWindingRule(commands);
              }

              commands = translatePath(commands, offsetX, offsetY);
              const d = stringifyPath(commands);
              paths.push({ d, opacity, fill });

              return {
                windingRule: 'NONZERO',
                data: d,
              };
            });
        }

        clone.fills = [];
        formattingContextNode.appendChild(clone);
        formattedIcons.push({
          name: icon.name,
          node: clone,
        });

        exportedIcons[icon.name] = {
          width: icon.width,
          height: icon.height,
          paths,
        };
        observer.next({ level: 'info', message: `Processed "${icon.name}" in ${Date.now() - startTime}ms.` });
      } catch (error) {
        clone.remove();
        console.error(error);
        throw error;
      }
    }

    await createFigmaComponentSet(options, sourceNode, formattingContextNode, formattedIcons, observer);

    if (options.sendToHttpServer && options.httpServerEndpoint) {
      const endpoint = buildHttpEndpoint(options);
      observer.next({ level: 'info', message: `Sending exported data to ${endpoint} ...` });

      const response = await fetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          vars: exportedVars,
          icons: Object.fromEntries(
            Object.entries(exportedIcons).map(([name, icon]) => {
              return [
                name,
                [icon.width, icon.height, icon.paths.map((path) => [path.d, path.opacity, path.fill])],
              ];
            }),
          ),
        }),
      });

      if (!response.ok) {
        observer.next({ level: 'error', message: `Sending failed with status ${response.status}.` });
        observer.error(new Error(`HTTP export failed with status ${response.status}.`));
        return;
      }

      observer.next({ level: 'info', message: 'Sending finished.' });
    }

    observer.next({ level: 'info', message: 'Export finished.' });
    observer.complete();
  } finally {
    if (formattingContextNode.parent) {
      formattingContextNode.remove();
    }
  }
}
