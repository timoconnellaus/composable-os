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
/* 2 */
{const base=(o)=>desk({side:'Locations',...o});
const form=(a,b,t)=>`<div class="two"><div><span class="lab">Name</span><span class="fld ${a?'':'hi'}">${a||'&nbsp;'}</span></div><div><span class="lab">Short name <span class="opt">Optional</span></span><span class="fld">${a?'Harbour Rd':'&nbsp;'}</span></div></div><span class="lab">Address</span><span class="fld" style="margin-bottom:12px">${b||'&nbsp;'}</span>`;
J.push({id:'location',area:'Sites and staff',who:'Owner',d:'desk',title:'Open a second location',steps:[
{say:'One location to start with',h:base({h:'Locations',act:btn('Add a location','p',1),b:card(row('Kestrel Lane','14 Kestrel Lane, Newcastle NSW 2300',chev,I.pin))})},
{say:'Name and address',h:base({crumb:'Locations',h:'Add a location',act:btn('Next','p',1),b:form('','')+`<div class="two"><div><span class="lab">Phone</span><span class="fld">&nbsp;</span></div><div><span class="lab">Copy the set-up from</span><span class="fld sel">Kestrel Lane${ar}</span></div></div>`})},
{say:'It starts as a copy of the one you have',h:base({crumb:'Locations',h:'Add a location',act:btn('Next','p',1),b:form('Harbour Road','88 Harbour Road, Newcastle NSW 2300')+`<div class="two"><div><span class="lab">Phone</span><span class="fld">02 5550 0188</span></div><div><span class="lab">Copy the set-up from</span><span class="fld sel">Kestrel Lane${ar}</span></div></div>`})},
{say:'Choose which plans work there. Nothing is picked for you',h:base({crumb:'Locations',h:'Harbour Road',act:btn('Next',''),b:`<h2>Which plans work at Harbour Road?</h2>${card(row('Full access','212 members',yn(undefined,1)),row('Classes only','86 members',yn()),row('Off-peak','41 members',yn()),row('10 visit pass','58 people',yn()))}`})},
{say:'It counts for new and current members',h:base({crumb:'Locations',h:'Harbour Road',act:btn('Next','p',1),b:`<h2>Which plans work at Harbour Road?</h2>${card(row('Full access','212 members',yn(1)),row('Classes only','86 members',yn(1)),row('Off-peak','41 members',yn(0)),row('10 visit pass','58 people',yn(1)))}<div class="note">Members on a plan you say yes to can use Harbour Road from the day it opens. We’ll tell them.</div>`})},
{say:'Everything starts the same. Change only what differs',h:base({crumb:'Locations',h:'Harbour Road',act:btn('Done','p'),b:`<h2>What’s different there?</h2>${card(row('Opening hours','Same as Kestrel Lane','<span role="button" tabindex="0" class="btn sm">Change</span>'),row('Prices','Same as Kestrel Lane',`<span role="button" tabindex="0" class="btn sm" ${T()}>Change</span>`),row('Cancelling and no-shows','Same as Kestrel Lane','<span role="button" tabindex="0" class="btn sm">Change</span>'),row('House rules','Same as Kestrel Lane','<span role="button" tabindex="0" class="btn sm">Change</span>'),row('Waiver wording','Same as Kestrel Lane','<span role="button" tabindex="0" class="btn sm">Change</span>'))}`})},
{say:'A lower price for people who join there',h:base({crumb:'Locations  ›  Harbour Road',h:'Prices',act:btn('Save','p',1),b:card(row('Full access','$32 a week at Kestrel Lane','<span class="fld hi" style="width:110px">$27</span><span class="m">a week</span>'),row('Classes only','$24 a week at Kestrel Lane','<span class="fld" style="width:110px;color:#787e99">$24</span><span class="m">a week</span>'),row('Casual visit','$20 at Kestrel Lane','<span class="fld" style="width:110px;color:#787e99">$20</span><span class="m">a visit</span>'))+'<div class="note">People pay the price of their home location.</div>'})},
{say:'Two locations, one member list',h:base({h:'Locations',loc:'Both locations ▾',act:btn('Add a location','p'),b:card(row('Kestrel Lane','Open 24 hours · 4 rooms',chev,I.pin),row('Harbour Road','Opens Mon 1 March · 1 price is different',chev,I.pin))+`<h2>Home location</h2>${card(row('Members can change it themselves','',tg(1)),row(`They wait ${sel('8 weeks')} between changes`,''),row(`The new price starts ${sel('at the next payment')}`,''))}`,toast:'Harbour Road added'})}
]})}
J.push({id:'pick',area:'Sites and staff',who:'Member',d:'phone',title:'Pick a location',steps:[
{say:'Pick a location',h:ph({tab:'Book',h:'Book',b:`<div style="margin-bottom:14px"><span class="chip" style="background:#fff;color:#0b1437;padding:6px 14px">Kestrel Lane</span> <span class="chip" style="padding:6px 14px" ${T()}>Harbour Road</span></div><h2>Tomorrow, Wed 3 March</h2>${card(row('6:15 am · Strength','60 min · Rosa Delgado',chev),row('5:30 pm · Mobility','45 min · Kai Mercer',chev),row('6:30 pm · Boxing','45 min · Kai Mercer',chev))}`})},
{say:'Each location has its own timetable',h:ph({tab:'Book',h:'Book',b:`<div style="margin-bottom:14px"><span class="chip" style="padding:6px 14px">Kestrel Lane</span> <span class="chip" style="background:#fff;color:#0b1437;padding:6px 14px">Harbour Road</span></div>${card(row('Harbour Road','Open now, staffed until 7:30 pm',chev,I.pin))}<h2>Tomorrow, Wed 3 March</h2><div class="card"><div class="row" ${T()}><div class="g"><div class="t">6:00 am · Reformer</div><div class="m">50 min · Mei Tan · 4 places left</div></div>${chev}</div>${row('9:30 am · Reformer','50 min · Mei Tan · 2 places left',chev)}</div>`})},
]});
root.SCREENS=J;if(typeof module!=='undefined')module.exports=J;
})(typeof window!=='undefined'?window:globalThis);
