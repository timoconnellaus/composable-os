// Every screen, as plain HTML. tap = the thing pressed to go on. say = the caption.
(function(root){
const svg=(p)=>`<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const I={key:svg('<circle cx="7.5" cy="15.5" r="4.5"/><path d="M11 12l9-9M17 6l3 3"/>'),
 pin:svg('<path d="M12 21s7-6.5 7-11.5A7 7 0 0 0 5 9.500C5 14.500 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>'),
 heart:svg('<path d="M12 20s-8-5-8-11a4.500 4.500 0 0 1 8-2.800A4.500 4.500 0 0 1 20 9c0 6-8 11-8 11z"/>'),
 shoe:svg('<path d="M3 7v10h18v-3c-5 0-8-3-9-7l-3 1.500z"/>'),towel:svg('<path d="M5 4h14v16H5zM5 16h14"/>'),
 phone:svg('<path d="M7 3h10v18H7zM11 18h2"/>'),wt:svg('<path d="M3 9v6M6 6v12M18 6v12M21 9v6M6 12h12"/>'),
 drop:svg('<path d="M12 3s6 7 6 11a6 6 0 0 1-12 0c0-4 6-11 6-11z"/>'),cam:svg('<path d="M4 7h4l2-3h4l2 3h4v12H4z"/><circle cx="12" cy="13" r="3.500"/>'),
 camoff:svg('<path d="M4 7h4l2-3h4l2 3h4v12H4zM3 3l18 18"/>'),call:svg('<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1C11 20 4 13 4 5a1 1 0 0 1 1-1z"/>'),
 spray:svg('<path d="M9 9h6v12H9zM10 9V5h4v4M17 4h2M17 7h2"/>'),chat:svg('<path d="M4 5h16v11H9l-5 4z"/>')};
const chev=svg('<path d="M9 6l6 6-6 6"/>').replace('class="ic"','class="ic" style="color:#8a90a8"');
const ar='<svg class="ar" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.800"><path d="M2 4l4 4 4-4"/></svg>';
const T=(id)=>`data-tap="1" id="tap"`;
const tg=(on,t)=>`<span role="button" tabindex="0" class="tg ${on?'on':''}" aria-label="${on?'On':'Off'}" ${t?T():''}><i></i></span>`;
const sel=(v,t)=>`<span class="fld in-l sel" ${t?T():''}>${v}${ar}</span>`;
const row=(t,m,r,ic)=>`<div class="row">${ic||''}<div class="g"><div class="t">${t}</div>${m?`<div class="m">${m}</div>`:''}</div>${r||''}</div>`;
const card=(...r)=>`<div class="card">${r.join('')}</div>`;
const yn=(v,t)=>`<div class="yn"><span class="btn ${v===1?'on':''}" ${t===1?T():''}>Yes</span><span class="btn ${v===0?'on':''}" ${t===0?T():''}>No</span></div>`;
const btn=(l,c,t)=>`<span role="button" tabindex="0" class="btn ${c||''}" ${t?T():''}>${l}</span>`;
const NAV={Settings:['Today','Classes','Programs','Members','Team'],};
function desk(o){const nav=['Today','Classes','Programs','Members','Team'].map(n=>`<span class="${o.nav===n?'on':''}">${n}</span>`).join('');
 const sides={Settings:['Gym details','Locations','Opening hours','Door','House rules','Waivers and health','Team'],Members:['Everyone','Memberships','Passes','Member settings'],Team:['People','Roster','Certificates','Checklists'],Today:['Today','Tasks'],Classes:['Timetable','Bookings','Class settings']}[o.area||'Settings'];
 return `<div class="mk desk"><div class="top"><b>Kestrel Lane Gym</b><div class="nav">${nav}</div>${o.loc?`<span class="loc">${o.loc}</span>`:''}<span class="who">Jo Marsh</span></div><div class="body"><div class="side">${sides.map(s=>`<div class="${s===o.side?'on':''}">${s}</div>`).join('')}</div><div class="main">${o.raw||`${o.crumb?`<div class="crumb">${o.crumb}</div>`:''}<div class="head ${o.wide?'wd':''}"><h1>${o.h}</h1>${o.act||''}</div><div class="in ${o.wide?'wide':''}">${o.b}</div>`}${o.toast?`<div class="toast">${o.toast}</div>`:''}</div></div></div>`}
function ph(o){return `<div class="mk ph"><div class="st">${o.time||'9:41'}</div><div class="hd"><span>Kestrel Lane Gym</span>${o.nokey?'':`<span role="button" tabindex="0" class="kb" ${o.key?T():''}>${I.key} Get in</span>`}</div><div class="sc">${o.back?`<div class="bk">‹ ${o.back}</div>`:''}${o.h?`<h1>${o.h}</h1>`:''}${o.b}</div>${o.foot?`<div class="foot">${o.foot}</div>`:''}${o.toast?`<div class="toast">${o.toast}</div>`:''}<div class="tabs">${['Home','Book','Calendar','Training','Account'].map(t=>`<div class="${t===(o.tab||'Calendar')?'on':''}">${t}</div>`).join('')}</div></div>`}
const D=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function week(open,staff){const b=(x,c)=>x.map(([a,z])=>`<i class="${c}" style="left:${a/24*100}%;width:${(z-a)/24*100}%"></i>`).join('');
 return `<div class="wk">${D.map((d,i)=>`<div class="d"><span>${d}</span><div class="bar">${b(open||[],'')}${b(staff?staff[i]:[],'s')}</div></div>`).join('')}<div class="ax"><span>12 am</span><span>6 am</span><span>12 pm</span><span>6 pm</span></div></div><div class="key"><i></i>Open<i class="s"></i>Staffed</div>`}
const wd=[[6,12],[15.5,19.5]],SW=[wd,wd,wd,wd,wd,[[8,12]],[]];
const J=[];
/* 1 */
{const base=(o)=>desk({side:'Opening hours',h:'Opening hours',...o});
const line=(d,v)=>row(d,'',v);
J.push({id:'hours',area:'Doors and hours',who:'Owner',d:'desk',title:'Set your opening hours',steps:[
{say:'Start with nothing set',h:base({b:`<div class="empty"><b>No opening hours yet</b>Members see these in the app and on your website.<br>${btn('Add opening hours','p',1)}</div>`})},
{say:'When can members be here?',h:base({b:`<h2>When can members be here?</h2><div class="pick"><div ${T()}><b>24 hours, every day</b><span class="m">Members get in with a code, phone or fob</span></div><div><b>Set times</b><span class="m">Pick the days and hours</span></div></div>${week([],null)}`})},
{say:'Then when someone is on',h:base({b:`<h2>When is someone on?</h2>${card(line('Mon to Fri',`${sel('6:00 am')} to ${sel('12:00 pm')}`),line('Mon to Fri',`${sel('3:30 pm')} to ${sel('7:30 pm')}`),line('Saturday',`${sel('8:00 am')} to ${sel('12:00 pm')}`),line('Sunday','<span class="m">Nobody on</span>'))}<p style="margin:0 0 14px"><span role="button" tabindex="0" class="btn sm">+ Add a time</span></p>${week([[0,24]],SW)}`,act:btn('Save','p',1)})},
{say:'Each room follows the gym, or has its own hours',h:base({b:`<h2>Rooms</h2>${card(row('Weights floor','',sel('Same as the gym')),row('Reformer studio','',sel('Same as the gym')),row('Boxing area','',sel('Only when staffed',1)),row('Cycle room','',sel('Only when staffed')),row('Creche','Mon to Sat, 8:45 am to 1:00 pm',sel('Its own hours')))}<h2>Special days</h2>${card(row('Good Friday','Fri 26 March','<span class="m">Usual hours</span>'+chev),row('Easter Saturday','Sat 27 March','<span class="m">Usual hours</span>'+chev))}`,toast:'Opening hours saved'})},
{say:'Public holidays are already listed. Change one',h:base({crumb:'Opening hours',h:'Good Friday, 26 March',b:`<h2>Members can still get in</h2>${card(row('Someone is on','',yn(0)),row('Creche','','<span class="m">Closed</span>'),row('Classes','6 that day',sel('Cancel all 6')))}<div class="note">Nobody is booked yet. The classes come off the timetable and members see “No classes, no staff” on that day.</div>`,act:btn('Save','p',1)})},
{say:'What members see',d:'phone',h:ph({tab:'Account',back:'Account',h:'Kestrel Lane',b:`<div class="hero"><span class="chip g">Open now</span><b style="margin-top:8px">Staffed until 7:30 pm</b><span class="m">Open 24 hours, every day</span></div><h2>Rooms</h2>${card(row('Boxing area','Open while staffed, until 7:30 pm'),row('Creche','Opens tomorrow, 8:45 am'))}<h2>Coming up</h2>${card(row('Good Friday, 26 March','No staff, no classes. Your code still works.'))}`,time:'4:10'})}
]})}
root.SCREENS=J;if(typeof module!=='undefined')module.exports=J;
})(typeof window!=='undefined'?window:globalThis);
