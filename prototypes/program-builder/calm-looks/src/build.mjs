// node build.mjs: writes the three self-contained looks beside this folder
import fs from 'fs';import path from 'path';const h=import.meta.dirname,rd=f=>fs.readFileSync(path.join(h,f),'utf8');
const font=fs.readFileSync(path.join(h,'../../../../node_modules/.pnpm/@fontsource-variable+inter@5.3.1/node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2')).toString('base64');
const data=rd('data.js'),css=rd('base.css').replace('__FONT__',font),I=new Function(data.match(/const I=.*;/)[0]+'return I')();
for(const f of ['1-columns.html','2-one-day.html','3-across.html'])fs.writeFileSync(path.join(h,'..',f),rd(f).replace('/*BASE*/',()=>css).replace('/*DATA*/',()=>data).replace(/%([lrmu])%/g,(_,k)=>I[k]));
