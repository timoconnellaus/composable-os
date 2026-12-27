// node shoot.mjs: pictures of each look, at rest and with one exercise open
import {createRequire} from 'module';import path from 'path';const h=import.meta.dirname;
const {chromium}=createRequire(path.join(h,'../../../../node_modules/.pnpm/playwright@1.64.1/node_modules/playwright/'))('playwright');
const b=await chromium.launch();
for(const f of ['1-columns','2-one-day','3-across'])for(const [t,w,ht,s,q] of [['at-rest',1440,900,'light',''],['open',1440,900,'light','?open'],['open-dark',1440,900,'dark','?open'],['phone',390,844,'light','?open']]){const p=await b.newPage({viewport:{width:w,height:ht},deviceScaleFactor:2,colorScheme:s});p.on('pageerror',e=>console.log(f,e.message));await p.goto('file://'+path.join(h,'..',f+'.html')+q);await p.evaluate(()=>document.fonts.ready);console.log(f,t,await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight]).then(String));await p.screenshot({path:path.join(h,'../shots',`look-${f}-${t}.png`)});await p.close()}
await b.close();
