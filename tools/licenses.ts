/** 配布物に含まれるソフトウェアの著作権表示をまとめる: npm run licenses */
import { readFileSync } from 'node:fs';

const PACKAGES = ['react', 'react-dom', 'scheduler', 'workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies'];
const read = (name: string, file: string) => readFileSync(`node_modules/${name}/${file}`, 'utf8').trim();
console.log('このアプリは，次のソフトウェアを含みます．\n');
for (const name of PACKAGES) {
  const { version, license } = JSON.parse(read(name, 'package.json')) as { version: string; license: string };
  console.log(`${'='.repeat(60)}\n${name} ${version} (${license})\n\n${read(name, 'LICENSE')}\n`);
}
