{
const top=(t='')=>`<div class="top row"><div>${ic('menu',24,2,'#f3f4fb')}</div><div class="g b">Kestrel Lane Gym</div><div>${ic('bell',22,2,'#a9aecb')}</div>${av('Tess Walker','width:32px;height:32px;line-height:32px;font-size:12px')}</div>`;
const bx='border:1px solid var(--ln);background:#fff';
const cd=(h,st='')=>`<div class="card" style="${bx};${st}">${h}</div>`;
/* a coach's day */
const day={
today:s=>top()+scr(`<h1>Today</h1><p class="mu">Tue 2 Feb · 5 on, ${s.done?2:1} done</p>
<div style="margin-top:14px">${cd(li('x','6:30 am · Omar Haddad','Personal training, 45 min',`<div class="tag">Done</div>`)+li(s.done?'x':'open','9:30 am · Priya Nair','Personal training, 60 min',s.done?'<div class="tag">Done</div>':chev))}</div>
<div style="margin-top:12px">${cd(li('x','12:00 pm · Small group','3 of 4 booked · each on their own program',chev)+li('x','4:00 pm · Juniors','11 booked',chev)+li('x','5:30 pm · Grace Papadopoulos','Movement check, 45 min · first visit',chev))}</div>
<div style="margin-top:20px" class="row">${btn('x','Book in','g')}${btn('x','My hours','g')}</div>`,56)+(s.t?toast(s.t,undo('x'),24):''),
one:s=>top()+scr(`${backTo('today','Today')}<div class="row">${av('Priya Nair')}<div class="g"><h1 style="font-size:22px">Priya Nair</h1><div class="mu sm">9:30 to 10:30 am · personal training</div></div></div>
<div style="margin-top:14px">${cd(li('x','10 pack','6 left, use by Fri 30 Apr','<div class="big" style="font-size:24px">6</div>'))}</div>
<h2>Since last time</h2>${cd(li('x','Lower body','Sat 30 Jan · own workout · back squat 5 at 65 kg')+li('x','Check-in','Slept OK, training went well'))}
<h2>Today’s program</h2>${cd(li('x','Push and pull','6 exercises · week 3 of 8',chev))}
`,56,s.asked?0:84)+`<div class="foot row">${btn('x','No-show')}${btn('mark','Mark done','p g')}</div>`,
next:s=>day.one(s)+`<div class="shade"></div><div class="sheet"><h1 style="font-size:21px">Book Priya’s next?</h1>
<div style="margin-top:14px">${cd(li('p:one','Next Tuesday, 9:30 am','Tue 9 Feb',`<div class="radio ${s.p==='one'?'on':''}"></div>`)+li('p:all','Every Tuesday, 9:30 am','Holds the time while a pack or plan pays',`<div class="radio ${s.p==='all'?'on':''}"></div>`)+li('p:other','Another time','',`<div class="radio ${s.p==='other'?'on':''}"></div>`))}</div>
${s.p==='all'?`<p class="mu" style="margin-top:12px">5 sessions left, enough until Tue 9 Mar.</p>`:''}
<div style="margin-top:16px">${btn('bookit','Book','p')}</div><div style="margin-top:10px">${btn('no','Not now')}</div></div>`};
journey({id:'a-coachs-day',t:'Finish a session, book the next',who:'Coach',size:'phone light',start:()=>({v:'today',p:'one'}),view:s=>day[s.v](s),
act:{open:s=>{s.v='one'},today:s=>{s.v='today'},mark:s=>{s.v='next'},p:(s,p)=>{s.p=p},bookit:s=>{s.done=true;s.t=s.p==='all'?'Priya has every Tuesday, 9:30 am':'Priya is booked, Tue 9 Feb, 9:30 am';s.v='today'},no:s=>{s.done=true;s.t='Session done';s.v='today'}},
play:['open',{hold:2},'mark',{hold:1.2},'p:all',{hold:1.8},'bookit',{hold:2.5}]});

/* skills and moving up */
const sk=['Forward roll, both sides','Front stance','Three-step combination','Names five techniques'];
const kids=[['Leo Nair',14,3],['Mia Torres',15,4],['Finn Okafor',11,2],['Isla Bennett',9,4],['Noah Kim',6,1]];
const belt=(c,w=36)=>`<div class="belt" style="background:${c};width:${w}px"></div>`,Y='#ffd43b',O='#ff8a3d';
const mv={
list:s=>top()+scr(`${backTo('x','Today')}<h1>Juniors</h1><p class="mu">Today 4:00 pm · 11 booked</p><div class="seg" style="margin-top:14px"><div>Who’s here</div><div class="on">Levels</div></div>
<h2>Yellow belts</h2>${cd(kids.map(([n,c,k],i)=>{const cl=i?c:c+1,kk=i?k:s.sk.filter(Boolean).length,r=cl>=15&&kk===4;return li(i?'x':'leo',n,`${cl} of 15 classes · ${kk} of 4 skills`,r?`<div class="tag" style="background:var(--pri)">${!i&&s.inv||i===1?'Invited':'Ready'}</div>`:chev,belt(Y))}).join(''))}`,56)+(s.inv&&s.v==='list'?toast('Leo is invited. We’ve told a parent.',undo('x'),24):''),
leo:s=>{const n=s.sk.filter(Boolean).length;return top()+scr(`${backTo('list','Juniors')}<div class="row">${av('Leo Nair')}<div class="g"><h1 style="font-size:22px">Leo Nair</h1><div class="mu sm">Yellow belt since Sat 24 Oct</div></div>${belt(Y,54)}</div>
<h2>For orange belt</h2><div class="card pad" style="${bx}"><div class="row" style="margin-bottom:8px"><div class="g b">Classes</div><div class="b">15 of 15</div></div>${bar(15,15)}</div>
<div style="margin-top:12px">${cd(sk.map((k,i)=>a('sk:'+i,'li',`<div class="g" style="font-weight:600">${k}</div><div class="tick ${s.sk[i]?'on':''}">${s.sk[i]?ic('check',18,3,'pink'):''}</div>`)).join(''))}</div>`,56,n===4?84:0)+(n===4?`<div class="foot">${btn('invite','Invite to grading, Sat 27 Feb','p')}</div>`:'')},
grade:s=>top()+scr(`${backTo('x','Events')}<h1>Grading</h1><p class="mu">Sat 27 Feb, 10:00 am · 6 of 6 here</p>
<div style="margin-top:14px">${cd(['Leo Nair','Mia Torres','Ruby Walsh','Sam Petrov','Ella Marsh','Jack Lowe'].map((n,i)=>`<div class="li"><div class="g"><div style="font-weight:600">${n}</div><div class="mu sm row" style="gap:6px">${i<4?'For orange belt':'For green belt'}</div></div>${s.res[i]?a('un:'+i,'row',`${belt(i<4?O:'#2fa35a')}<div class="b">Passed</div>`,'gap:8px;padding:8px 0'):`${btn('not:'+i,'Not yet','s')}${btn('pass:'+i,'Pass','p s')}`}</div>`).join(''))}</div>`,56)+(s.res[0]?toast('Leo is an orange belt',undo('un:0'),24):'')};
journey({id:'move-someone-up',t:'Tick skills, move someone up',who:'Coach',size:'phone light',start:()=>({v:'list',sk:[1,1,1,0],res:{}}),view:s=>mv[s.v](s),act:{leo:s=>{s.v='leo'},list:s=>{s.v='list'},sk:(s,i)=>{s.sk[i]=s.sk[i]?0:1},invite:s=>{s.inv=true;s.v='list'},day:s=>{s.v='grade'},pass:(s,i)=>{s.res[i]=1},un:(s,i)=>{delete s.res[i]},not:()=>{}},
play:['leo','sk:3',{hold:1.3},'invite',{hold:1.8},{do:s=>{s.v='grade'},cap:'Sat 27 Feb',hold:1.4},'pass:0',{hold:2.5}],jump:['Grading day','day']});
}
