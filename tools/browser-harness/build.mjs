// Bundles the REAL Dashboard of a project tree into a browser page with a mock Supabase.
// usage: node build.mjs <projectRoot> <outDir>
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync, rmSync, copyFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
const require = createRequire((process.env.HARNESS_NODE_MODULES || '/opt/npm-tools/node_modules') + '/');
const esbuild = require('esbuild');
const ROOT = resolve(process.argv[2]), OUT = resolve(process.argv[3]), HERE = import.meta.dirname;
rmSync(OUT, { recursive: true, force: true }); mkdirSync(join(OUT, 'css'), { recursive: true });

const walk = (d, acc = []) => { for (const n of readdirSync(d)) { if (['node_modules', '.next', '.test-build'].includes(n)) continue; const p = join(d, n); statSync(p).isDirectory() ? walk(p, acc) : /\.(tsx?|jsx?)$/.test(n) && acc.push(p); } return acc; };
const files = ['components', 'lib', 'app'].flatMap((d) => existsSync(join(ROOT, d)) ? walk(join(ROOT, d)) : []);
const namesFrom = (mod) => { const set = new Set(); const re = new RegExp(`import\\s*(?:type\\s*)?\\{([^}]*)\\}\\s*from\\s*['"]${mod}['"]`, 'g'); for (const f of files) { const s = readFileSync(f, 'utf8'); let m; while ((m = re.exec(s))) m[1].split(',').map((x) => x.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0]).filter(Boolean).forEach((n) => set.add(n)); } return [...set]; };
const lucide = namesFrom('lucide-react').filter((n) => /^[A-Z]/.test(n) && !['LucideIcon'].includes(n));
const lucideSrc = `import React from 'react';\nconst mk=(n)=>{const C=React.forwardRef(({size=24,className,strokeWidth,...r},ref)=><svg ref={ref} data-icon={n} width={size} height={size} viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth||2} {...r}><rect x="4" y="4" width="16" height="16" rx="3"/></svg>);C.displayName=n;return C};\n${lucide.map((n) => `export const ${n}=mk('${n}');`).join('\n')}\n`;
const motionSrc = `import React from 'react';
const STRIP=['initial','animate','exit','transition','whileHover','whileTap','layout','layoutId','variants','custom','drag','onAnimationComplete'];
const cache={};
const make=(tag)=>cache[tag]||(cache[tag]=React.forwardRef((props,ref)=>{const p={};for(const k in props)if(!STRIP.includes(k))p[k]=props[k];return React.createElement(tag,{...p,ref})}));
export const motion=new Proxy({},{get:(_,tag)=>make(String(tag))});
export const AnimatePresence=({children})=>React.createElement(React.Fragment,null,children);
`;
const dynamicSrc = `import React from 'react';\nexport default function dynamic(loader,opts={}){const L=React.lazy(()=>loader().then(C=>({default:C})));const F=opts.loading;return function D(props){return React.createElement(React.Suspense,{fallback:F?React.createElement(F):null},React.createElement(L,props))}}\n`;

const tryExt = (base) => { for (const e of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) { const p = base + e; if (existsSync(p) && statSync(p).isFile()) return p; } return null; };
const plugin = {
  name: 'mieflow-harness',
  setup(b) {
    b.onResolve({ filter: /^lucide-react$/ }, () => ({ path: 'lucide', namespace: 'stub' }));
    b.onResolve({ filter: /^framer-motion$/ }, () => ({ path: 'motion', namespace: 'stub' }));
    b.onResolve({ filter: /^next\/dynamic$/ }, () => ({ path: 'dynamic', namespace: 'stub' }));
    b.onResolve({ filter: /^@supabase\/supabase-js$/ }, () => ({ path: 'sbtypes', namespace: 'stub' }));
    b.onLoad({ filter: /.*/, namespace: 'stub' }, (a) => ({ contents: a.path === 'lucide' ? lucideSrc : a.path === 'motion' ? motionSrc : a.path === 'dynamic' ? dynamicSrc : 'export const createClient=()=>({});', loader: 'jsx', resolveDir: ROOT }));
    b.onResolve({ filter: /^@\// }, (a) => { const rel = a.path.slice(2); if (rel === 'lib/supabase') return { path: join(HERE, 'mock-supabase.ts') }; const p = tryExt(join(ROOT, rel)); return p ? { path: p } : undefined; });
    b.onResolve({ filter: /supabase$/ }, (a) => { if (a.path === './supabase' && a.resolveDir === join(ROOT, 'lib')) return { path: join(HERE, 'mock-supabase.ts') }; });
  },
};
const define = {}; for (const k of ['SITE_URL', 'ADMIN_EMAIL', 'SUPABASE_URL', 'STORE_NAME', 'STORE_ADDRESS', 'STORE_PHONE', 'STORE_FOOTER', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_ANON_KEY']) define[`process.env.NEXT_PUBLIC_${k}`] = 'undefined';
define['process.env.NODE_ENV'] = '"development"';
await esbuild.build({ entryPoints: [join(HERE, 'entry.tsx')], bundle: true, outfile: join(OUT, 'app.js'), format: 'iife', jsx: 'automatic', platform: 'browser', target: 'es2020', define, plugins: [plugin], nodePaths: [process.env.HARNESS_NODE_MODULES || '/opt/npm-tools/node_modules'], logLevel: 'error', sourcemap: false, loader: { '.ts': 'ts', '.tsx': 'tsx' } });
const layout = readFileSync(join(ROOT, 'app/layout.tsx'), 'utf8');
const cssOrder = [...layout.matchAll(/import '\.\/([\w.-]+\.css)'/g)].map((m) => m[1]);
cssOrder.forEach((c) => copyFileSync(join(ROOT, 'app', c), join(OUT, 'css', c)));
writeFileSync(join(OUT, 'index.html'), `<!doctype html><html lang="id"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>${cssOrder.map((c) => `<link rel="stylesheet" href="css/${c}"/>`).join('')}</head><body><div id="root"></div><script src="app.js"></script></body></html>`);
console.log('built', OUT, 'css:', cssOrder.join(' '), 'lucide icons:', lucide.length);
