const DAYS=[
 {n:'Squat day',w:'5 min easy bike and 3 more',x:[['Back squat','5 × 5','112.5 kg'],['Romanian deadlift','3 × 8–10','77.5 kg','a'],['Pull-up','3 × max','','a'],['Bulgarian split squat','3 × 10','16 kg'],['Side plank','3 × 35 s','']]},
 {n:'Bench day',w:'3 min easy row and 2 more',x:[['Bench press','5 × 5','80 kg'],['Barbell row','3 × 8','62.5 kg','a'],['Dumbbell shoulder press','3 × 10–12','18 kg','a'],['Face pull','3 × 15',''],['Triceps pushdown','3 × 12',''],['Farmer carry','3 × 40 m','28 kg']]},
 {n:'Deadlift day',w:'Bird dog and 1 more',x:[['Deadlift','4 × 5','135 kg'],['Front squat','3 × 6','67.5 kg','a'],['Chin-up','3 × 5–8','','a'],['Bike erg','6 × 30 s','']]}];
const OPEN=new URLSearchParams(location.search).has('open');
const I={l:'<svg width="20" height="20" viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg>',r:'<svg width="20" height="20" viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg>',m:'<svg width="20" height="20" viewBox="0 0 24 24"><g stroke-width="2.6"><path d="M5 12h.01M12 12h.01M19 12h.01"/></g></svg>',minus:'<svg width="18" height="18" viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',plus:'<svg width="18" height="18" viewBox="0 0 24 24"><path d="M5 12h14M12 5v14"/></svg>',u:'<svg width="18" height="18" viewBox="0 0 24 24"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>'};
// runs of exercises done together
const groups=d=>d.x.reduce((a,x,i)=>{const l=a[a.length-1];if(x[3]&&l&&l.t)l.x.push([x,i]);else a.push({t:!!x[3],x:[[x,i]]});return a},[]);
