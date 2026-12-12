import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import ts from 'typescript';
const requirePackage = createRequire(import.meta.url);

// Execute application modules with explicit service doubles; middleware is not involved.
export function sourceLoader(overrides = {}, root = process.env.HYDRO_SOURCE_ROOT ?? process.cwd()) {
  const cache = new Map();
  function load(specifier) {
    if (Object.hasOwn(overrides, specifier)) return overrides[specifier];
    if (specifier === 'server-only') return {};
    if (path.isAbsolute(specifier) && specifier.endsWith('.mjs')) return requirePackage(specifier);
    if (!specifier.startsWith('/') && !specifier.startsWith('@/') && !specifier.startsWith('src/')) return requirePackage(specifier);
    const file = path.isAbsolute(specifier) ? specifier : path.join(root, specifier.replace(/^@\//, 'src/'));
    const resolved = fs.existsSync(file) && fs.statSync(file).isFile() ? file : file + '.ts';
    if (cache.has(resolved)) return cache.get(resolved).exports;
    const loaded = { exports: {} }; cache.set(resolved, loaded);
    const code = ts.transpileModule(fs.readFileSync(resolved, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText;
    const run = new Function('require', 'module', 'exports', code);
    run((name) => name.startsWith(".") ? load(path.resolve(path.dirname(resolved), name)) : load(name), loaded, loaded.exports);
    return loaded.exports;
  }
  return load;
}
