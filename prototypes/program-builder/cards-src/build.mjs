// node build.mjs: writes ../8-cards.html, one file with its font inside
import fs from 'fs';
import path from 'path';

const here = import.meta.dirname;
const read = f => fs.readFileSync(path.join(here, f), 'utf8');
const font = fs.readFileSync(path.join(here, '../../../node_modules/.pnpm/@fontsource-variable+inter@5.3.1/node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2')).toString('base64');

fs.writeFileSync(path.join(here, '../8-cards.html'), `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Exercises</title>
<style>${read('app.css').replace('__FONT__', () => font)}</style></head>
<body><div id="app"></div><div id="pop"></div><div id="pad"></div><div id="over"></div><div id="toast" role="status"></div>
<script>${read('app.js')}</script></body></html>`);
