{
const root=document.getElementById('app'),nav=document.getElementById('nav'),stage=document.getElementById('stage');let j,s;
const fit=()=>{const [w,h]=j.size.startsWith('phone')?[390,844]:[1280,800],k=Math.min(1,innerWidth/w);root.style.transform=`scale(${k})`;stage.style.width=w*k+'px';stage.style.height=h*k+'px'};
const draw=()=>{const old=[...root.querySelectorAll('[data-s]')].map(e=>e.scrollTop),f=document.activeElement?.dataset?.i,c=f&&document.activeElement.selectionStart,v=s.v;
root.innerHTML=j.view(s);root.className='app '+j.size;if(v===draw.v)root.querySelectorAll('[data-s]').forEach((e,i)=>e.scrollTop=old[i]||0);draw.v=v;
if(f){const e=root.querySelector(`[data-i="${f}"]`);if(e){e.focus();try{e.setSelectionRange(c,c)}catch{}}}};
const open=id=>{j=J.find(x=>x.id===id)||J[0];s=j.start();draw.v=null;if(document.activeElement)document.activeElement.blur();draw();fit();document.title=j.t;
nav.innerHTML=J.map(x=>`<a href="#${x.id}" class="${x===j?'on':''}">${x.t}</a>`).join('');nav.querySelector('.on')?.scrollIntoView({block:'nearest',inline:'center'});
document.getElementById('again').innerHTML=`<button id="restart">Start again</button>${j.jump?`<button id="jump">Skip to: ${j.jump[0]}</button>`:''}`};
const go=e=>{const t=e.target.closest('[data-a]');if(!t||!root.contains(t))return;const a=t.dataset.a,i=a.indexOf(':'),n=i<0?a:a.slice(0,i),f=j.act[n];if(f){e.preventDefault();f(s,i<0?undefined:a.slice(i+1));if(!s.keepToast&&n!=='save')0;draw()}};
root.addEventListener('click',go);root.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.dataset.a)go(e)});
root.addEventListener('input',e=>{const n=e.target.dataset.i;if(!n)return;j.input?j.input(s,n,e.target.value):s[n]=e.target.value;draw()});
document.getElementById('again').addEventListener('click',e=>{if(e.target.id==='restart')open(j.id);if(e.target.id==='jump'){j.act[j.jump[1]](s);draw()}});
addEventListener('resize',fit);addEventListener('hashchange',()=>open(location.hash.slice(1)));open(location.hash.slice(1));
}
