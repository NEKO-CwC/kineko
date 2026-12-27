// 把旧库（docs/旧稿/旧库）打成 npm 包，装进一个全新的 Vite + Tailwind 项目，照平常的命令构建。lib 换成 docs/实测 下的某个文件时，测的是以前的原型。
// 只借用传进来的 node_modules，一个字都不往里写。新项目建在系统的临时目录，用完由调用的人删。
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const here = import.meta.dirname, root = path.join(here, '../旧稿/旧库');
// 检查要读引擎内部的状态、放慢动画，包本身不公开这些。照文件路径引入，和应用用的是同一份
const debug = `import { stage } from '../node_modules/kineko/src/instance.js';import { pace } from '../node_modules/kineko/src/engine/motion.js';import { beat } from '../node_modules/kineko/src/engine/beat.js';globalThis.kineko = { stage, pace, beat };`;
const theme = `@import "tailwindcss";
@custom-variant dark (&:is(.dark *));
:root{color-scheme:light;--background:oklch(.985 .003 90);--foreground:oklch(.2 .01 280);--card:oklch(1 0 0);--card-foreground:oklch(.2 .01 280);--muted:oklch(.95 .01 280);--muted-foreground:oklch(.52 .02 280);--primary:oklch(.5 .2 285);--accent:oklch(.96 .02 285);--border:oklch(.88 .01 280)}
.dark{color-scheme:dark;--background:oklch(.2 .005 280);--foreground:oklch(.96 .005 280);--card:oklch(.25 .008 280);--card-foreground:oklch(.96 .005 280);--muted:oklch(.3 .01 280);--muted-foreground:oklch(.7 .02 280);--primary:oklch(.75 .15 285);--accent:oklch(.31 .03 285);--border:oklch(1 0 0 / .14)}
@theme inline{--color-background:var(--background);--color-foreground:var(--foreground);--color-card:var(--card);--color-card-foreground:var(--card-foreground);--color-muted:var(--muted);--color-muted-foreground:var(--muted-foreground);--color-primary:var(--primary);--color-accent:var(--accent);--color-border:var(--border)}
@layer base{*{@apply border-border}body{@apply bg-background text-foreground}}
`;

export async function project(modules, { app = '平常排版.jsx', lib, dev = false, names = false, base = '/', also, inject = '', files: more = {} } = {}) {      // more：除了主文件，应用还有哪几个文件
  const nm = path.resolve(modules), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kineko-app-')), pkg = path.join(dir, 'kineko'), web = path.join(dir, 'web');
  // 一、打包。以前的原型是一个文件，要先构建
  const env = { ...process.env, npm_config_cache: path.join(dir, 'cache'), npm_config_update_notifier: 'false' }, tgz = (lib ? await prototype() : fs.mkdirSync(pkg), execFileSync('npm', ['pack', '--silent', '--offline', '--pack-destination', pkg], { cwd: lib ? pkg : root, env }).toString().trim());
  async function prototype() {
    const nested = path.join(nm, '.pnpm'), { rolldown } = await import(pathToFileURL(path.join(fs.existsSync(path.join(nm, 'rolldown')) ? path.join(nm, 'rolldown') : path.join(nested, fs.readdirSync(nested).find(d => /^rolldown@\d/.test(d)), 'node_modules/rolldown'), 'dist/index.mjs')));
    const build = await rolldown({ input: path.join(here, lib), external: /^react(-dom)?($|\/)/, logLevel: 'silent', ...(also ? { resolve: { modules: [path.resolve(also)] }, platform: 'browser' } : {}) });      // also：库自己还要用的包放在哪，一起打进去
    await build.write({ file: path.join(pkg, 'dist/index.js'), format: 'esm', minify: !dev && !names }); await build.close();
    fs.writeFileSync(path.join(pkg, 'package.json'), JSON.stringify({ name: 'kineko', version: '0.0.0-probe', type: 'module', exports: './dist/index.js', files: ['dist'], sideEffects: true, peerDependencies: { react: '>=19.2', 'react-dom': '>=19.2' } }));
  }
  // 二、新项目。别的依赖链过去，我们的包照 npm 的做法解开放好
  const own = path.join(web, 'node_modules'); fs.mkdirSync(path.join(own, 'kineko'), { recursive: true }); execFileSync('tar', ['-xzf', path.join(pkg, tgz), '-C', path.join(own, 'kineko'), '--strip-components=1']);
  for (const name of ['react', 'react-dom', 'radix-ui', 'clsx', 'tailwind-merge', 'class-variance-authority', 'lucide-react', 'tailwindcss', 'vite', '@tailwindcss/vite', '@vitejs/plugin-react']) { const to = path.join(own, name); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.symlinkSync(path.join(nm, name), to); }
  fs.mkdirSync(path.join(web, 'src')); fs.copyFileSync(path.join(here, app), path.join(web, 'src/main.jsx')); for (const f in more) fs.writeFileSync(path.join(web, 'src', f), more[f]); fs.writeFileSync(path.join(web, 'src/app.css'), theme); if (!lib) { const main = path.join(web, 'src/main.jsx'); fs.writeFileSync(path.join(web, 'src/kineko-debug.js'), debug); fs.writeFileSync(main, `import './kineko-debug.js';\n${fs.readFileSync(main, 'utf8')}`); }
  fs.writeFileSync(path.join(web, 'package.json'), JSON.stringify({ name: 'web', private: true, type: 'module' }));
  fs.writeFileSync(path.join(web, 'index.html'), `<!doctype html><html lang="zh"><head><meta charset="utf-8"><title>平常的应用</title><link rel="stylesheet" href="/src/app.css"></head><body><div id="root"></div><script type="module" src="/src/main.jsx"></script>${inject}</body></html>`);
  fs.writeFileSync(path.join(web, 'vite.config.js'), `import react from '@vitejs/plugin-react';import tailwindcss from '@tailwindcss/vite';export default{plugins:[react(),tailwindcss()],cacheDir:'.cache'}`);
  // 三、照平常的命令构建
  const log = execFileSync(process.execPath, [path.join(nm, 'vite/bin/vite.js'), 'build', '--base', base, ...(dev ? ['--mode', 'development', '--minify', 'false'] : names ? ['--minify', 'false'] : [])], { cwd: web, env: { ...env, NODE_ENV: dev ? 'development' : 'production' }, stdio: ['ignore', 'pipe', 'pipe'] }).toString();
  const dist = path.join(web, 'dist'), types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml' };
  // 全读进内存再给出去：临时目录随时可能被系统清掉。找不到的地址都给首页，由舞台自己认路
  const files = new Map(fs.readdirSync(dist, { recursive: true }).filter(f => fs.statSync(path.join(dist, f)).isFile()).map(f => [base + f, fs.readFileSync(path.join(dist, f))]));
  const serve = (req, res) => { const p = decodeURIComponent(new URL(req.url, 'http://x').pathname), file = files.has(p) ? p : base + 'index.html'; res.writeHead(200, { 'content-type': types[path.extname(file)] ?? 'application/octet-stream' }); res.end(files.get(file)); };
  return { dir, dist, log, serve, tgz: { name: tgz, bytes: fs.statSync(path.join(pkg, tgz)).size }, clean: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
