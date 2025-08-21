import { vanillaExtractPlugin } from '@vanilla-extract/esbuild-plugin';
import { context } from 'esbuild';
import { Element, Root } from 'hast';
import { toHtml } from 'hast-util-to-html';
import { ok } from 'node:assert';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { resultLoggerPlugin } from '../esbuild/common';
import { contextFromHtml } from '../esbuild/html';

const resultLogger = resultLoggerPlugin();
const outbase = resolve('src');
const outdir = resolve('build');

const serverMainContext = context({
  outbase,
  outdir,
  platform: 'node',
  target: 'node18',
  format: 'cjs',
  sourcemap: 'linked',
  bundle: true,
  minify: true,
  plugins: [
    resultLogger,
  ],
  entryPoints: [
    resolve('src/server/main.ts'),
  ],
}).then((buildContext) => {
  return buildContext.watch();
});

const serverUiContext = contextFromHtml([resolve('src/server/ui.html')], {
  outbase,
  outdir,
  sourcemap: 'inline',
  minify: true,
  plugins: [
    vanillaExtractPlugin({}),
    resultLogger,
  ],
}).then((buildContext) => {
  return buildContext.watch();
});

// contextsFromManifest(resolve('src/plugin/manifest.json'), {
//   outbase,
//   outdir,
//   sourcemap: 'inline',
//   minify: true,
//   plugins: [
//     vanillaExtractPlugin({}),
//     resultLogger,
//   ],
// }).then(async (contexts) => {
//   return ([
//     ...contexts,
//     await serverMainContext,
//     await serverUiContext,
//   ].map((context) => {
//     return context.watch();
//   }));
// }).then(() => {
//   console.log('watching');
// });

const pluginMainContext = context({
  outbase,
  outdir,
  target: 'es6',
  format: 'iife',
  platform: 'neutral',
  sourcemap: 'inline',
  bundle: true,
  entryPoints: [
    join(outbase, 'plugin', 'main.ts'),
  ],
  plugins: [
    vanillaExtractPlugin({}),
    {
      name: 'logger-plugin',
      setup(build) {
        build.onEnd((result) => {
          console.log('ok plugin/main.js');
        });
      },
    },
  ],
}).then((buildContext) => {
  return buildContext.watch();
});

const pluginUIContext = context({
  outbase,
  outdir,
  target: 'es6',
  format: 'iife',
  platform: 'browser',
  sourcemap: 'inline',
  bundle: true,
  metafile: true,
  write: false,
  entryPoints: [
    join(outbase, 'plugin', 'ui.tsx'),
  ],
  plugins: [
    vanillaExtractPlugin({}),
    {
      name: 'ui-html-plugin',
      setup(build) {
        build.onEnd(async (result) => {
          ok(result.outputFiles);

          const head: Element = {
            type: 'element',
            tagName: 'head',
            properties: {},
            children: [],
          };

          const body: Element = {
            type: 'element',
            tagName: 'body',
            properties: {},
            children: [],
          };

          const root: Root = {
            type: 'root',
            children: [
              head,
              body,
            ],
          };

          result.outputFiles.forEach((outputFile) => {
            if (/\.css$/.test(outputFile.path)) {
              head.children.push({
                type: 'element',
                tagName: 'style',
                properties: {},
                children: [{
                  type: 'text',
                  value: new TextDecoder().decode(outputFile.contents),
                }],
              });
            } else if (/\.js$/.test(outputFile.path)) {
              body.children.push({
                type: 'element',
                tagName: 'script',
                properties: {},
                children: [{
                  type: 'text',
                  value: new TextDecoder().decode(outputFile.contents),
                }],
              });
            } else {
              throw outputFile;
            }
          });

          const htmlOutFilePath = resolve(outdir, 'plugin', 'ui.html');
          await mkdir(dirname(htmlOutFilePath), { recursive: true });
          await writeFile(htmlOutFilePath, toHtml(root));
          console.log('ok plugin/ui.html');
        });
      },
    },
  ],
}).then((buildContext) => {
  return buildContext.watch();
});
