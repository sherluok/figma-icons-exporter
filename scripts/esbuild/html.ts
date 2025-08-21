import { BuildOptions, context } from 'esbuild';
import { Element } from 'hast';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import { ok } from 'node:assert';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { visit } from 'unist-util-visit';
import { collectEntryPointOutput, getOutputFile } from './common';

export async function contextFromHtml(htmlSrcFilePaths: string[], preferredOptions: BuildOptions) {
  const htmlEntries = new Map<string, {
    text: string;
    scripts: Map<string, string>;
  }>();

  const entryPoints: string[] = [];

  await Promise.all(htmlSrcFilePaths.map(async (it) => {
    const htmlSrcFilePath = resolve(it);
    const htmlSourceText = await readFile(htmlSrcFilePath, 'utf-8');
    const htmlRoot = fromHtml(htmlSourceText);
    const scripts = new Map<string, string>();

    visit(htmlRoot, { type: 'element', tagName: 'script' }, (element, index, parent) => {
      if (!parent) {
        throw { htmlSrcFilePath, element, index, parent };
      }
      const srcAttribute = element.properties.src;
      if (typeof srcAttribute === 'string' && srcAttribute.startsWith('.')) {
        const absoluteSrcFilePath = resolve(dirname(htmlSrcFilePath), srcAttribute);
        entryPoints.push(absoluteSrcFilePath);
        scripts.set(srcAttribute, absoluteSrcFilePath);
      }
    });

    htmlEntries.set(htmlSrcFilePath, {
      text: htmlSourceText,
      scripts,
    });
  }));

  ok(preferredOptions.outbase, 'esbuild option "outbase" is required!');
  const srcDir = resolve(preferredOptions.outbase);

  ok(preferredOptions.outdir, 'esbuild option "outdir" is required!');
  const outDir = resolve(preferredOptions.outdir);

  const defaultOptions: BuildOptions = {
    target: 'es6',
    format: 'iife',
    platform: 'browser',
    sourcemap: 'inline',
    bundle: true,
    minify: true,
  };

  const overrideOptions: BuildOptions = {
    write: false, // Dont write .css and .js files to file system, instead inline them into a single .html file.
    metafile: true, // Figure out what files each entryPoint generates.
  };

  return context({
    ...defaultOptions,
    ...preferredOptions,
    ...overrideOptions,
    entryPoints,
    plugins: [
      ...preferredOptions.plugins ?? [],
      {
        name: 'html-entry-plugin',
        setup(build) {
          build.onEnd(async (result) => {
            for (const [htmlSrcFilePath, { text, scripts }] of htmlEntries) {
              const root = fromHtml(text);
              for (const [srcAttribute, absoluteSrcFilePath] of scripts) {
                const output = collectEntryPointOutput(result, absoluteSrcFilePath);
                // Add <style> to <head>
                output.css.map((path) => getOutputFile(result, path)).forEach((file) => {
                  visit(root, { type: 'element', tagName: 'head' }, (headElement) => {
                    headElement.children.push({
                      type: 'element',
                      tagName: 'style',
                      properties: {},
                      children: [{
                        type: 'text',
                        value: new TextDecoder().decode(file.contents),
                      }],
                    });
                  });
                });
                // Replace <script> with one or more <script>
                visit(root, { type: 'element', tagName: 'script' }, (scriptElement, index, parent) => {
                  if (scriptElement.properties.src !== srcAttribute) {
                    return;
                  }
                  if (parent === undefined || index === undefined) {
                    throw new Error('Ast unexpected error, script node has not parent or index!');
                  }
                  const replaceWithElements = output.js.map((path) => getOutputFile(result, path)).map((file): Element => ({
                    type: 'element',
                    tagName: 'script',
                    properties: {},
                    children: [{
                      type: 'text',
                      value: new TextDecoder().decode(file.contents),
                    }],
                  }));
                  parent.children.splice(index, 1, ...replaceWithElements);
                });

                const htmlOutFilePath = resolve(outDir, relative(srcDir, htmlSrcFilePath));
                await mkdir(dirname(htmlOutFilePath), { recursive: true });
                await writeFile(htmlOutFilePath, toHtml(root));
              }
            }
          });
        },
      },
    ],
  });
}
