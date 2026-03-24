import { vanillaExtractPlugin } from '@vanilla-extract/esbuild-plugin';
import * as esbuild from 'esbuild';
import { ok } from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

async function watch() {
  await mkdir(resolve('out/figma'), { recursive: true });

  const figma_mainContext = esbuild.context({
    target: 'es6',
    format: 'iife',
    platform: 'neutral',
    sourcemap: 'inline',
    bundle: true,
    minify: false,
    write: true,
    metafile: true,
    outbase: resolve('src/figma'),
    outdir: resolve('out/figma'),
    entryPoints: [
      resolve('src/figma/main.ts'),
    ],
    plugins: [
      vanillaExtractPlugin(),
      {
        name: 'print-main-js-size',
        setup(build) {
          build.onEnd(async (result) => {
            ok(result.metafile, new Error(`Cannot access result.metafile, try change options into "metafile: true"!`));
            for (const [path, { entryPoint, bytes }] of Object.entries(result.metafile.outputs)) {
              if (entryPoint) {
                console.log('\x1b[33m+ %skb\x1b[0m %s', (bytes / 1024).toFixed(0).padStart(4, ' '), resolve(path));
              }
            }
          });
        },
      },
    ],
  });

  const figma_uiEntry = resolve('src/figma/ui.tsx');
  const figma_uiHtml = resolve('out/figma/ui.html');

  const figma_uiContext = esbuild.context({
    target: 'es6',
    format: 'iife',
    platform: 'browser',
    sourcemap: 'inline',
    bundle: true,
    minify: false,
    write: false,
    metafile: true,
    outbase: resolve('src/figma'),
    outdir: resolve('out/figma'),
    entryPoints: [
      figma_uiEntry,
    ],
    plugins: [
      vanillaExtractPlugin(),
      {
        name: 'create-ui-html',
        setup(build) {
          build.onEnd(async (result) => {
            const getOutputFile = (outFilePath: string) => {
              ok(result.outputFiles, new Error(`Cannot access result.outputFiles, try change options into "write: false"!`));
              const outFile = result.outputFiles.find((it) => it.path === resolve(outFilePath));
              ok(outFile, new Error(`Cannot find file "${outFilePath}" in result.outputFiles!`));
              return outFile;
            }

            const js: esbuild.OutputFile[] = [];
            const css: esbuild.OutputFile[] = [];
            ok(result.metafile, new Error(`Cannot access result.metafile, try change options into "metafile: true"!`));
            for (const [path, { entryPoint, cssBundle }] of Object.entries(result.metafile.outputs)) {
              if (entryPoint) {
                if (resolve(entryPoint) === figma_uiEntry) {
                  js.push(getOutputFile(path));
                  if (cssBundle) {
                    css.push(getOutputFile(cssBundle));
                  }
                }
              }
            }

            const htmlContent = Buffer.from([
              css.map(({ text }) => ['<style>', text, '</style>']),
              `<body>`,
              js.map(({ text }) => ['<script>', text, '</script>']),
              `</body>`,
            ].flat(Infinity).join('\n'));

            await writeFileSync(figma_uiHtml, htmlContent);
            console.log('\x1b[33m+ %skb\x1b[0m %s', (htmlContent.byteLength / 1024).toFixed(0).padStart(4, ' '), figma_uiHtml);
          });
        },
      },
    ],
  });

  await mkdir(resolve('out/server'), { recursive: true });

  const server_mainContext = esbuild.context({
    target: 'node24',
    format: 'cjs',
    platform: 'node',
    sourcemap: 'inline',
    packages: 'external',
    bundle: true,
    minify: false,
    write: true,
    metafile: true,
    outbase: resolve('src/server'),
    outdir: resolve('out/server'),
    entryPoints: [
      resolve('src/server/main.ts'),
    ],
    plugins: [
      {
        name: 'print-main-js-size',
        setup(build) {
          build.onEnd(async (result) => {
            ok(result.metafile, new Error(`Cannot access result.metafile, try change options into "metafile: true"!`));
            for (const [path, { entryPoint, bytes }] of Object.entries(result.metafile.outputs)) {
              if (entryPoint) {
                console.log('\x1b[33m+ %skb\x1b[0m %s', (bytes / 1024).toFixed(0).padStart(4, ' '), resolve(path));
              }
            }
          });
        },
      },
    ],
  });

  const server_uiEntry = resolve('src/server/ui.tsx');
  const server_uiHtml = resolve('out/server/ui.html');

  const server_uiContext = esbuild.context({
    target: 'es6',
    format: 'iife',
    platform: 'browser',
    sourcemap: 'inline',
    bundle: true,
    minify: false,
    write: false,
    metafile: true,
    outbase: resolve('src/server'),
    outdir: resolve('out/server'),
    entryPoints: [
      server_uiEntry,
    ],
    plugins: [
      vanillaExtractPlugin(),
      {
        name: 'create-ui-html',
        setup(build) {
          build.onEnd(async (result) => {
            const getOutputFile = (outFilePath: string) => {
              ok(result.outputFiles, new Error(`Cannot access result.outputFiles, try change options into "write: false"!`));
              const outFile = result.outputFiles.find((it) => it.path === resolve(outFilePath));
              ok(outFile, new Error(`Cannot find file "${outFilePath}" in result.outputFiles!`));
              return outFile;
            }

            const js: esbuild.OutputFile[] = [];
            const css: esbuild.OutputFile[] = [];
            ok(result.metafile, new Error(`Cannot access result.metafile, try change options into "metafile: true"!`));
            for (const [path, { entryPoint, cssBundle }] of Object.entries(result.metafile.outputs)) {
              if (entryPoint) {
                if (resolve(entryPoint) === server_uiEntry) {
                  js.push(getOutputFile(path));
                  if (cssBundle) {
                    css.push(getOutputFile(cssBundle));
                  }
                }
              }
            }

            const htmlContent = Buffer.from([
              `<!DOCTYPE html>`,
              `<html lang="en">`,
              `<head>`,
              `<meta charset="UTF-8">`,
              `<meta name="viewport" content="width=device-width, initial-scale=1.0">`,
              `<title>Watch Exported</title>`,
              css.map(({ text }) => ['<style>', text, '</style>']),
              `</head>`,
              `<body>`,
              `<div id="root"></div>`,
              js.map(({ text }) => ['<script>', text, '</script>']),
              `</body>`,
              `</html>`,
            ].flat(Infinity).join('\n'));

            await writeFileSync(server_uiHtml, htmlContent);
            console.log('\x1b[33m+ %skb\x1b[0m %s', (htmlContent.byteLength / 1024).toFixed(0).padStart(4, ' '), server_uiHtml);
          });
        },
      },
    ],
  });

  return Promise.all([
    figma_mainContext.then((ctx) => ctx.watch()).then(() => {
      console.log('\x1b[32m✔ %s\x1b[0m', 'figma  main');
    }).catch((error) => {
      console.log('\x1b[31m✘ %s\x1b[0m', 'figma  main');
      throw error;
    }),
    figma_uiContext.then((ctx) => ctx.watch()).then(() => {
      console.log('\x1b[32m✔ %s\x1b[0m', 'figma  ui');
    }).catch((error) => {
      console.log('\x1b[31m✘ %s\x1b[0m', 'figma  ui');
      throw error;
    }),
    server_mainContext.then((ctx) => ctx.watch()).then(() => {
      console.log('\x1b[32m✔ %s\x1b[0m', 'server main');
    }).catch((error) => {
      console.log('\x1b[31m✘ %s\x1b[0m', 'server main');
      throw error;
    }),
    server_uiContext.then((ctx) => ctx.watch()).then(() => {
      console.log('\x1b[32m✔ %s\x1b[0m', 'server ui');
    }).catch((error) => {
      console.log('\x1b[31m✘ %s\x1b[0m', 'server ui');
      throw error;
    }),
  ]);
}

if (require.main === module) {
  watch();
}
