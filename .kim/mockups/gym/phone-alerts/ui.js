// Shared pieces. Plain strings, so a browser and node draw the same screens.
const P={
 back:'<path d="m15 18-6-6 6-6"/>',next:'<path d="m9 18 6-6-6-6"/>',down:'<path d="m6 9 6 6 6-6"/>',
 filter:'<path d="M3 6h18M7 12h10M10 18h4"/>',cal:'<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
 book:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',train:'<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 4-7 8-7s7 2 8 7"/>',home:'<path d="m3 11 9-8 9 8v10H3z"/>',check:'<path d="M20 6 9 17l-5-5"/>',
 rep:'<path d="m17 2 4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15"/><path d="m7 22-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
 x:'<path d="M18 6 6 18M6 6l12 12"/>',plus:'<path d="M12 5v14M5 12h14"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 video:'<rect x="2" y="6" width="13" height="12" rx="2"/><path d="m15 11 7-4v10l-7-4"/>',warn:'<path d="M12 3 2 21h20z"/><path d="M12 10v5M12 18v.5"/>'};
const ic=(n,s=20,c='currentColor')=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${P[n]}</svg>`;
const AV={'Jonah Reyes':'#b4532a','Mia Laurent':'#7a3b8f','Sam Okafor':'#1f6f6b','Ruth Adeyemi':'#355fa8'};
const COL=['#355fa8','#b4532a','#1f6f6b','#7a3b8f','#8a6d1c','#a23b57'];
const av=(n,st='')=>{const h=[...n].reduce((a,c)=>a+c.charCodeAt(0),0);return `<div class="av" style="background:${AV[n]||COL[h%6]};${st}">${n.split(' ').map(w=>w[0]).join('').slice(0,2)}</div>`};
const S={strength:'#e2662f',mind:'#0d9488',cardio:'#e11d48',kids:'#f0b429'};
const to=(id,cls,html,st='')=>`<div role="button" tabindex="0" data-to="${id}" class="${cls}"${st?` style="${st}"`:''}>${html}</div>`;
// a phone screen
const phone=(tab,html,{time='9:15',mode='dark',over='',tabs=1}={})=>`<div class="m ph ${mode}"><div class="status"><span>${time}</span><span>${'▂▄▆'}</span></div><div class="brand">Kestrel Lane Gym</div><div class="body">${html}</div>${tabs?`<div class="tabs">${[['Home','home',''],['Book','book','book'],['Calendar','cal','cal'],['Training','train',''],['Account','user','']].map(([n,i,g])=>`<div data-tab ${g?`data-to="${g}"`:''} class="${n==tab?'on':''}">${ic(i,22,n==tab?(mode=='dark'?'#c4f23a':'#0f1533'):'currentColor')}${n}</div>`).join('')}<div class="homebar"></div></div>`:''}${over}</div>`;
const toast=(t,u)=>`<div class="toast"><span>${t}</span>${u?to(u,'','<u>Undo</u>'):''}</div>`;
const sheet=(close,html)=>`<div class="scrim" data-to="${close}"></div><div class="sheet"><div class="grab"></div>${html}</div>`;
const facts=r=>`<div class="facts">${r.map(([k,v,g])=>g?to(g,'',`<span class="k">${k}</span><span class="v">${v}</span>`):`<div><span class="k">${k}</span><span class="v">${v}</span></div>`).join('')}</div>`;
const sw=on=>`<div class="sw ${on?'on':''}"><i></i></div>`;
if(typeof module!=='undefined')module.exports={ic,av,S,to,phone,toast,sheet,facts,sw};
