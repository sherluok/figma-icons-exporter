"use strict";

// src/server/main.ts
var import_node_fs = require("node:fs");
var import_promises2 = require("node:fs/promises");
var import_node_http = require("node:http");
var import_node_path = require("node:path");
var import_rxjs = require("rxjs");

// src/protocol/node.ts
var import_promises = require("node:fs/promises");

// src/protocol/zod.ts
var import_zod = require("zod");
var Path = import_zod.z.tuple([
  import_zod.z.string().describe("The d attribute, defines a path to be drawn."),
  import_zod.z.number().min(0).max(1).describe("The fill-opacity attribute, defines the transparency of the path element."),
  import_zod.z.union([
    import_zod.z.object({ hex: import_zod.z.string().regex(/^#/) }).describe("Hex format color value."),
    import_zod.z.object({ var: import_zod.z.string() }).describe("Color variable name.")
  ]).describe("The fill attribute, defines color used to paint the path element.")
]);
var Icon = import_zod.z.tuple([
  import_zod.z.number().gte(0).describe("svg element viewBox width."),
  import_zod.z.number().gte(0).describe("svg element viewBox height."),
  import_zod.z.array(Path).describe("svg element child path elements.")
]);
var Vars = import_zod.z.record(
  import_zod.z.string().describe("color variable name."),
  import_zod.z.string().describe("fallback hex color value of this color variable.")
);
var Icons = import_zod.z.record(
  import_zod.z.string().describe("icon name."),
  Icon
);
var ExportedData = import_zod.z.object({
  vars: Vars,
  icons: Icons
});

// src/protocol/node.ts
async function receiveExportedData(req) {
  const buffer = await new Promise((resolve2, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.once("end", () => resolve2(Buffer.concat(chunks)));
    req.once("error", (error) => reject(error));
  });
  const json = JSON.parse(buffer.toString("utf-8"));
  const data = ExportedData.parse(json);
  return data;
}
async function saveToFiles(data, options) {
  if (options.generateJsonFile) {
    await (0, import_promises.writeFile)(options.filePathWithoutExtension + ".json", [
      "{",
      '  "vars": {',
      Object.entries(data.vars).toSorted(([a], [b]) => a < b ? -1 : 1).map(([key, value]) => `    "${key}": ${JSON.stringify(value)}`).join(",\n"),
      "  },",
      '  "icons": {',
      Object.entries(data.icons).toSorted(([a], [b]) => a < b ? -1 : 1).map(([key, value]) => `    "${key}": ${JSON.stringify(value)}`).join(",\n"),
      "  }",
      "}"
    ].join("\n"));
    if (options.generateJsonTypeScriptDeclarationFile) {
      await (0, import_promises.writeFile)(options.filePathWithoutExtension + ".d.json.ts", [
        "// Please set tsconfig.json#compilerOptions#allowArbitraryExtensions to `true`...",
        "// ...to allow `{basename}.d.{extension}.ts` declaration file,...",
        "// ...see https://www.typescriptlang.org/tsconfig/#allowArbitraryExtensions.",
        "",
        `export type VarName = ${Object.keys(data.vars).map((name) => JSON.stringify(name)).join(" | ")};`,
        `export type IconName = ${Object.keys(data.icons).map((name) => JSON.stringify(name)).join(" | ")};`,
        "export type IconInit = [width: number, height: number, paths: [d: string, opacity: number, fill: { hex: string } | { var: VarName }][]];",
        "",
        "const icons: {",
        "  vars: Record<VarName, string>;",
        "  icons: Record<IconName, IconInit>;",
        "};",
        "",
        "export default icons;"
      ].join("\n"));
    }
  }
  if (options.generateObjectDefinationFile) {
    await (0, import_promises.writeFile)(options.filePathWithoutExtension + ".ts", [
      `export const vars = {
${Object.entries(data.vars).map(([name, value]) => `  '${name}': '${value}',`).join("\n")}
};`,
      "",
      `export type VarName = keyof typeof vars;`,
      "",
      "export type IconDefination = [width: number, height: number, paths: [d: string, opacity: number, fill: { hex: string } | { var: VarName }][]];",
      "",
      ...Object.entries(data.icons).map(([name, icon]) => `export const ${toCamelCaseWithPrefix(name)}: IconDefination = ${JSON.stringify(icon)};`),
      "export default {",
      ...Object.keys(data.icons).map((name) => `  ${JSON.stringify(name)}: ${toCamelCaseWithPrefix(name)},`),
      "}"
    ].join("\n"));
  }
  if (options.generateReactElementFile) {
    await (0, import_promises.writeFile)(options.filePathWithoutExtension + ".tsx", [
      ...Object.entries(data.icons).map(([name, [width, height, paths]]) => `export const ${toCamelCaseWithPrefix(name)} = (
  <svg viewBox="0 0 ${width} ${height}">
${paths.map(([d, opacity, fill]) => `    <path d="${d}" fillOpacity="${opacity}" fill="${"hex" in fill ? fill.hex : `var(--${fill.var})`}" />`).join("\n")}
  </svg>
);`)
    ].join("\n\n"));
  }
}
function toCamelCase(target) {
  const pascalCase = target.split(/[\s\-\_]+/).filter(Boolean).map((s) => s.slice(0, 1).toUpperCase() + s.slice(1)).join("");
  return pascalCase.slice(0, 1).toLowerCase() + pascalCase.slice(1);
}
function toCamelCaseWithPrefix(target) {
  return toCamelCase("pt-" + target);
}

// src/server/main.ts
var exportedData$ = new import_rxjs.ReplaySubject();
(0, import_node_http.createServer)(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "*");
  res.setHeader("Access-Control-Allow-Headers", "*");
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/api/figma-icons-exporter" && req.method === "POST") {
    try {
      const exportedData = await receiveExportedData(req);
      exportedData$.next(exportedData);
      let filePathWithoutExtension = url.searchParams.get("filePathWithoutExtension");
      if (!filePathWithoutExtension) {
        filePathWithoutExtension = (0, import_node_path.resolve)("autogen/product-icons");
      }
      if (filePathWithoutExtension && (0, import_node_path.isAbsolute)(filePathWithoutExtension)) {
        console.log("Saving to %s", filePathWithoutExtension);
        const generateTypeDefination = url.searchParams.get("generateTypeDefination") === "true";
        console.log("[save]", { filePathWithoutExtension, generateTypeDefination });
        await (0, import_promises2.mkdir)((0, import_node_path.dirname)((0, import_node_path.normalize)(filePathWithoutExtension)), { recursive: true });
        await saveToFiles(exportedData, {
          filePathWithoutExtension,
          generateJsonFile: url.searchParams.has("generateJsonFile"),
          generateJsonTypeScriptDeclarationFile: url.searchParams.has("generateJsonDeclarationFile"),
          generateObjectDefinationFile: url.searchParams.has("generateIconDefinationsFile"),
          generateReactElementFile: url.searchParams.has("generateReactElementsFile"),
          generateReactComponentsFile: url.searchParams.has("generateReactComponentsFile")
        });
      } else {
        console.warn("No filePathWithoutExtension search params, not saving.");
      }
    } catch (error) {
      console.error(error);
    }
    res.end();
    return;
  }
  if (url.pathname === "/api/exported-data" && req.method === "GET") {
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    const subscription = exportedData$.subscribe((data) => {
      res.write(`data: ${JSON.stringify(data)}

`);
    });
    req.once("close", () => {
      subscription.unsubscribe();
    });
    return;
  }
  if (url.pathname === "/ui.js" && req.method === "GET") {
    res.setHeader("Content-Type", "text/javascript");
    (0, import_node_fs.createReadStream)((0, import_node_path.resolve)("out/server/ui.js")).pipe(res);
    return;
  }
  if (url.pathname === "/ui.css" && req.method === "GET") {
    res.setHeader("Content-Type", "text/css");
    (0, import_node_fs.createReadStream)((0, import_node_path.resolve)("out/server/ui.css")).pipe(res);
    return;
  }
  if (url.pathname === "/" && req.method === "GET" && req.headers.accept?.includes("text/html")) {
    res.setHeader("Content-Type", "text/html");
    (0, import_node_fs.createReadStream)((0, import_node_path.resolve)("out/server/ui.html")).pipe(res);
    return;
  }
  console.warn(req.url);
  res.writeHead(400);
  res.end();
}).listen(3974, () => {
  console.log("Server listening at http://localhost:3974");
  console.log("Send POST request to http://localhost:3974/api/figma-icons-exporter to try.");
  console.log("Open page http://localhost:3974 to see exported results.");
});
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsiLi4vLi4vc3JjL3NlcnZlci9tYWluLnRzIiwgIi4uLy4uL3NyYy9wcm90b2NvbC9ub2RlLnRzIiwgIi4uLy4uL3NyYy9wcm90b2NvbC96b2QudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImltcG9ydCB7IGNyZWF0ZVJlYWRTdHJlYW0gfSBmcm9tICdub2RlOmZzJztcclxuaW1wb3J0IHsgbWtkaXIgfSBmcm9tICdub2RlOmZzL3Byb21pc2VzJztcclxuaW1wb3J0IHsgY3JlYXRlU2VydmVyIH0gZnJvbSAnbm9kZTpodHRwJztcclxuaW1wb3J0IHsgZGlybmFtZSwgaXNBYnNvbHV0ZSwgbm9ybWFsaXplLCByZXNvbHZlIH0gZnJvbSAnbm9kZTpwYXRoJztcclxuaW1wb3J0IHsgUmVwbGF5U3ViamVjdCB9IGZyb20gJ3J4anMnO1xyXG5pbXBvcnQgeyByZWNlaXZlRXhwb3J0ZWREYXRhLCBzYXZlVG9GaWxlcyB9IGZyb20gJy4uL3Byb3RvY29sL25vZGUnO1xyXG5pbXBvcnQgeyBFeHBvcnRlZERhdGEgfSBmcm9tICcuLi9wcm90b2NvbC96b2QnO1xyXG5cclxuY29uc3QgZXhwb3J0ZWREYXRhJCA9IG5ldyBSZXBsYXlTdWJqZWN0PEV4cG9ydGVkRGF0YT4oKTtcclxuXHJcbmNyZWF0ZVNlcnZlcihhc3luYyAocmVxLCByZXMpID0+IHtcclxuICByZXMuc2V0SGVhZGVyKCdBY2Nlc3MtQ29udHJvbC1BbGxvdy1PcmlnaW4nLCAnKicpO1xyXG4gIHJlcy5zZXRIZWFkZXIoJ0FjY2Vzcy1Db250cm9sLUFsbG93LU1ldGhvZHMnLCAnKicpO1xyXG4gIHJlcy5zZXRIZWFkZXIoJ0FjY2Vzcy1Db250cm9sLUFsbG93LUhlYWRlcnMnLCAnKicpO1xyXG5cclxuICBjb25zdCB1cmwgPSBuZXcgVVJMKHJlcS51cmwgPz8gJy8nLCAnaHR0cDovL2xvY2FsaG9zdCcpO1xyXG5cclxuICBpZiAodXJsLnBhdGhuYW1lID09PSAnL2FwaS9maWdtYS1pY29ucy1leHBvcnRlcicgJiYgcmVxLm1ldGhvZCA9PT0gJ1BPU1QnKSB7XHJcbiAgICB0cnkge1xyXG4gICAgICBjb25zdCBleHBvcnRlZERhdGEgPSBhd2FpdCByZWNlaXZlRXhwb3J0ZWREYXRhKHJlcSk7XHJcbiAgICAgIGV4cG9ydGVkRGF0YSQubmV4dChleHBvcnRlZERhdGEpO1xyXG4gICAgICBsZXQgZmlsZVBhdGhXaXRob3V0RXh0ZW5zaW9uID0gdXJsLnNlYXJjaFBhcmFtcy5nZXQoJ2ZpbGVQYXRoV2l0aG91dEV4dGVuc2lvbicpO1xyXG4gICAgICBpZiAoIWZpbGVQYXRoV2l0aG91dEV4dGVuc2lvbikge1xyXG4gICAgICAgIGZpbGVQYXRoV2l0aG91dEV4dGVuc2lvbiA9IHJlc29sdmUoJ2F1dG9nZW4vcHJvZHVjdC1pY29ucycpO1xyXG4gICAgICB9XHJcbiAgICAgIGlmIChmaWxlUGF0aFdpdGhvdXRFeHRlbnNpb24gJiYgaXNBYnNvbHV0ZShmaWxlUGF0aFdpdGhvdXRFeHRlbnNpb24pKSB7XHJcbiAgICAgICAgY29uc29sZS5sb2coJ1NhdmluZyB0byAlcycsIGZpbGVQYXRoV2l0aG91dEV4dGVuc2lvbik7XHJcbiAgICAgICAgY29uc3QgZ2VuZXJhdGVUeXBlRGVmaW5hdGlvbiA9IHVybC5zZWFyY2hQYXJhbXMuZ2V0KCdnZW5lcmF0ZVR5cGVEZWZpbmF0aW9uJykgPT09ICd0cnVlJztcclxuICAgICAgICBjb25zb2xlLmxvZygnW3NhdmVdJywgeyBmaWxlUGF0aFdpdGhvdXRFeHRlbnNpb24sIGdlbmVyYXRlVHlwZURlZmluYXRpb24gfSk7XHJcbiAgICAgICAgYXdhaXQgbWtkaXIoZGlybmFtZShub3JtYWxpemUoZmlsZVBhdGhXaXRob3V0RXh0ZW5zaW9uKSksIHsgcmVjdXJzaXZlOiB0cnVlIH0pO1xyXG4gICAgICAgIGF3YWl0IHNhdmVUb0ZpbGVzKGV4cG9ydGVkRGF0YSwge1xyXG4gICAgICAgICAgZmlsZVBhdGhXaXRob3V0RXh0ZW5zaW9uLFxyXG4gICAgICAgICAgZ2VuZXJhdGVKc29uRmlsZTogdXJsLnNlYXJjaFBhcmFtcy5oYXMoJ2dlbmVyYXRlSnNvbkZpbGUnKSxcclxuICAgICAgICAgIGdlbmVyYXRlSnNvblR5cGVTY3JpcHREZWNsYXJhdGlvbkZpbGU6IHVybC5zZWFyY2hQYXJhbXMuaGFzKCdnZW5lcmF0ZUpzb25EZWNsYXJhdGlvbkZpbGUnKSxcclxuICAgICAgICAgIGdlbmVyYXRlT2JqZWN0RGVmaW5hdGlvbkZpbGU6IHVybC5zZWFyY2hQYXJhbXMuaGFzKCdnZW5lcmF0ZUljb25EZWZpbmF0aW9uc0ZpbGUnKSxcclxuICAgICAgICAgIGdlbmVyYXRlUmVhY3RFbGVtZW50RmlsZTogdXJsLnNlYXJjaFBhcmFtcy5oYXMoJ2dlbmVyYXRlUmVhY3RFbGVtZW50c0ZpbGUnKSxcclxuICAgICAgICAgIGdlbmVyYXRlUmVhY3RDb21wb25lbnRzRmlsZTogdXJsLnNlYXJjaFBhcmFtcy5oYXMoJ2dlbmVyYXRlUmVhY3RDb21wb25lbnRzRmlsZScpLFxyXG4gICAgICAgIH0pO1xyXG4gICAgICB9IGVsc2Uge1xyXG4gICAgICAgIGNvbnNvbGUud2FybignTm8gZmlsZVBhdGhXaXRob3V0RXh0ZW5zaW9uIHNlYXJjaCBwYXJhbXMsIG5vdCBzYXZpbmcuJyk7XHJcbiAgICAgIH1cclxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XHJcbiAgICAgIGNvbnNvbGUuZXJyb3IoIGVycm9yKTtcclxuICAgIH1cclxuICAgIHJlcy5lbmQoKTtcclxuICAgIHJldHVybjtcclxuICB9XHJcblxyXG4gIGlmICh1cmwucGF0aG5hbWUgPT09ICcvYXBpL2V4cG9ydGVkLWRhdGEnICYmIHJlcS5tZXRob2QgPT09ICdHRVQnKSB7XHJcbiAgICByZXMuc2V0SGVhZGVyKCdDb250ZW50LVR5cGUnLCAndGV4dC9ldmVudC1zdHJlYW0nKTtcclxuICAgIHJlcy5zZXRIZWFkZXIoJ0NhY2hlLUNvbnRyb2wnLCAnbm8tY2FjaGUnKTtcclxuICAgIHJlcy5zZXRIZWFkZXIoJ0Nvbm5lY3Rpb24nLCAna2VlcC1hbGl2ZScpO1xyXG5cclxuICAgIGNvbnN0IHN1YnNjcmlwdGlvbiA9IGV4cG9ydGVkRGF0YSQuc3Vic2NyaWJlKChkYXRhKSA9PiB7XHJcbiAgICAgIHJlcy53cml0ZShgZGF0YTogJHtKU09OLnN0cmluZ2lmeShkYXRhKX1cXG5cXG5gKTtcclxuICAgIH0pO1xyXG5cclxuICAgIHJlcS5vbmNlKCdjbG9zZScsICgpID0+IHtcclxuICAgICAgc3Vic2NyaXB0aW9uLnVuc3Vic2NyaWJlKCk7XHJcbiAgICB9KTtcclxuXHJcbiAgICByZXR1cm47XHJcbiAgfVxyXG5cclxuICBpZiAodXJsLnBhdGhuYW1lID09PSAnL3VpLmpzJyAmJiByZXEubWV0aG9kID09PSAnR0VUJykge1xyXG4gICAgcmVzLnNldEhlYWRlcignQ29udGVudC1UeXBlJywgJ3RleHQvamF2YXNjcmlwdCcpO1xyXG4gICAgY3JlYXRlUmVhZFN0cmVhbShyZXNvbHZlKCdvdXQvc2VydmVyL3VpLmpzJykpLnBpcGUocmVzKTtcclxuICAgIHJldHVybjtcclxuICB9XHJcblxyXG4gIGlmICh1cmwucGF0aG5hbWUgPT09ICcvdWkuY3NzJyAmJiByZXEubWV0aG9kID09PSAnR0VUJykge1xyXG4gICAgcmVzLnNldEhlYWRlcignQ29udGVudC1UeXBlJywgJ3RleHQvY3NzJyk7XHJcbiAgICBjcmVhdGVSZWFkU3RyZWFtKHJlc29sdmUoJ291dC9zZXJ2ZXIvdWkuY3NzJykpLnBpcGUocmVzKTtcclxuICAgIHJldHVybjtcclxuICB9XHJcblxyXG4gIGlmICh1cmwucGF0aG5hbWUgPT09ICcvJyAmJiByZXEubWV0aG9kID09PSAnR0VUJyAmJiByZXEuaGVhZGVycy5hY2NlcHQ/LmluY2x1ZGVzKCd0ZXh0L2h0bWwnKSkge1xyXG4gICAgcmVzLnNldEhlYWRlcignQ29udGVudC1UeXBlJywgJ3RleHQvaHRtbCcpO1xyXG4gICAgY3JlYXRlUmVhZFN0cmVhbShyZXNvbHZlKCdvdXQvc2VydmVyL3VpLmh0bWwnKSkucGlwZShyZXMpO1xyXG4gICAgcmV0dXJuO1xyXG4gIH1cclxuXHJcbiAgY29uc29sZS53YXJuKHJlcS51cmwpO1xyXG4gIHJlcy53cml0ZUhlYWQoNDAwKTtcclxuICByZXMuZW5kKCk7XHJcbn0pLmxpc3RlbigzOTc0LCAoKSA9PiB7XHJcbiAgY29uc29sZS5sb2coJ1NlcnZlciBsaXN0ZW5pbmcgYXQgaHR0cDovL2xvY2FsaG9zdDozOTc0Jyk7XHJcbiAgY29uc29sZS5sb2coJ1NlbmQgUE9TVCByZXF1ZXN0IHRvIGh0dHA6Ly9sb2NhbGhvc3Q6Mzk3NC9hcGkvZmlnbWEtaWNvbnMtZXhwb3J0ZXIgdG8gdHJ5LicpO1xyXG4gIGNvbnNvbGUubG9nKCdPcGVuIHBhZ2UgaHR0cDovL2xvY2FsaG9zdDozOTc0IHRvIHNlZSBleHBvcnRlZCByZXN1bHRzLicpO1xyXG59KTtcclxuIiwgImltcG9ydCB7IHdyaXRlRmlsZSB9IGZyb20gJ25vZGU6ZnMvcHJvbWlzZXMnO1xyXG5pbXBvcnQgeyBJbmNvbWluZ01lc3NhZ2UgfSBmcm9tICdub2RlOmh0dHAnO1xyXG5pbXBvcnQgeyBFeHBvcnRlZERhdGEgfSBmcm9tICcuL3pvZCc7XHJcblxyXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gcmVjZWl2ZUV4cG9ydGVkRGF0YShyZXE6IEluY29taW5nTWVzc2FnZSk6IFByb21pc2U8RXhwb3J0ZWREYXRhPiB7XHJcbiAgY29uc3QgYnVmZmVyID0gYXdhaXQgbmV3IFByb21pc2U8QnVmZmVyPigocmVzb2x2ZSwgcmVqZWN0KSA9PiB7XHJcbiAgICBjb25zdCBjaHVua3M6IFVpbnQ4QXJyYXlbXSA9IFtdO1xyXG4gICAgcmVxLm9uKCdkYXRhJywgKGNodW5rKSA9PiBjaHVua3MucHVzaChjaHVuaykpO1xyXG4gICAgcmVxLm9uY2UoJ2VuZCcsICgpID0+IHJlc29sdmUoQnVmZmVyLmNvbmNhdChjaHVua3MpKSk7XHJcbiAgICByZXEub25jZSgnZXJyb3InLCAoZXJyb3IpID0+IHJlamVjdChlcnJvcikpO1xyXG4gIH0pO1xyXG5cclxuICBjb25zdCBqc29uID0gSlNPTi5wYXJzZShidWZmZXIudG9TdHJpbmcoJ3V0Zi04JykpO1xyXG4gIGNvbnN0IGRhdGEgPSBFeHBvcnRlZERhdGEucGFyc2UoanNvbik7XHJcblxyXG4gIHJldHVybiBkYXRhO1xyXG59XHJcblxyXG5leHBvcnQgYXN5bmMgZnVuY3Rpb24gc2F2ZVRvRmlsZXMoZGF0YTogRXhwb3J0ZWREYXRhLCBvcHRpb25zOiB7XHJcbiAgZmlsZVBhdGhXaXRob3V0RXh0ZW5zaW9uOiBzdHJpbmc7XHJcbiAgZ2VuZXJhdGVKc29uRmlsZT86IGJvb2xlYW47XHJcbiAgZ2VuZXJhdGVKc29uVHlwZVNjcmlwdERlY2xhcmF0aW9uRmlsZT86IGJvb2xlYW47XHJcbiAgZ2VuZXJhdGVPYmplY3REZWZpbmF0aW9uRmlsZT86IGJvb2xlYW47XHJcbiAgZ2VuZXJhdGVSZWFjdEVsZW1lbnRGaWxlPzogYm9vbGVhbjtcclxuICBnZW5lcmF0ZVJlYWN0Q29tcG9uZW50c0ZpbGU/OiBib29sZWFuO1xyXG59KTogUHJvbWlzZTx2b2lkPiB7XHJcbiAgaWYgKG9wdGlvbnMuZ2VuZXJhdGVKc29uRmlsZSkge1xyXG4gICAgYXdhaXQgd3JpdGVGaWxlKG9wdGlvbnMuZmlsZVBhdGhXaXRob3V0RXh0ZW5zaW9uICsgJy5qc29uJywgW1xyXG4gICAgICAneycsXHJcbiAgICAgICcgIFwidmFyc1wiOiB7JyxcclxuICAgICAgT2JqZWN0LmVudHJpZXMoZGF0YS52YXJzKS50b1NvcnRlZCgoW2FdLCBbYl0pID0+IGEgPCBiID8gLTEgOiAxKS5tYXAoKFtrZXksIHZhbHVlXSkgPT4gYCAgICBcIiR7a2V5fVwiOiAke0pTT04uc3RyaW5naWZ5KHZhbHVlKX1gKS5qb2luKCcsXFxuJyksXHJcbiAgICAgICcgIH0sJyxcclxuICAgICAgJyAgXCJpY29uc1wiOiB7JyxcclxuICAgICAgT2JqZWN0LmVudHJpZXMoZGF0YS5pY29ucykudG9Tb3J0ZWQoKFthXSwgW2JdKSA9PiBhIDwgYiA/IC0xIDogMSkubWFwKChba2V5LCB2YWx1ZV0pID0+IGAgICAgXCIke2tleX1cIjogJHtKU09OLnN0cmluZ2lmeSh2YWx1ZSl9YCkuam9pbignLFxcbicpLFxyXG4gICAgICAnICB9JyxcclxuICAgICAgJ30nLFxyXG4gICAgXS5qb2luKCdcXG4nKSk7XHJcblxyXG4gICAgaWYgKG9wdGlvbnMuZ2VuZXJhdGVKc29uVHlwZVNjcmlwdERlY2xhcmF0aW9uRmlsZSkge1xyXG4gICAgICBhd2FpdCB3cml0ZUZpbGUob3B0aW9ucy5maWxlUGF0aFdpdGhvdXRFeHRlbnNpb24gKyAnLmQuanNvbi50cycsIFtcclxuICAgICAgICAnLy8gUGxlYXNlIHNldCB0c2NvbmZpZy5qc29uI2NvbXBpbGVyT3B0aW9ucyNhbGxvd0FyYml0cmFyeUV4dGVuc2lvbnMgdG8gYHRydWVgLi4uJyxcclxuICAgICAgICAnLy8gLi4udG8gYWxsb3cgYHtiYXNlbmFtZX0uZC57ZXh0ZW5zaW9ufS50c2AgZGVjbGFyYXRpb24gZmlsZSwuLi4nLFxyXG4gICAgICAgICcvLyAuLi5zZWUgaHR0cHM6Ly93d3cudHlwZXNjcmlwdGxhbmcub3JnL3RzY29uZmlnLyNhbGxvd0FyYml0cmFyeUV4dGVuc2lvbnMuJyxcclxuICAgICAgICAnJyxcclxuICAgICAgICBgZXhwb3J0IHR5cGUgVmFyTmFtZSA9ICR7T2JqZWN0LmtleXMoZGF0YS52YXJzKS5tYXAoKG5hbWUpID0+IEpTT04uc3RyaW5naWZ5KG5hbWUpKS5qb2luKCcgfCAnKX07YCxcclxuICAgICAgICBgZXhwb3J0IHR5cGUgSWNvbk5hbWUgPSAke09iamVjdC5rZXlzKGRhdGEuaWNvbnMpLm1hcCgobmFtZSkgPT4gSlNPTi5zdHJpbmdpZnkobmFtZSkpLmpvaW4oJyB8ICcpfTtgLFxyXG4gICAgICAgICdleHBvcnQgdHlwZSBJY29uSW5pdCA9IFt3aWR0aDogbnVtYmVyLCBoZWlnaHQ6IG51bWJlciwgcGF0aHM6IFtkOiBzdHJpbmcsIG9wYWNpdHk6IG51bWJlciwgZmlsbDogeyBoZXg6IHN0cmluZyB9IHwgeyB2YXI6IFZhck5hbWUgfV1bXV07JyxcclxuICAgICAgICAnJyxcclxuICAgICAgICAnY29uc3QgaWNvbnM6IHsnLFxyXG4gICAgICAgICcgIHZhcnM6IFJlY29yZDxWYXJOYW1lLCBzdHJpbmc+OycsXHJcbiAgICAgICAgJyAgaWNvbnM6IFJlY29yZDxJY29uTmFtZSwgSWNvbkluaXQ+OycsXHJcbiAgICAgICAgJ307JyxcclxuICAgICAgICAnJyxcclxuICAgICAgICAnZXhwb3J0IGRlZmF1bHQgaWNvbnM7JyxcclxuICAgICAgXS5qb2luKCdcXG4nKSk7XHJcbiAgICB9XHJcbiAgfVxyXG5cclxuICBpZiAob3B0aW9ucy5nZW5lcmF0ZU9iamVjdERlZmluYXRpb25GaWxlKSB7XHJcbiAgICBhd2FpdCB3cml0ZUZpbGUob3B0aW9ucy5maWxlUGF0aFdpdGhvdXRFeHRlbnNpb24gKyAnLnRzJywgW1xyXG4gICAgICBgZXhwb3J0IGNvbnN0IHZhcnMgPSB7XFxuJHtPYmplY3QuZW50cmllcyhkYXRhLnZhcnMpLm1hcCgoW25hbWUsIHZhbHVlXSkgPT4gYCAgJyR7bmFtZX0nOiAnJHt2YWx1ZX0nLGApLmpvaW4oJ1xcbicpfVxcbn07YCxcclxuICAgICAgJycsXHJcbiAgICAgIGBleHBvcnQgdHlwZSBWYXJOYW1lID0ga2V5b2YgdHlwZW9mIHZhcnM7YCxcclxuICAgICAgJycsXHJcbiAgICAgICdleHBvcnQgdHlwZSBJY29uRGVmaW5hdGlvbiA9IFt3aWR0aDogbnVtYmVyLCBoZWlnaHQ6IG51bWJlciwgcGF0aHM6IFtkOiBzdHJpbmcsIG9wYWNpdHk6IG51bWJlciwgZmlsbDogeyBoZXg6IHN0cmluZyB9IHwgeyB2YXI6IFZhck5hbWUgfV1bXV07JyxcclxuICAgICAgJycsXHJcbiAgICAgIC4uLk9iamVjdC5lbnRyaWVzKGRhdGEuaWNvbnMpLm1hcCgoW25hbWUsIGljb25dKSA9PiBgZXhwb3J0IGNvbnN0ICR7dG9DYW1lbENhc2VXaXRoUHJlZml4KG5hbWUpfTogSWNvbkRlZmluYXRpb24gPSAke0pTT04uc3RyaW5naWZ5KGljb24pfTtgKSxcclxuICAgICAgJ2V4cG9ydCBkZWZhdWx0IHsnLFxyXG4gICAgICAuLi5PYmplY3Qua2V5cyhkYXRhLmljb25zKS5tYXAoKG5hbWUpID0+IGAgICR7SlNPTi5zdHJpbmdpZnkobmFtZSl9OiAke3RvQ2FtZWxDYXNlV2l0aFByZWZpeChuYW1lKX0sYCksXHJcbiAgICAgICd9JyxcclxuICAgIF0uam9pbignXFxuJykpO1xyXG4gIH1cclxuXHJcbiAgaWYgKG9wdGlvbnMuZ2VuZXJhdGVSZWFjdEVsZW1lbnRGaWxlKSB7XHJcbiAgICBhd2FpdCB3cml0ZUZpbGUob3B0aW9ucy5maWxlUGF0aFdpdGhvdXRFeHRlbnNpb24gKyAnLnRzeCcsIFtcclxuICAgICAgLi4uT2JqZWN0LmVudHJpZXMoZGF0YS5pY29ucykubWFwKChbbmFtZSwgW3dpZHRoLCBoZWlnaHQsIHBhdGhzXV0pID0+IGBleHBvcnQgY29uc3QgJHt0b0NhbWVsQ2FzZVdpdGhQcmVmaXgobmFtZSl9ID0gKFxcbiAgPHN2ZyB2aWV3Qm94PVwiMCAwICR7d2lkdGh9ICR7aGVpZ2h0fVwiPlxcbiR7cGF0aHMubWFwKChbZCwgb3BhY2l0eSwgZmlsbF0pID0+IGAgICAgPHBhdGggZD1cIiR7ZH1cIiBmaWxsT3BhY2l0eT1cIiR7b3BhY2l0eX1cIiBmaWxsPVwiJHsnaGV4JyBpbiBmaWxsID8gZmlsbC5oZXggOiBgdmFyKC0tJHtmaWxsLnZhcn0pYH1cIiAvPmApLmpvaW4oJ1xcbicpfVxcbiAgPC9zdmc+XFxuKTtgKSxcclxuICAgIF0uam9pbignXFxuXFxuJykpO1xyXG4gIH1cclxufVxyXG5cclxuZnVuY3Rpb24gdG9DYW1lbENhc2UodGFyZ2V0OiBzdHJpbmcpOiBzdHJpbmcge1xyXG4gIC8vIHJldHVybiB0YXJnZXQucmVwbGFjZSgvW1xcc1xcLVxcX10rLywgKCkgPT4gJycpO1xyXG4gIGNvbnN0IHBhc2NhbENhc2UgPSB0YXJnZXQuc3BsaXQoL1tcXHNcXC1cXF9dKy8pLmZpbHRlcihCb29sZWFuKS5tYXAoKHMpID0+IHMuc2xpY2UoMCwgMSkudG9VcHBlckNhc2UoKSArIHMuc2xpY2UoMSkpLmpvaW4oJycpO1xyXG4gIHJldHVybiBwYXNjYWxDYXNlLnNsaWNlKDAsIDEpLnRvTG93ZXJDYXNlKCkgKyBwYXNjYWxDYXNlLnNsaWNlKDEpO1xyXG59XHJcblxyXG5mdW5jdGlvbiB0b0NhbWVsQ2FzZVdpdGhQcmVmaXgodGFyZ2V0OiBzdHJpbmcpOiBzdHJpbmcge1xyXG4gIHJldHVybiB0b0NhbWVsQ2FzZSgncHQtJyArIHRhcmdldCk7XHJcbn1cclxuIiwgImltcG9ydCB7IHogfSBmcm9tICd6b2QnO1xyXG5cclxuZXhwb3J0IGNvbnN0IFBhdGggPSB6LnR1cGxlKFtcclxuICB6LnN0cmluZygpLmRlc2NyaWJlKCdUaGUgZCBhdHRyaWJ1dGUsIGRlZmluZXMgYSBwYXRoIHRvIGJlIGRyYXduLicpLFxyXG4gIHoubnVtYmVyKCkubWluKDApLm1heCgxKS5kZXNjcmliZSgnVGhlIGZpbGwtb3BhY2l0eSBhdHRyaWJ1dGUsIGRlZmluZXMgdGhlIHRyYW5zcGFyZW5jeSBvZiB0aGUgcGF0aCBlbGVtZW50LicpLFxyXG4gIHoudW5pb24oW1xyXG4gICAgei5vYmplY3QoeyBoZXg6IHouc3RyaW5nKCkucmVnZXgoL14jLykgfSkuZGVzY3JpYmUoJ0hleCBmb3JtYXQgY29sb3IgdmFsdWUuJyksXHJcbiAgICB6Lm9iamVjdCh7IHZhcjogei5zdHJpbmcoKSB9KS5kZXNjcmliZSgnQ29sb3IgdmFyaWFibGUgbmFtZS4nKSxcclxuICBdKS5kZXNjcmliZSgnVGhlIGZpbGwgYXR0cmlidXRlLCBkZWZpbmVzIGNvbG9yIHVzZWQgdG8gcGFpbnQgdGhlIHBhdGggZWxlbWVudC4nKSxcclxuXSk7XHJcblxyXG5leHBvcnQgY29uc3QgSWNvbiA9IHoudHVwbGUoW1xyXG4gIHoubnVtYmVyKCkuZ3RlKDApLmRlc2NyaWJlKCdzdmcgZWxlbWVudCB2aWV3Qm94IHdpZHRoLicpLFxyXG4gIHoubnVtYmVyKCkuZ3RlKDApLmRlc2NyaWJlKCdzdmcgZWxlbWVudCB2aWV3Qm94IGhlaWdodC4nKSxcclxuICB6LmFycmF5KFBhdGgpLmRlc2NyaWJlKCdzdmcgZWxlbWVudCBjaGlsZCBwYXRoIGVsZW1lbnRzLicpLFxyXG5dKTtcclxuXHJcbmV4cG9ydCBjb25zdCBWYXJzID0gei5yZWNvcmQoXHJcbiAgei5zdHJpbmcoKS5kZXNjcmliZSgnY29sb3IgdmFyaWFibGUgbmFtZS4nKSxcclxuICB6LnN0cmluZygpLmRlc2NyaWJlKCdmYWxsYmFjayBoZXggY29sb3IgdmFsdWUgb2YgdGhpcyBjb2xvciB2YXJpYWJsZS4nKSxcclxuKTtcclxuXHJcbmV4cG9ydCBjb25zdCBJY29ucyA9IHoucmVjb3JkKFxyXG4gIHouc3RyaW5nKCkuZGVzY3JpYmUoJ2ljb24gbmFtZS4nKSxcclxuICBJY29uLFxyXG4pO1xyXG5cclxuZXhwb3J0IGNvbnN0IEV4cG9ydGVkRGF0YSA9IHoub2JqZWN0KHtcclxuICB2YXJzOiBWYXJzLFxyXG4gIGljb25zOiBJY29ucyxcclxufSk7XHJcblxyXG5leHBvcnQgdHlwZSBQYXRoID0gei5pbmZlcjx0eXBlb2YgUGF0aD47XHJcbmV4cG9ydCB0eXBlIEljb24gPSB6LmluZmVyPHR5cGVvZiBJY29uPjtcclxuZXhwb3J0IHR5cGUgVmFycyA9IHouaW5mZXI8dHlwZW9mIFZhcnM+O1xyXG5leHBvcnQgdHlwZSBJY29ucyA9IHouaW5mZXI8dHlwZW9mIEljb25zPjtcclxuZXhwb3J0IHR5cGUgRXhwb3J0ZWREYXRhID0gei5pbmZlcjx0eXBlb2YgRXhwb3J0ZWREYXRhPjtcclxuIl0sCiAgIm1hcHBpbmdzIjogIjs7O0FBQUEscUJBQWlDO0FBQ2pDLElBQUFBLG1CQUFzQjtBQUN0Qix1QkFBNkI7QUFDN0IsdUJBQXdEO0FBQ3hELGtCQUE4Qjs7O0FDSjlCLHNCQUEwQjs7O0FDQTFCLGlCQUFrQjtBQUVYLElBQU0sT0FBTyxhQUFFLE1BQU07QUFBQSxFQUMxQixhQUFFLE9BQU8sRUFBRSxTQUFTLDhDQUE4QztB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
