// Shared by every journey. Runs in the browser and in the recorder.
var R={rec:false,focus:null};
var esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
var P={chev:'<path d="m9 18 6-6-6-6"/>',back:'<path d="m15 18-6-6 6-6"/>',down:'<path d="m6 9 6 6 6-6"/>',plus:'<path d="M5 12h14M12 5v14"/>',check:'<path d="M20 6 9 17l-5-5"/>',x:'<path d="M18 6 6 18M6 6l12 12"/>',search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/>',book:'<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="10"/>',cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',zap:'<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',bell:'<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20h4"/>',repeat:'<path d="m17 2 4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>',cam:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',send:'<path d="m22 2-7 20-4-9-9-4z"/>',award:'<circle cx="12" cy="9" r="6"/><path d="m8.5 14-1.5 8 5-3 5 3-1.5-8"/>',grip:'<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>'};
var HEX={dark:{ink:'#f3f4fb',mu:'#a3a9c9',pri:'#c4f23a',pink:'#0b1437',bar:'#a9aecb',bg:'#070b1f'},light:{ink:'#0b1437',mu:'#5a6182',pri:'#c4f23a',pink:'#0b1437',bar:'#a9aecb',bg:'#ffffff'}};
var col=c=>c[0]==='#'?c:R.rec?HEX[R.theme][c]:c==='bar'?'#a9aecb':`var(--${c})`;
var ic=(n,z=22,w=2,c='ink')=>`<svg width="${z}" height="${z}" viewBox="0 0 24 24" fill="none" stroke="${col(c)}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n]}</svg>`;
var inp=(n,v,ph='',cls='',t='text')=>R.rec?`<div class="fld ${cls} ${R.focus===n?'f':''}" data-i="${n}">${v!==''&&v!=null?esc(v):`<span class="ph">${ph||'&nbsp;'}</span>`}${R.focus===n?'<span style="border-left:2px solid currentColor;margin-left:1px"></span>':''}</div>`:`<input class="fld ${cls}" id="i-${n}" data-i="${n}" value="${esc(v??'')}" placeholder="${esc(ph)}" aria-label="${esc(ph||n)}" autocomplete="off" inputmode="${t}">`;
var a=(act,cls,html,st='')=>`<div class="${cls}" data-a="${act}" role="button" tabindex="0" ${st?`style="${st}"`:''}>${html}</div>`;
var btn=(act,t,c='')=>a(act,'btn '+c,t);
var chip=(act,t,on,c='')=>a(act,`chip ${c} ${on?'on':''}`,t);
var av=(n,st='')=>`<div class="av" style="${st}">${n.split(' ').map(x=>x[0]).join('').slice(0,2)}</div>`;
var tick=(act,on)=>a(act,'tick '+(on?'on':''),on?ic('check',18,3,'pink'):'');
var sw=(act,on)=>a(act,'sw '+(on?'on':''),'');
var li=(act,t,sub='',right='',left='')=>a(act,'li',`${left}<div class="g"><div style="font-weight:600">${t}</div>${sub?`<div class="mu sm">${sub}</div>`:''}</div>${right}`);
Object.defineProperty(globalThis,"chev",{get:()=>`<div class="mu">${ic('chev',20,2,'mu')}</div>`});
var bar=(n,m)=>`<div class="bar"><div style="width:${Math.min(100,100*n/m)}%"></div></div>`;
var toast=(t,b='',bottom=88)=>`<div class="toast" style="bottom:${bottom}px"><div class="g">${t}</div>${b}</div>`;
var undo=act=>a(act,'','Undo','font-weight:800;text-decoration:underline');
var tabs=on=>`<div class="tabs">${[['home','Home'],['book','Book'],['cal','Calendar'],['zap','Training'],['user','Account']].map(([i,t])=>`<div class="${on===t?'on':''}">${ic(i,24,2,on===t?'pri':'bar')}${t}</div>`).join('')}</div>`;
// top and bottom are the space kept for bars
var scr=(html,top=0,bottom=0)=>`<div class="scroll" data-s style="top:${top}px;bottom:${bottom}px"><div class="in" data-in>${html}</div></div>`;
var backTo=(act,t)=>a(act,'back',ic('back',20)+`<span>${t}</span>`);
var chart=(pts,labs,{w=330,h=150,unit=''}={})=>{const mn=Math.min(...pts),mx=Math.max(...pts),y=v=>h-32-(mx===mn?.5:(v-mn)/(mx-mn))*(h-72),x=i=>18+i*(w-36)/Math.max(1,pts.length-1);
return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="display:block;margin:0 auto"><polyline fill="none" stroke="${col("pri")}" stroke-width="3" stroke-linejoin="round" points="${pts.map((p,i)=>x(i)+','+y(p)).join(' ')}"/>${pts.map((p,i)=>`<circle cx="${x(i)}" cy="${y(p)}" r="${i===pts.length-1?6:4}" fill="${col("pri")}"/>${i===0||i===pts.length-1?`<text x="${x(i)}" y="${y(p)-((i===0?pts[1]>p:pts[i-1]>p)?28:13)}" font-size="14" font-weight="700" fill="${col("ink")}" text-anchor="${i?'end':'start'}">${p}${unit}</text>`:''}<text x="${x(i)}" y="${h-6}" font-size="12.5" fill="${col("mu")}" text-anchor="${i===0?'start':i===pts.length-1?'end':'middle'}">${labs[i]}</text>`).join('')}</svg>`};
var J=[];
var journey=j=>J.push(j);
