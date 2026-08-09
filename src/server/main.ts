import { createReadStream } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, isAbsolute, normalize, resolve } from 'node:path';
import { ReplaySubject } from 'rxjs';
import { default as uiHtml } from 'virtual:inline-html';
import { receiveExportedData, saveToFiles } from '../protocol/node.ts';
import { ExportedData } from '../protocol/zod.ts';

const exportedData$ = new ReplaySubject<ExportedData>();

createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');

  const url = new URL(req.url ?? '/', 'http://localhost');

  if (url.pathname === '/api/figma-icons-exporter' && req.method === 'POST') {
    try {
      const exportedData = await receiveExportedData(req);
      exportedData$.next(exportedData);
      let filePathWithoutExtension = url.searchParams.get('filePathWithoutExtension');
      if (!filePathWithoutExtension) {
        filePathWithoutExtension = resolve('autogen/product-icons');
      }
      if (filePathWithoutExtension && isAbsolute(filePathWithoutExtension)) {
        console.log('Saving to %s', filePathWithoutExtension);
        const generateTypeDefination = url.searchParams.get('generateTypeDefination') === 'true';
        console.log('[save]', { filePathWithoutExtension, generateTypeDefination });
        await mkdir(dirname(normalize(filePathWithoutExtension)), { recursive: true });
        await saveToFiles(exportedData, {
          filePathWithoutExtension,
          generateJsonFile: url.searchParams.has('generateJsonFile'),
          generateJsonTypeScriptDeclarationFile: url.searchParams.has('generateJsonDeclarationFile'),
          generateObjectDefinationFile: url.searchParams.has('generateIconDefinationsFile'),
          generateReactElementFile: url.searchParams.has('generateReactElementsFile'),
          generateReactComponentsFile: url.searchParams.has('generateReactComponentsFile'),
        });
      } else {
        console.warn('No filePathWithoutExtension search params, not saving.');
      }
    } catch (error) {
      console.error( error);
    }
    res.end();
    return;
  }

  if (url.pathname === '/api/exported-data' && req.method === 'GET') {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const subscription = exportedData$.subscribe((data) => {
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    });

    req.once('close', () => {
      subscription.unsubscribe();
    });

    return;
  }

  if (url.pathname === '/ui.js' && req.method === 'GET') {
    res.setHeader('Content-Type', 'text/javascript');
    createReadStream(resolve('out/server/ui.js')).pipe(res);
    return;
  }

  if (url.pathname === '/ui.css' && req.method === 'GET') {
    res.setHeader('Content-Type', 'text/css');
    createReadStream(resolve('out/server/ui.css')).pipe(res);
    return;
  }

  // if (url.pathname === '/' && req.method === 'GET' && req.headers.accept?.includes('text/html')) {
  //   res.setHeader('Content-Type', 'text/html');
  //   createReadStream(resolve('out/server/ui.html')).pipe(res);
  //   return;
  // }
  if (url.pathname === '/' && req.method === 'GET' && req.headers.accept?.includes('text/html')) {
    res.setHeader('Content-Type', 'text/html');
    res.write(uiHtml);
    res.end();
    return;
  }

  console.warn(req.url);
  res.writeHead(400);
  res.end();
}).listen(3974, () => {
  console.log('Server listening at http://localhost:3974');
  console.log('Send POST request to http://localhost:3974/api/figma-icons-exporter to try.');
  console.log('Open page http://localhost:3974 to see exported results.');
});
