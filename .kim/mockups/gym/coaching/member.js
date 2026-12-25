{
const seg=(on,list,act)=>`<div class="seg">${list.map(t=>a(`${act}:${t}`,t===on?'on':'',t)).join('')}</div>`;
const exs=['Back squat','Bench press','Bulgarian split squat','Chest-supported row','Hollow body hold','Incline bench press','Lat pulldown','Overhead press','Plank','Push-up','Ring row','Romanian deadlift','Rower','Run'];
const last={'Back squat':[65,5],'Bench press':[40,8],'Ring row':['',10],'Romanian deadlift':[60,8],'Overhead press':[30,6],'Plank':['','0:45'],'Lat pulldown':[42.5,10]};
const goal=(n,of=3)=>`<div class="card pad" style="margin-top:12px"><div class="row" style="margin-bottom:10px"><div class="g b">This week</div><div class="mu sm">5 weeks in a row</div></div><div class="row" style="gap:6px">${[...Array(of)].map((_,i)=>`<div class="g" style="height:10px;border-radius:9px;background:var(${i<n?'--pri':'--ln'})"></div>`).join('')}</div><div class="mu sm" style="margin-top:8px">${n} of ${of} workouts</div></div>`;
const newEx=n=>({n,sets:[0,1,2].map(()=>({kg:(last[n]||[''])[0],r:(last[n]||['',10])[1],done:false}))});

/* 1. Record a workout */
const training=s=>scr(`<h1>Training</h1>
${s.saved?`<div class="card" style="margin-top:14px">${li('x',s.name,'42 min · 6 sets','<div class="tag">Done</div>')}</div>`:''}
${s.plan&&!s.saved?`<div class="card" style="margin-top:14px;background:var(--sf2)">${li('x',`<span style="font-size:19px;font-weight:800">${s.plan.n}</span>`,`${s.plan.d} · ${s.ex.length} exercises · your own`,chev)}</div>`:''}
${goal(s.saved?2:1)}
<div style="margin-top:14px">${btn('start','Start a workout','p')}</div>
<h2>Your workouts</h2><div class="card">
${s.saved&&s.keep?li('x',s.name,'2 exercises','<div class="tag">New</div>'):''}
${li('x','Lower body','4 exercises · last done Sat 30 Jan',chev)}${li('x','Row and core','3 exercises · last done Wed 27 Jan',chev)}</div>
<h2>Before</h2><div class="card">${li('x','History','14 workouts',chev)}${li('x','Progress','',chev)}</div>`,0,74)+tabs('Training')+(s.toast?toast(s.toast,s.toastUndo?undo('x'):''):'');
const startSheet=s=>training(s)+`<div class="shade"></div><div class="sheet"><div class="row"><h1 class="g" style="font-size:21px">Start a workout</h1>${a('close','',ic('x',24),'padding:8px')}</div>
<div class="card" style="background:var(--sf2);margin-top:14px">${li('new','New workout','Add exercises as you go',chev)}${li('later','Set one up for later','Pick a day',chev)}</div>
<h2>Do one again</h2><div class="card" style="background:var(--sf2)">${li('x','Lower body','Sat 30 Jan',chev)}${li('x','Row and core','Wed 27 Jan',chev)}</div></div>`;
const picker=s=>{const q=(s.q||'').toLowerCase(),hit=exs.filter(e=>e.toLowerCase().includes(q));
return scr(`<div class="row"><h1 class="g" style="font-size:21px">Add exercises</h1>${btn('added',s.ex.length?`Done (${s.ex.length})`:'Done','p s')}</div><div style="margin-top:14px">${inp('q',s.q||'','Search')}</div>
${q?'':`<h2>Recent</h2><div class="card">${['Back squat','Romanian deadlift','Ring row'].map(e=>row(s,e)).join('')}</div>`}
<h2>${q?'Found':'All'}</h2><div class="card">${(q?hit:exs).map(e=>row(s,e)).join('')}${q&&!exs.some(e=>e.toLowerCase()===q)?li('own',`Add “${esc(s.q)}”`,'Your own exercise',`<div>${ic('plus')}</div>`):''}</div>`)};
const row=(s,e)=>{const on=s.ex.some(x=>x.n===e);return li('pick:'+e,e,'',`<div style="color:var(${on?'--pri':'--mu'})">${ic(on?'check':'plus',24,on?3:2,on?'pri':'mu')}</div>`)};
const setRow=(s,x,xi)=>x.sets.map((t,i)=>`<div class="row" style="padding:7px 0;gap:8px"><div class="mu b c" style="width:24px">${i+1}</div><div class="g mu sm">${last[x.n]?`${last[x.n][0]?last[x.n][0]+' kg × ':''}${last[x.n][1]}`:'New'}</div>
<div style="width:78px">${inp(`kg-${xi}-${i}`,t.kg,'kg','c','decimal')}</div><div style="width:64px">${inp(`r-${xi}-${i}`,t.r,'reps','c','numeric')}</div>${s.planning?'':a(`tick:${xi}-${i}`,'tick '+(t.done?'on':''),t.done?ic('check',18,3,'pink'):'')}</div>`).join('');
const workout=s=>{const done=s.ex.flatMap(x=>x.sets).filter(t=>t.done).length;return scr(`<div class="row"><div class="g">${s.planning?inp('pname',s.pname,'Name it'):`<h1 style="font-size:21px">New workout</h1><div class="mu">${s.time}</div>`}</div>${s.planning?btn('saveplan','Save',s.ex.length?'p s':'s'):btn('finish','Finish',done?'p s':'s')}</div>
${s.planning?`<div class="chips" style="margin-top:12px">${['Today','Tomorrow','Thu 4','Fri 5'].map(d=>chip('day:'+d,d,s.day===d)).join('')}</div>`:''}
${s.ex.map((x,xi)=>`<div class="card pad" style="margin-top:14px"><div class="row"><div class="g b" style="font-size:18px">${esc(x.n)}</div><div class="mu">${ic('grip',20,3,'mu')}</div></div><div class="row mu" style="gap:8px;font-size:13px;margin-top:8px"><div style="width:24px" class="c">Set</div><div class="g">Last time</div><div style="width:78px" class="c">kg</div><div style="width:64px" class="c">Reps</div>${s.planning?'':'<div style="width:32px"></div>'}</div>${setRow(s,x,xi)}<div class="row" style="margin-top:6px">${a('addset:'+xi,'lnk','+ Set','padding:8px 0')}</div></div>`).join('')}
<div style="margin-top:14px">${btn('add',s.ex.length?'Add exercises':'Add exercises',s.ex.length?'':'p')}</div>`,0,s.rest?70:0)
+(s.rest?`<div class="foot row" style="background:var(--sf2)">${ic('clock')}<div class="g b" style="font-size:19px">Rest ${s.rest}</div>${a('less','b','−15 s','padding:8px')}${a('skip','lnk','Skip','padding:8px')}</div>`:'')};
const finished=s=>scr(`<h1 style="margin-top:26px">Workout done</h1><div class="row" style="margin-top:18px;gap:10px">${[['42','minutes'],[s.ex.flatMap(x=>x.sets).length,'sets']].map(([n,t])=>`<div class="card pad g"><div class="big">${n}</div><div class="mu sm">${t}</div></div>`).join('')}</div>
<div class="card" style="margin-top:14px">${li('x','Back squat','5 at 67.5 kg, up 2.5 kg','<div class="tag" style="background:var(--pri);color:#0b1437">Best yet</div>')}${li('x','Bench press','8 at 40 kg')}</div>
<div class="lab" style="margin-top:22px">Name</div>${inp('name',s.name,'')}
<div class="row" style="margin-top:18px">${`<div class="g b">Keep it to do again</div>`}${sw('keep',s.keep)}</div>`,0,90)+`<div class="foot">${btn('save','Save workout','p')}</div>`;
const V={training,startSheet,picker,workout,finished};
const act={start:s=>{s.v='startSheet'},close:s=>{s.v='training'},new:s=>{s.planning=false;s.ex=[];s.v='workout';s.time='0:04'},later:s=>{s.planning=true;s.ex=[];s.pname='';s.day='Tomorrow';s.v='workout'},
add:s=>{s.v='picker';s.q=''},pick:(s,e)=>{const i=s.ex.findIndex(x=>x.n===e);i<0?s.ex.push(newEx(e)):s.ex.splice(i,1)},own:s=>{s.ex.push({n:s.q,sets:[0,1,2].map(()=>({kg:'',r:10}))});s.q=''},added:s=>{s.v='workout'},
tick:(s,k)=>{const [x,i]=k.split('-');const t=s.ex[x].sets[i];t.done=!t.done;s.rest=t.done?'1:30':null},skip:s=>{s.rest=null},less:s=>{s.rest='1:15'},addset:(s,x)=>{const l=s.ex[x].sets;l.push({...l[l.length-1],done:false})},
finish:s=>{if(!s.ex.length){s.v='picker';return}s.v='finished';s.rest=null},keep:s=>{s.keep=!s.keep},save:s=>{s.v='training';s.saved=true;s.toast='Saved'},day:(s,d)=>{s.day=d},
saveplan:s=>{if(!s.ex.length){s.v='picker';return}s.plan={n:s.pname||'New workout',d:s.day};s.v='training';s.toast=`${s.plan.n} is set for ${s.day==='Today'?'today':s.day==='Tomorrow'?'tomorrow':s.day+' Feb'}`;s.toastUndo=true}};
const input=(s,n,v)=>{const m=n.match(/^(kg|r)-(\d+)-(\d+)$/);if(m)s.ex[m[2]].sets[m[3]][m[1]]=v;else s[n]=v};
const start=()=>({v:'training',ex:[],name:'Tuesday workout',keep:false,time:'0:04',day:'Tomorrow',pname:''});
journey({id:'record-a-workout',t:'Record your own workout',who:'Member',size:'phone dark',start,view:s=>V[s.v](s),act,input,play:[
'start','new','add','pick:Back squat',['q','bench'],'pick:Bench press','added',['kg-0-0','67.5'],'tick:0-0',{do:s=>{s.time='4:10';s.ex[0].sets[1].kg='67.5'}},'tick:0-1',{do:s=>{s.ex[0].sets.forEach(t=>{t.done=true;t.kg='67.5'});s.ex[1].sets.forEach(t=>t.done=true);s.time='41:52';s.rest=null},hold:1.4},'finish',['name','Squat and bench'],'keep','save',{hold:2.5}]});
journey({id:'set-up-a-workout',t:'Set one up for tomorrow',who:'Member',size:'phone dark',start,view:s=>V[s.v](s),act,input,play:[
'start','later',['pname','Upper body'],'add','pick:Ring row',['q','overhead'],'pick:Overhead press','added',{scroll:0},['kg-1-0','32.5'],'addset:0','saveplan',{hold:2.5}]});

/* 3. Book a coach */
const co={Tess:['Tess Walker',0],Kai:['Kai Mercer',0],Rosa:['Rosa Delgado',10]};
const len={30:50,45:70,60:85};
const bk={
list:s=>scr(`<h1>Book</h1><div style="margin-top:14px">${seg('One to ones',['Classes','One to ones','Rooms'],'x')}</div>
<div class="card" style="margin-top:16px">${li('pt','Personal training','30, 45 or 60 min · from $50',chev)}${li('x','Movement check','45 min · $70',chev)}${li('x','Boxing lesson','30 min · $50',chev)}${li('x','Massage','60 min · $110',chev)}</div>
<h2>Your pack</h2><div class="card pad"><div class="row"><div class="g b">Personal training, 10 pack</div><div class="b">6 left</div></div><div class="mu sm">Use them by Fri 30 Apr</div></div>`,0,74)+tabs('Book'),
pick:s=>scr(`${backTo('home','Book')}<h1>Personal training</h1>
<div class="lab" style="margin-top:18px">Who is it for?</div><div class="chips">${['Me','Leo','Ava'].map(n=>chip('who:'+n,n,s.who===n)).join('')}</div>
${s.who!=='Me'?`<div class="warn" style="margin-top:12px"><b>${s.who} is ${s.who==='Leo'?9:6}.</b> Personal training is from age 14.</div>`:`
<div class="lab" style="margin-top:18px">How long?</div><div class="row" style="gap:8px">${[30,45,60].map(l=>a('len:'+l,`chip sq g c ${s.len==l?'on':''}`,`${l} min<div style="font-weight:500;font-size:14px">$${len[l]}</div>`)).join('')}</div>
<div class="lab" style="margin-top:18px">Coach</div><div class="card">${li('coach:Any','Anyone free','',`<div class="radio ${s.coach==='Any'?'on':''}"></div>`)}${Object.entries(co).map(([k,[n,x]])=>li('coach:'+k,n,x?`$${x} more`:k==='Tess'?'Your coach':'',`<div class="radio ${s.coach===k?'on':''}"></div>`,av(n))).join('')}</div>`}`,0,90)+(s.who==='Me'?`<div class="foot">${btn('times','See times','p')}</div>`:''),
time:s=>{const T={3:['6:30 am','9:15 am','12:00 pm','5:30 pm'],4:['6:30 am','7:30 am','10:45 am','4:00 pm','6:15 pm'],5:['7:30 am','12:00 pm'],6:['8:00 am','9:00 am']};
return scr(`${backTo('pt','Personal training')}<h1>Pick a time</h1><p class="mu">${s.len} min with ${s.coach==='Any'?'anyone free':co[s.coach][0]}</p>
<div class="row" style="gap:8px;margin-top:16px">${[[2,'Tue'],[3,'Wed'],[4,'Thu'],[5,'Fri'],[6,'Sat']].map(([d,w])=>a('date:'+d,`chip sq g c ${s.date==d?'on':''}`,`<div style="font-size:13px;font-weight:500">${w}</div><div style="font-size:19px;font-weight:800">${d}</div>`,T[d]?'':'opacity:.35')).join('')}</div>
<div style="margin-top:18px">${(T[s.date]||[]).map(t=>`<div style="margin-bottom:10px">${a('time:'+t,'chip sq c '+(s.time===t?'on':''),t)}</div>`).join('')||'<p class="mu">No times left. Try another day.</p>'}</div>`)},
check:s=>scr(`${backTo('times','Times')}<h1>Check and book</h1><div class="card" style="margin-top:16px">${li('x','Personal training',`${s.len} min · on the gym floor`)}${li('x',`Thu ${s.date} Feb, ${s.time}`,'')}${li('x',co[s.coach][0],'',``,av(co[s.coach][0]))}</div>
<h2>Pay with</h2><div class="card">${li('pay:pack','10 pack','6 left, 5 after this',`<div class="radio ${s.pay==='pack'?'on':''}"></div>`)}${li('pay:card',`$${len[s.len]+co[s.coach][1]} now`,'Visa ending 4242',`<div class="radio ${s.pay==='card'?'on':''}"></div>`)}</div>
<p class="mu sm" style="margin-top:16px">Cancel for free until Wed ${s.date-1} Feb, ${s.time}. After that it uses the session.</p>`,0,90)+`<div class="foot">${btn('book','Book','p')}</div>`,
cal:s=>scr(`<h1>Calendar</h1><h2>Today</h2><div class="card">${li('x','5:30 pm · Strength','45 min · Kai Mercer','<div class="tag">Booked</div>')}</div>
<h2>Thu ${s.date} Feb</h2><div class="card">${li('x',`${s.time} · Personal training`,`${s.len} min · ${co[s.coach][0]}`,'<div class="tag" style="background:var(--pri);color:#0b1437">Booked</div>')}</div>
<h2>Sat 6 Feb</h2><div class="card">${li('x','9:00 am · Juniors','Leo · Rosa Delgado','<div class="tag">Booked</div>')}</div>`,0,74)+tabs('Calendar')+toast(`Booked with ${s.coach}, Thu ${s.date} Feb`,undo('x'))};
journey({id:'book-a-coach',t:'Book a coach',who:'Member',size:'phone dark',start:()=>({v:'list',who:'Me',len:45,coach:'Tess',date:3,pay:'pack'}),view:s=>bk[s.v](s),
act:{home:s=>{s.v='list'},pt:s=>{s.v='pick'},who:(s,x)=>{s.who=x},len:(s,x)=>{s.len=+x},coach:(s,x)=>{s.coach=x},times:s=>{s.v='time'},date:(s,d)=>{s.date=+d;s.time=null},time:(s,t)=>{s.time=t;if(s.coach==='Any')s.coach='Kai';if(s.date<3)return;s.v='check'},pay:(s,p)=>{s.pay=p},book:s=>{s.v='cal'}},
play:['pt','len:60','coach:Tess','times','date:4','time:6:30 am',{hold:1.6},'book',{hold:2.5}]});

/* 4. Cancel late */
const lt={
cal:s=>scr(`<h1>Calendar</h1><h2>Tomorrow, Wed 3 Feb</h2><div class="card">${s.gone?li('x','6:00 pm · Mobility','45 min · Rosa Delgado','<div class="tag">Booked</div>'):li('open',`${s.t||'7:00 am'} · Personal training`,'45 min · Kai Mercer',chev)+li('x','6:00 pm · Mobility','45 min · Rosa Delgado','<div class="tag">Booked</div>')}</div>
${s.moved?`<h2>Fri 5 Feb</h2><div class="card">${li('x','12:00 pm · Personal training','45 min · Kai Mercer','<div class="tag" style="background:var(--pri);color:#0b1437">Moved</div>')}</div>`:''}`,0,74)+tabs('Calendar')+(s.moved?toast('Moved to Fri 5 Feb, 12:00 pm. We’ve told Kai.'):s.gone?toast('Cancelled. $35 is on its way back.'):''),
one:s=>scr(`${backTo('cal','Calendar')}<h1>Personal training</h1><div class="card" style="margin-top:16px">${li('x','Tomorrow, 7:00 to 7:45 am','15 hours from now')}${li('x','Kai Mercer','','',av('Kai Mercer'))}${li('x','$70 paid','Visa ending 4242')}</div>
<h2>Good to know</h2><p class="mu">Bring shoes for lifting and a towel.</p>
<div style="margin-top:26px">${btn('move','Move')}</div><div style="margin-top:12px">${btn('cancel','Cancel booking')}</div>`),
sheet:s=>lt.one(s)+`<div class="shade"></div><div class="sheet"><h1 style="font-size:21px">Cancel tomorrow?</h1><div class="warn" style="margin-top:14px"><b>You get $35 back, not $70.</b><br>It was free to cancel until 7:00 am today.</div>
<p style="margin-top:14px">Moving it is still free until 3:00 am.</p>
<div style="margin-top:18px">${btn('move','Move it for free','p')}</div><div style="margin-top:10px">${btn('yes','Cancel, get $35 back')}</div><div style="margin-top:10px">${btn('open','Keep it')}</div></div>`,
times:s=>scr(`${backTo('open','Personal training')}<h1>Move to</h1><p class="mu">45 min with Kai Mercer</p>${[['Thu 4 Feb',['4:00 pm']],['Fri 5 Feb',['7:30 am','12:00 pm']],['Sat 6 Feb',['8:00 am','9:00 am']]].map(([d,t])=>`<h2>${d}</h2><div class="chips">${t.map(x=>chip('to:'+x,x,false,'sq')).join('')}</div>`).join('')}`)};
journey({id:'cancel-late',t:'Cancel late, or move it',who:'Member',size:'phone dark',start:()=>({v:'cal'}),view:s=>lt[s.v](s),act:{open:s=>{s.v='one'},cal:s=>{s.v='cal'},cancel:s=>{s.v='sheet'},move:s=>{s.v='times'},yes:s=>{s.gone=true;s.v='cal'},to:s=>{s.gone=true;s.moved=true;s.v='cal'}},
play:['open','cancel',{hold:2},'move','to:12:00 pm',{hold:2.5}]});

/* 5. Progress */
const lifts=[['Back squat','5 at 67.5 kg','Up 12.5 kg'],['Bench press','8 at 40 kg','Up 5 kg'],['Ring row','10 reps','Up 4 reps']];
const pr={
main:s=>scr(`${backTo('x','Training')}<h1>Progress</h1><div style="margin-top:14px">${seg(s.tab,['Exercises','Tests','Scans'],'tab')}</div>
${s.tab==='Exercises'?`${goal(2)}<h2>Best so far</h2><div class="card">${lifts.map(([n,b,u],i)=>li(i?'x':'lift',n,b,`<div class="sm b" style="color:var(--pri)">${u}</div>`)).join('')}</div>`:''}
${s.tab==='Tests'?`<div class="card" style="margin-top:16px">${[['2 km row','8:21','Was 8:42 in Nov'],['Push-ups in a minute','31','Was 24 in Nov'],['Plank','2:10','Was 1:35 in Nov']].map(([n,v,w])=>li('x',n,w,`<div class="b" style="font-size:19px">${v}</div>`)).join('')}</div><p class="mu sm" style="margin-top:14px">Next tests: Mon 1 Mar, with Tess</p>`:''}
${s.tab==='Scans'?`<div class="card pad" style="margin-top:16px"><div class="row" style="margin-bottom:12px">${['Muscle','Body fat','Weight'].map(m=>a('m:'+m,'','<span style="border-bottom:3px solid '+(s.m===m?'var(--pri)':'transparent')+';padding-bottom:4px;font-weight:700'+(s.m===m?'':';color:var(--mu)')+'">'+m+'</span>','padding:8px 0;margin-right:10px')).join('')}</div>${chart(...({Muscle:[[24.1,24.6,25],['Aug','Nov','Feb'],{unit:' kg'}],'Body fat':[[29.4,28.8,28.1],['Aug','Nov','Feb'],{unit:'%'}],Weight:[[66.2,66.8,67],['Aug','Nov','Feb'],{unit:' kg'}]})[s.m])}</div>
<div class="card" style="margin-top:12px">${li('x','Body scan, Mon 1 Feb','Added by Tess Walker',chev)}${li('x','Body scan, Mon 2 Nov','Added by Tess Walker',chev)}</div><p class="mu sm" style="margin-top:14px">Seen by you and your coach.</p>`:''}`,0,74)+tabs('Training'),
lift:s=>scr(`${backTo('back','Progress')}<h1>Back squat</h1><p class="mu">Best set of 5</p><div class="card pad" style="margin-top:14px">${chart([55,60,62.5,65,67.5],['Oct','Nov','Dec','Jan','Feb'],{unit:' kg'})}</div>
<div class="card" style="margin-top:12px">${[['Today','Squat and bench · your own','67.5 kg'],['Sat 30 Jan','Lower body · your own','65 kg'],['Mon 18 Jan','Strength class','65 kg'],['Mon 14 Dec','Personal training','62.5 kg']].map(([d,w,k])=>li('x',d,w,`<div class="b">${k}</div>`)).join('')}</div>`,0,74)+tabs('Training')};
journey({id:'see-progress',t:'See your progress',who:'Member',size:'phone dark',start:()=>({v:'main',tab:'Exercises',m:'Muscle'}),view:s=>pr[s.v](s),act:{lift:s=>{s.v='lift'},back:s=>{s.v='main'},tab:(s,t)=>{s.tab=t},m:(s,m)=>{s.m=m}},play:['lift',{hold:1.6},'back','tab:Tests',{hold:1.4},'tab:Scans',{hold:1.2},'m:Body fat',{hold:2}]});

/* 6. A child's level */
const belts={White:'#ffffff',Yellow:'#ffd43b',Orange:'#ff8a3d',Green:'#2fa35a'};
const belt=(c,w='100%')=>`<div class="belt" style="background:${belts[c]};width:${w}"></div>`;
const lv={
home:s=>scr(`<h1>Home</h1><div class="card" style="margin-top:14px;background:var(--sf2)">${li('x','Today, 5:30 pm · Strength','45 min · Kai Mercer',chev)}</div>
<div class="card" style="margin-top:12px">${s.passed?li('leo','Leo is an orange belt','Graded today by Rosa Delgado',chev,`<div style="width:40px">${belt('Orange')}</div>`):s.in?li('leo','Leo’s grading, Sat 27 Feb','10:00 am · orange belt',chev,`<div style="width:40px">${belt('Orange')}</div>`):li('leo','Leo is ready to grade','Orange belt, Sat 27 Feb',chev,`<div style="width:40px">${belt('Orange')}</div>`)}</div>
<h2>Gym news</h2><div class="card">${li('x','New rowers on Thursday','Six more on the floor',chev)}${li('x','Closed Fri 26 Mar','Good Friday',chev)}</div>`,0,74)+tabs('Home')+(s.toast?toast(s.toast):''),
leo:s=>{const b=s.passed?'Orange':'Yellow';return scr(`${backTo('home','Home')}<div class="row">${av('Leo Nair')}<div class="g"><h1>Leo</h1></div></div>
<div class="card pad" style="margin-top:14px"><div class="row" style="margin-bottom:12px"><div class="g b" style="font-size:19px">${b} belt</div><div class="mu sm">Juniors</div></div>${belt(b)}<div class="row" style="margin-top:12px;gap:6px">${Object.keys(belts).map((k,i)=>`<div class="g">${`<div style="height:6px;border-radius:4px;background:${i<=(s.passed?2:1)?belts[k]:'var(--ln)'}"></div>`}</div>`).join('')}</div></div>
<h2>${s.passed?'Next, green belt':'For orange belt'}</h2><div class="card pad"><div class="row" style="margin-bottom:8px"><div class="g b">Classes</div><div class="b">${s.passed?'0 of 18':'15 of 15'}</div></div>${bar(s.passed?0:15,15)}</div>
<div class="card" style="margin-top:10px">${(s.passed?['Hip escape, both sides','Front kick at waist height','Break fall to the back']:['Forward roll, both sides','Front stance','Three-step combination','Names five techniques']).map(k=>li('x',k,'',s.passed?'<div class="mu sm">Not yet</div>':`<div style="color:var(--pri)">${ic('check',22,3,'pri')}</div>`)).join('')}</div>
${s.passed?`<div style="margin-top:14px">${btn('cert','See certificate','p')}</div>`:''}`,0,s.passed||s.in?0:104)+(s.passed||s.in?'':`<div class="foot">${btn('go','Book the grading · $25','p')}<div class="mu sm c" style="margin-top:8px">Sat 27 Feb, 10:00 am</div></div>`)},
pay:s=>lv.leo(s)+`<div class="shade"></div><div class="sheet"><h1 style="font-size:21px">Leo’s grading</h1><div class="card" style="background:var(--sf2);margin-top:14px">${li('x','Sat 27 Feb, 10:00 am','Orange belt')}${li('x','$25','Visa ending 4242')}</div><div style="margin-top:16px">${btn('yes','Pay $25','p')}</div><div style="margin-top:10px">${btn('leo','Not now')}</div></div>`,
cert:s=>scr(`${backTo('leo','Leo')}<div style="background:#fff;color:#0b1437;border-radius:12px;padding:34px 22px;text-align:center;margin-top:10px"><div style="color:#0b1437">${ic('award',46,1.6,'#0b1437')}</div><div style="font-weight:700;margin-top:10px">Kestrel Lane Gym</div><h1 style="margin-top:26px;font-size:32px">Leo Nair</h1><p style="margin-top:10px">passed the grading for</p><div style="font-size:22px;font-weight:800;margin:8px 0 14px">Orange belt</div><div style="width:200px;margin:0 auto">${belt('Orange')}</div><p style="margin-top:28px">Saturday 27 February 2027</p><p class="b">Rosa Delgado</p></div><div style="margin-top:16px">${btn('x','Download','p')}</div>`)};
journey({id:'a-childs-level',t:'Your child moves up',who:'Parent',size:'phone dark',start:()=>({v:'home'}),view:s=>lv[s.v](s),act:{leo:s=>{s.v='leo';s.toast=null},home:s=>{s.v='home'},go:s=>{s.v='pay'},yes:s=>{s.in=true;s.v='home';s.toast='Leo is in for Sat 27 Feb'},later:s=>{s.passed=true;s.v='home';s.toast=null},cert:s=>{s.v='cert'}},
play:['leo',{hold:1.6},'go','yes',{hold:1.4},{do:s=>{s.passed=true;s.v='home';s.toast=null},cap:'Sat 27 Feb',hold:1.5},'leo',{hold:1.4},'cert',{hold:2.5}],jump:['Sat 27 Feb','later']});

/* 7. Check-in */
const qs=[['How did training go this week?',['Tough','OK','Good','Great']],['How have you been sleeping?',['Badly','OK','Well']]];
const ck={
home:s=>scr(`<h1>Training</h1><div class="card" style="margin-top:14px;background:var(--sf2)">${s.reply?li('reply','Tess replied','Your check-in, Tue 2 Feb',chev,av('Tess Walker')):s.sent?li('x','Check-in sent','Tess replies by Thursday',`<div style="color:var(--pri)">${ic('check',22,3,'pri')}</div>`,av('Tess Walker')):li('go','Weekly check-in','For Tess, by tonight',chev,av('Tess Walker'))}</div>${goal(2)}
<div style="margin-top:14px">${btn('x','Start a workout','p')}</div><h2>Coming up</h2><div class="card">${li('x','Thu 4 Feb · Push and pull','6 exercises · from Tess Walker',chev)}${li('x','Sat 6 Feb · Legs and core','7 exercises · from Tess Walker',chev)}</div>`,0,74)+tabs('Training'),
q:s=>`<div style="padding:16px">${backTo('prev',s.n?'Back':'Training')}${`<div class="bar"><div style="width:${25*(s.n+1)}%"></div></div>`}
${s.n<2?`<h1 style="margin-top:32px;text-transform:none;font-size:27px">${qs[s.n][0]}</h1><div style="margin-top:24px">${qs[s.n][1].map(o=>`<div style="margin-bottom:10px">${a('ans:'+o,'chip sq',o,'padding:16px')}</div>`).join('')}</div>`:''}
${s.n===2?`<h1 style="margin-top:32px;text-transform:none;font-size:27px">Anything Tess should know?</h1><div style="margin-top:22px">${inp('note',s.note,'')}</div><div style="margin-top:18px">${btn('next','Next','p')}</div>`:''}
${s.n===3?`<h1 style="margin-top:32px;text-transform:none;font-size:27px">Add a photo <span class="mu" style="font-weight:500">(optional)</span></h1><div class="card c" style="margin-top:22px;padding:44px 0">${ic('cam',40,1.6)}<div class="mu" style="margin-top:6px">Take or choose a photo</div></div><div style="margin-top:18px">${btn('send','Send to Tess','p')}</div>`:''}</div>`,
reply:s=>scr(`${backTo('home','Training')}<h1>Check-in</h1><p class="mu">Tue 2 Feb</p><div class="card" style="margin-top:14px">${li('x',s.a[0]||'Good','Training')}${li('x',s.a[1]||'OK','Sleep')}${li('x',esc(s.note||'Nothing to add'),'For Tess')}</div>
<h2>Tess Walker</h2><div class="card pad" style="background:var(--sf2)">Good week. I’ve swapped Saturday’s lunges for step-ups since you’ll be walking all day. See you Thursday.</div>`)};
journey({id:'weekly-check-in',t:'A weekly check-in',who:'Member',size:'phone dark',start:()=>({v:'home',n:0,a:[],note:''}),view:s=>ck[s.v](s),act:{go:s=>{s.v='q';s.n=0},prev:s=>{s.n?s.n--:s.v='home'},ans:(s,o)=>{s.a[s.n]=o;s.n++},next:s=>{s.n=3},send:s=>{s.sent=true;s.v='home'},later:s=>{s.reply=true;s.v='home'},reply:s=>{s.v='reply'},home:s=>{s.v='home'}},
play:['go','ans:Good','ans:OK',['note','Hiking all day Friday'],'next','send',{hold:1.2},{do:s=>{s.reply=true},cap:'Wed 3 Feb',hold:1.2},'reply',{hold:3}],jump:['Tess replies','later']});
}
