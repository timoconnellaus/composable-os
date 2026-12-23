// The parent's side of an under-18 booking. Drawn for review, not built.
// STORY: ask, sign, told, nolink, late, full. Mia Okafor is the teen, Hannah Okafor the parent.
const I = {
  chev:'<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m9 5 7 7-7 7"/></svg>',
  back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="m15 5-7 7 7 7"/></svg>',
  tick:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"><path d="m5 12 5 5 9-10"/></svg>',
  training:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg>',
  classes:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
  bookings:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 4h14v17l-7-4-7 4z"/></svg>',
  account:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
};

const LOCK={
  sign:["10:12","Mia needs you to agree","Liability waiver and health questions","sign"],
  told:["10:31","You can book now","Lift & Build, today 6:30 pm","klass"],
  full:["1:48","Your agreements are done","Lift & Build, today 6:30 pm, is now full","klass"],
};
const S={view:LOCK[STORY]?"lock":"klass",step:0,asked:false,again:false,gym:false,booked:false,waiting:false,toast:"",tried:false,tick:[false,false],first:"",last:"",answers:[null,null,null],notes:["","",""],strokes:[]};
const QS=[["Has a doctor ever said you have a heart condition?",1],["Do you have an injury that is still healing?",1],["Are you pregnant, or have you given birth in the last 6 months?",0]];
const phone=document.getElementById("phone");
const esc=s=>s.replace(/[&<>"]/g,c=>"&#"+c.charCodeAt(0)+";");
const err=(on,words)=>S.tried&&on?`<div class="err" role="alert">${words}</div>`:"";
const bad=on=>S.tried&&on?"bad":"";
const tabs=cur=>`<nav class="tabs">${[["training","Training"],["classes","Classes"],["bookings","Bookings"],["account","Account"]].map(([k,l])=>`<button class="tab" ${cur===k?'aria-current="page"':""}>${I[k]}${l}</button>`).join("")}</nav>`;
const names=()=>`<div class="stack"><div class="h2">Your name, as Mia's parent or guardian</div><div class="names"><label class="field ${bad(!S.first.trim())}">First name<input data-f="first" value="${esc(S.first)}">${err(!S.first.trim(),"Enter your first name")}</label><label class="field ${bad(!S.last.trim())}">Last name<input data-f="last" value="${esc(S.last)}">${err(!S.last.trim(),"Enter your last name")}</label></div></div>`;
const tick=(i,words)=>`<div class="stack"><button class="agree" role="checkbox" aria-checked="${S.tick[i]}" data-act="tick"><span class="box ${S.tick[i]?"on":""} ${bad(!S.tick[i])}">${S.tick[i]?I.tick:""}</span><span>${words}</span></button>${err(!S.tick[i],"Tick the box to agree")}</div>`;
const head=(title)=>`<button class="back" data-act="back">${I.back}${S.step?"Liability waiver":"Agreements"}</button><div><div class="over">${S.step+1} of 2 · For Mia Okafor</div><h1 class="h1">${title}</h1></div>`;
const card=(b,m)=>`<div class="card notice" role="status"><b>${b}</b><span class="muted">${m}</span></div>`;
const V={
lock(){const [t,b,m]=LOCK[STORY];return `<div class="scroll lock"><div class="clock">${t}</div><div class="day">Tuesday 8 December</div><button class="note" data-act="open"><span class="app">${I.training}</span><span class="grow"><b>${b}</b>${m}</span><span class="when">now</span></button></div>`},
klass(){const full=STORY==="full",late=STORY==="late";return `<div class="scroll">
  <button class="back" data-act="classes">${I.back}Classes</button>
  <div><h1 class="h1">Lift & Build</h1><div class="muted">Today, 6:30 to 7:30 pm</div></div>
  ${S.waiting?"":full?card("This class is now full","Your agreements are saved."):late?card("Hannah Okafor hasn't agreed yet",S.again?"Asked again at 12:40 pm. No place is held until you book.":"Asked at 10:10 am. No place is held until you book."):S.asked?card("Waiting for Hannah Okafor to agree","Asked at 10:10 am. No place is held until you book."):""}
  <div class="card rows"><div class="kv"><span>Coach</span><b>Tess Walker</b></div><div class="kv"><span>Where</span><b>The floor</b></div><div class="kv"><span>Places left</span><b>${full?0:late?2:STORY==="told"?S.booked?3:4:5} of 14</b></div>${full?`<div class="kv"><span>${S.waiting?"Your place":"Waitlist"}</span><b>${S.waiting?"1st on the waitlist":"None waiting"}</b></div>`:""}<div class="kv"><span>Cancel for free</span><b>Until 2:30 pm today</b></div><div class="kv"><span>Membership</span><b>The Athlete</b></div></div>
  ${full?`<div class="muted">A place that comes free before 2:30 pm today is booked for you, and you get an email.</div>`:""}${late?`<div class="muted">They can also sign a paper form at the gym.</div>`:""}
</div>${S.toast?`<div class="toast" role="status"><span>${S.toast}</span></div>`:""}${S.asked||S.again?"":`<div class="foot">${S.waiting?`<button class="btn quiet" data-act="leave">Leave the waitlist</button>`:full?`<button class="btn" data-act="wait">Join the waitlist</button>`:late?`<button class="btn" data-act="again">Ask again</button>`:`<button class="btn" data-act="book">Book class</button>`}</div>`}`},
under18(){const none=STORY==="nolink";return `<div class="scroll">
  <button class="back" data-act="klass">${I.back}Lift &amp; Build</button>
  <div><h1 class="h1">Liability waiver</h1></div>
  ${none?S.gym?card("We asked the gym","Once they link your parent or guardian, you can ask them here. They can also sign a paper form at the gym."):card("A parent or guardian needs to agree to this for you","Nobody is linked to your account yet. The gym can link them, or they can sign a paper form at the gym.")
   :S.asked?card("We asked Hannah Okafor","We'll tell you when they've agreed. No place is held until you book."):card("A parent or guardian needs to agree to this for you","Hannah Okafor can do it on their phone, or sign a paper form at the gym. Then you can book.")}
</div><div class="foot">${none?S.gym?`<button class="btn quiet" data-act="klass">Back to class</button>`:`<button class="btn" data-act="gym">Ask the gym to link them</button>`:S.asked?`<button class="btn quiet" data-act="klass">Back to class</button>`:`<button class="btn" data-act="ask">Ask a parent</button>`}</div>`},
sign(){return S.step===0?`<div class="scroll">${head("Liability waiver")}
  <div class="card doc"><p>Training here is physical and carries a risk of injury.</p><b>What you agree to</b><ul><li>You take part at your own risk, and stop if you feel unwell.</li><li>You tell the coach about any injury before class.</li><li>You use the equipment only as shown.</li></ul><p>This doesn't limit the gym's responsibility for its own negligence, or your rights under consumer law.</p></div>
  ${tick(0,"I have read the liability waiver and agree to it for Mia.")}
  ${names()}
  <div class="stack ${bad(!S.strokes.length)}"><div class="signhead"><span>Signature</span>${S.strokes.length?`<button class="link" data-act="clear">Clear</button>`:""}</div><canvas class="sign" width="716" height="260" aria-label="Signature"></canvas>${err(!S.strokes.length,"Sign in the box")}</div>
</div><div class="foot"><button class="btn" data-act="next">Agree</button></div>`
:`<div class="scroll">${head("Health questions")}
  <div class="muted">Answer for Mia. Only you and the staff who read health forms see the answers.</div>
  ${QS.map(([q,note],i)=>`<div class="card q ${bad(S.answers[i]===null)}" role="radiogroup" aria-label="${q}"><div style="font-weight:600">${q}</div><div class="yn"><button role="radio" aria-checked="${S.answers[i]===true}" data-act="yes" data-i="${i}">Yes</button><button role="radio" aria-checked="${S.answers[i]===false}" data-act="no" data-i="${i}">No</button></div>${err(S.answers[i]===null,"Answer yes or no")}${S.answers[i]&&note?`<label class="field"><span>More about it <span class="opt">(optional)</span></span><textarea data-n="${i}">${esc(S.notes[i])}</textarea></label>`:""}</div>`).join("")}
  ${tick(1,"These answers about Mia are true to the best of my knowledge.")}
  ${names()}
</div><div class="foot"><button class="btn" data-act="next">Agree</button></div>`},
done(){return `<div class="scroll">
  <button class="back" data-act="none">${I.back}Agreements</button>
  <div><h1 class="h1">Mia can book now</h1><div class="muted">We've told them.</div></div>
  <div class="card rows"><div class="kv"><span>Liability waiver</span><span class="done">${I.tick}Agreed</span></div><div class="kv"><span>Health questions</span><span class="done">${I.tick}Answered</span></div></div>
</div><div class="foot"><button class="btn" data-act="none">Done</button></div>`},
classes(){const r=(v,t,s,st,tag)=>`<button class="row" ${v?`data-act="klass"`:""}><div class="grow"><div class="t">${t}</div><div class="muted">${s}</div><div class="${tag?"tag":"muted"}">${st}</div></div>${I.chev}</button>`;return `<div class="scroll">
  <h1 class="h1">Classes</h1><div class="h2">Today, Tue 8 Dec</div>
  <div class="card rows">${r("","5:30 pm · Handstands","60 min · Kai Mercer","3 places left")}${r("klass","6:30 pm · Lift & Build","60 min · Tess Walker",S.booked?"Booked":"5 places left",S.booked)}</div>
  <div class="h2">Tomorrow, Wed 9 Dec</div>
  <div class="card rows">${r("","6:00 am · Strength x Mobility","60 min · Kai Mercer","6 places left")}${r("","5:30 pm · Bodyweight","60 min · Tess Walker","Full")}</div>
</div>${S.toast?`<div class="toast" role="status"><span>${S.toast}</span><button data-act="undo">Undo</button></div>`:""}${tabs("classes")}`},
};
let at="";
function draw(){
  const k=S.view+S.step, old=phone.querySelector(".scroll"), top=old&&at===k?old.scrollTop:0;
  phone.innerHTML=V[S.view](); phone.querySelector(".scroll").scrollTop=top; at=k; ink();
}
function ink(){
  const c=phone.querySelector("canvas"); if(!c) return; const g=c.getContext("2d"); g.clearRect(0,0,716,260);
  g.strokeStyle="#111"; g.lineWidth=5; g.lineCap=g.lineJoin="round";
  for(const s of S.strokes){g.beginPath();s.forEach(([x,y],i)=>i?g.lineTo(x*2,y*2):g.moveTo(x*2,y*2));g.stroke();}
}
function missing(){
  const n=!S.first.trim()||!S.last.trim();
  return S.step===0?!S.tick[0]||n||!S.strokes.length:S.answers.includes(null)||!S.tick[1]||n;
}
let pen=null;
phone.addEventListener("pointerdown",e=>{if(e.target.tagName!=="CANVAS")return;pen=[[e.offsetX,e.offsetY]];S.strokes.push(pen);e.target.setPointerCapture(e.pointerId);});
phone.addEventListener("pointermove",e=>{if(!pen||e.target.tagName!=="CANVAS")return;pen.push([e.offsetX,e.offsetY]);ink();});
phone.addEventListener("pointerup",()=>{if(pen){pen=null;draw();}});
phone.addEventListener("input",e=>{const d=e.target.dataset;if(d.f)S[d.f]=e.target.value;if(d.n)S.notes[d.n]=e.target.value;const l=e.target.closest(".bad");if(l&&e.target.value.trim()){l.classList.remove("bad");l.querySelector(".err")?.remove();}});
phone.addEventListener("click",e=>{
  const b=e.target.closest("[data-act]"); if(!b) return; const a=b.dataset.act,i=Number(b.dataset.i);
  if(a==="none")return;
  if(a==="open"){S.view=LOCK[STORY][3];}
  if(a==="book"){if(STORY==="told"){S.booked=true;S.toast="Booked: Lift & Build, today 6:30 pm";S.view="classes";}else S.view="under18";}
  if(a==="ask")S.asked=true;
  if(a==="gym")S.gym=true;
  if(a==="again"){S.again=true;S.toast="Asked Hannah Okafor again";setTimeout(()=>{S.toast="";draw();},3500);}
  if(a==="wait")S.waiting=true;
  if(a==="leave")S.waiting=false;
  if(a==="undo"){S.booked=false;S.toast="";}
  if(a==="back"){if(S.step)S.step=0;S.tried=false;}
  if(a==="classes"){S.view="classes";S.toast="";}
  if(a==="klass")S.view="klass";
  if(a==="tick")S.tick[S.step]=!S.tick[S.step];
  if(a==="clear")S.strokes=[];
  if(a==="yes")S.answers[i]=true;
  if(a==="no")S.answers[i]=false;
  if(a==="next"){
    if(missing()){S.tried=true;draw();phone.querySelector(".err").scrollIntoView({block:"center",behavior:"smooth"});return;}
    S.tried=false; if(S.step===0)S.step=1; else {S.step=0;S.view="done";}
  }
  draw();
});
draw();
