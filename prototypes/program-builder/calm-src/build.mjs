// node build.mjs: writes ../7-calm.html, one file with its font and data inside
import fs from 'fs';import path from 'path';const h=import.meta.dirname,rd=f=>fs.readFileSync(path.join(h,f),'utf8');
const font=fs.readFileSync(path.join(h,'../../../node_modules/.pnpm/@fontsource-variable+inter@5.3.1/node_modules/@fontsource-variable/inter/files/inter-latin-opsz-normal.woff2')).toString('base64');
const D=JSON.parse(rd('../shared/demo-program.json')),P=D.programs[0],name=Object.fromEntries(D.exercises.map(e=>[e.id,e.name]));
const amount=s=>s.kind==='reps'?{k:'reps',a:s.reps,...(s.repsMax?{b:s.repsMax}:{})}:s.kind==='max'?{k:'max'}:s.metres?{k:'m',a:s.metres}:{k:'s',a:s.seconds};
const say=e=>name[e.exercise]+' '+e.sets[0].reps+(e.eachSide?' each side':'');
const weeks=P.layout.weeks.map((w,wi)=>({phase:D.phases.find(p=>p.id===P.layout.phases.find(q=>q.from<=wi+1&&q.to>=wi+1).phase).name,
 days:w.sessions.map((s,di)=>({id:'d'+di,name:s.name,warm:[s.warmup.text,...s.warmup.exercises.map(say)].filter(Boolean).join('\n'),
  items:s.blocks.flatMap((b,bi)=>b.items.map((it,ii)=>{const e=it.exercises[0],f=b.format,s0=e.sets[0],o={id:`${di}-${bi}-${ii}`,ex:e.exercise};
   if(b.items.length>1&&f)o.g=`g${di}${bi}`;
   o.sets=f?Array.from({length:f.rounds},()=>({r:amount(s0),kg:s0.load??null})):e.sets.map(x=>({r:amount(x),kg:x.load??null}));
   const rest=s0.rest??f?.rest;if(rest)o.rest=rest;if(s0.tempo)o.tempo=s0.tempo;if(s0.rpe)o.rpe=s0.rpe;if(s0.percent)o.pct=s0.percent;if(e.eachSide)o.each=true;
   if(e.note)o.note=e.note.text??e.note;if(e.coachNote)o.coach=e.coachNote.text;return o}))}))}));
// the coach's other program stands in for what they used last
const recent=[...new Set(D.programs[1].layout.weeks.flatMap(w=>w.sessions).flatMap(s=>s.blocks).flatMap(b=>b.items).flatMap(i=>i?.exercises??[]).map(e=>e?.exercise).filter(Boolean))];
const data='const DATA='+JSON.stringify({exercises:D.exercises,bests:D.bests,recent,program:{title:P.title,weeks}})+';';
fs.writeFileSync(path.join(h,'../7-calm.html'),`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,interactive-widget=resizes-content"><title>Winter strength</title>
<style>${rd('app.css').replace('__FONT__',()=>font)}</style></head><body><div id="app"></div><div id="pop"></div><div id="pad" hidden role="group" aria-label="Number pad"></div><p id="live" role="status" class="sr"></p>
<script>${data}\n${rd('app.js')}</script></body></html>`);
