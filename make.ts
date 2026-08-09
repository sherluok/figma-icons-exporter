import { vanillaExtractPlugin } from '@vanilla-extract/esbuild-plugin';
import { Option, program } from 'commander';
import * as esbuild from 'esbuild';
import { resolve } from 'node:path';
import { z } from 'zod';

async function commandLine() {
  const Options = z.strictObject({
    clean: z.literal(true).optional(),
    watch: z.literal(true).optional(),
    build: z.literal(true).optional(),
    production: z.literal(true).optional(),
    development: z.literal(true).optional(),
  });

  program
    .addOption(new Option('--clean'))
    .addOption(new Option('--watch').conflicts('--build'))
    .addOption(new Option('--build').conflicts('--watch'))
    .addOption(new Option('--production').conflicts('--development'))
    .addOption(new Option('--development').conflicts('--production'))

  program.parse();

  const opts = Options.parse(program.opts());

  if (opts.watch) {
    await Promise.all([
      esbuild.context(figmaBuildOptions()).then(ctx => ctx.watch()),
      esbuild.context(serverBuildOptions()).then(ctx => ctx.watch()),
    ]);
  }

  if (opts.build) {
    await Promise.all([
      esbuild.build(figmaBuildOptions()),
      esbuild.build(serverBuildOptions()),
    ]);
  }
}

function figmaBuildOptions(): esbuild.BuildOptions {
  return {
    target: 'es6',
    format: 'iife',
    platform: 'neutral',
    sourcemap: false,
    bundle: true,
    minify: false,
    legalComments: 'none',
    write: true,
    metafile: true,
    outbase: resolve('src/figma'),
    outdir: resolve('out/figma'),
    entryPoints: [resolve('src/figma/main.ts')],
    define: {
      'process.env.NODE_ENV': JSON.stringify('production'),
    },
    plugins: [
      inlineHtmlLoaderPlugin({
        entryPoint: resolve('src/figma/ui.tsx'),
        title: 'Test',
      }),
    ],
  };
}

function serverBuildOptions(): esbuild.BuildOptions {
  return {
    target: 'node24',
    format: 'esm',
    platform: 'node',
    sourcemap: 'inline',
    packages: 'external',
    bundle: true,
    minify: false,
    write: true,
    metafile: true,
    outbase: resolve('src/server'),
    outdir: resolve('out/server'),
    entryPoints: [resolve('src/server/main.ts')],
    plugins: [
      inlineHtmlLoaderPlugin({
        entryPoint: resolve('src/server/ui.tsx'),
        title: 'Watch Exported',
      }),
    ],
  };
}

function inlineHtmlLoaderPlugin(options: {
  entryPoint: string;
  title: string;
}): esbuild.Plugin {
  return {
    name: 'inline-html-loader',
    setup(build) {
      const outbase = build.initialOptions.outbase;
      if (!outbase) throw new Error('require esbuild options#outbase to be set!');

      const outdir = build.initialOptions.outdir;
      if (!outdir) throw new Error('require esbuild options#outdir to be set!');

      build.onResolve({ filter: /^virtual:inline-html$/ }, () => {
        return {
          path: 'virtual:inline-html',
          namespace: 'inline-html',
        };
      });

      build.onLoad({ filter: /.*/, namespace: 'inline-html' }, () => {
        return new Promise((fulfill, reject) => {
          console.log('compiling %s', options.entryPoint);
          esbuild.build({
            tsconfig: resolve('tsconfig.json'),
            target: 'es6',
            format: 'iife',
            platform: 'browser',
            sourcemap: false,
            bundle: true,
            minify: true,
            legalComments: 'none',
            write: false,
            metafile: true,
            outbase,
            outdir,
            entryPoints: [options.entryPoint],
            define: {
              'process.env.NODE_ENV': JSON.stringify('production'),
            },
            plugins: [
              vanillaExtractPlugin(),
              {
                name: 'create-index-html',
                async setup(build) {
                  build.onEnd(async (result) => {
                    if (!result.metafile) throw new Error('require esbuild options#metafile to be true!');
                    const watchPrefix = resolve(outbase);
                    const watchFiles = Object.keys(result.metafile.inputs).map(it => resolve(it)).filter(it => it.startsWith(watchPrefix));
                    watchFiles.forEach((it) => console.log('watch:', it));
                    if (!result.outputFiles) throw new Error('require esbuild options#write to be false!');
                    const cssFiles = result.outputFiles.filter(it => it.path.endsWith('.css'));
                    const jsFiles = result.outputFiles.filter(it => it.path.endsWith('.js'));
                    const htmlContent = `
                      <!DOCTYPE html>
                      <html lang="en">
                      <head>
                        <meta charset="UTF-8">
                        <meta name="viewport" content="width=device-width, initial-scale=1.0">
                        <title>${options.title}</title>
                        ${cssFiles.map((it) => `<style>${it.text}</style>`).join('\n')}
                      </head>
                      <body>
                        <div id="root"></div>
                        ${jsFiles.map((it) => `<script>${it.text}</script>`).join('\n')}
                      </body>
                      </html>
                    `;
                    fulfill({
                      contents: [
                        `const html = ${JSON.stringify(htmlContent)};`,
                        'export default html;',
                      ].join('\n'),
                      loader: 'js',
                      watchFiles,
                    });
                  });
                },
              },
            ],
          }).catch(reject);
        });
      });
    },
  };
}

if (import.meta.main) {
  commandLine();
}
