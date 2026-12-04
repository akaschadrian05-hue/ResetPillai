'use strict';
const METRICS={manual:['Manuelt / milepæler',''],study:['Studietimer','t'],workouts:['Treningsøkter','økter'],km:['Kilometer','km'],pages:['Sider lest','sider'],books:['Bøker fullført','bøker'],habit:['Vaneprosent (snitt)','%'],saved:['Spart (kr)','kr'],apps:['Søknader sendt','søknader']};
SCHEMA.goals[1].splice(1,0,
  S('metric','Hvordan måles målet?',Object.entries(METRICS).map(([k,v])=>[k,v[0]])),
  N('amount','Måltall (f.eks. 600 timer, 150 økter)',{min:0}),
  DATE('start','Startdato',false));
const isAuto=g=>METRICS[g.metric]&&g.metric!=='manual'&&num(g.amount)>0;
const span=g=>{const a=g.start||(g.date||today()).slice(0,4)+'-01-01';return [a,g.date||a.slice(0,4)+'-12-31']};
function measured(m,a,b){
  if(m==='books')return db.books.filter(x=>x.status==='Fullført'&&x.end>=a&&x.end<=b).length;
  if(m==='km')return sum(between(db.workouts,a,b),x=>x.km);
  const x=metrics(a,b);
  return num({study:x.study,workouts:x.train,pages:x.pages,habit:x.habit,saved:x.saved,apps:x.career}[m]);
}
// Compares what is recorded with an even pace from start to deadline.
function pace(g){
  const [a,b]=span(g),t=today(),cur=measured(g.metric,a,b<t?b:t),target=num(g.amount),u=METRICS[g.metric][1];
  let text,tone='';
  if(cur>=target&&(g.metric!=='habit'||t>=a))text='Målet er nådd. Sterkt.';
  else if(t<a)text='Starter '+nice(a)+'.';
  else if(t>b)text='Perioden er over. Juster målet eller sett et nytt.';
  else if(g.metric==='habit')text=`Snittet er ${dec(cur)} %, målet er ${dec(target)} %.`;
  else{
    const days=range(a,b).length,expected=target*range(a,t).length/days,week=(target-cur)/Math.max(1,range(t,b).length/7);
    if(cur>=expected)text=`Foran skjema med ${dec(cur-expected)} ${u}.`;
    else{text=`${dec(expected-cur)} ${u} bak jevnt tempo. Omtrent ${dec(week)} ${u} per uke tar deg i mål.`;tone='color:var(--warn)'}
  }
  return {cur,target,u,text,tone,pct:Math.min(100,Math.round(cur/target*100))};
}
const baseGoalPct=goalPct;
goalPct=g=>g.status!=='Fullført'&&isAuto(g)?pace(g).pct:baseGoalPct(g);
function goalCard(g){
  const edit=`<button class="small" data-a="edit" data-c="goals" data-id="${esc(g.id)}">Rediger</button>`;
  const p=isAuto(g)?pace(g):null;
  return `<div class="card"><div class="head"><h3>${esc(g.name)}</h3>${edit}</div>${p?`<div class="big">${dec(p.cur)} <span class="muted">/ ${dec(p.target)} ${p.u}</span></div>`:`<div class="big">${goalPct(g)} %</div>`}${bar(goalPct(g))}<div class="muted" style="${p?p.tone:''}">${p?esc(p.text):'Manuelt mål'}</div>${g.next?`<p>→ ${esc(g.next)}</p>`:''}</div>`;
}
const PLAN=[['Studietimer','Studier','study',600],['Treningsøkter','Trening','workouts',130],['Sider lest','Personlig utvikling','pages',4000],['Vaner gjennomført','Disiplin','habit',75],['Spare penger','Økonomi','saved',20000],['Søke på relevante stillinger','Karriere','apps',12]];
const planYear=()=>Math.max(2027,Number(today().slice(0,4)));
function makePlan(){
  const y=planYear();
  PLAN.forEach(([n,category,metric,amount])=>{const name=n+' '+y;if(!db.goals.some(g=>g.name===name))db.goals.push({id:uid(),name,category,metric,amount,start:y+'-01-01',date:y+'-12-31',horizon:'Årlig',priority:'Middels',status:'Aktiv',progress:0,description:'',milestones:'',next:''})});
  save();render();toast('Plan for '+y+' lagt inn. Juster tallene så de passer deg.');
}
V.goals=()=>{
  const y=planYear(),has=db.goals.some(g=>isAuto(g)&&span(g)[0].startsWith(String(y)));
  const a=db.goals.slice().sort((x,z)=>isAuto(z)-isAuto(x));
  return page('Mål','Registrer én gang. Målene regner selv.',
  (has?'':`<div class="card"><h3>Sett opp ${y}</h3><p class="muted">Legger inn seks målbare årsmål med forslag til tall. Alt kan endres eller slettes.</p><div class="actions"><button class="primary" data-a="plan">Lag plan for ${y}</button></div></div>`)+
  `<div style="margin-top:12px">${addBtn('goals','Mål')}</div>`+list(a,goalCard,'Ingen mål ennå.'));
};
/* One-tap logging */
function quick(kind,n){
  const date=today();
  if(kind==='study')db.sessions.push({id:uid(),course:db.courses[0]&&db.courses.length===1?db.courses[0].id:'',date,minutes:n,note:''});
  if(kind==='train')db.workouts.push({id:uid(),name:'Trening',type:'Annet',date,minutes:0,km:0,note:''});
  if(kind==='pages'){
    const b=db.books.find(x=>x.status==='Leser');if(!b){toast('Legg til en bok med status «Leser» først.');return edit('books',null,{status:'Leser'})}
    const add=Math.min(n,Math.max(0,num(b.total)-num(b.read)));b.read=num(b.read)+add;if(b.read>=num(b.total)){b.status='Fullført';b.end=date}
    db.readlogs.push({id:uid(),book:b.id,date,pages:add,minutes:0});
  }
  save();render();toast('Registrert. Rett eller slett under Studier eller Trening.');
}
const goodWeek=w=>(habitRate(active(),w,addDays(w,6))||0)>=70;
function momentum(){
  const t=today(),y=t.slice(0,4);let n=0,total=0;
  for(let w=weekStart(t);w>=y+'-01-01';w=addDays(w,-7))if(goodWeek(w)){total++}
  for(let w=addDays(weekStart(t),-7);goodWeek(w)&&n<520;w=addDays(w,-7))n++;
  const now=habitRate(active(),weekStart(t),t)||0;
  const msg=now>=70?'Denne uken er på sporet.':n?`${n} gode uker bak deg. Én registrering i dag holder flyten.`:'Ny uke, blanke ark. Start med én ting.';
  return `<div class="card"><div class="head"><h3>Gode uker i ${y}</h3><span class="big">${total}</span></div><div class="muted">${msg} En god uke er minst 70 % av vanene.</div></div>`;
}
function examCard(){
  const t=today(),e=byDate([...db.courses.filter(c=>c.exam>=t).map(c=>({date:c.exam,n:c.name,id:c.id})),...db.assignments.filter(a=>a.kind==='Eksamen'&&!a.done&&a.date>=t).map(a=>({date:a.date,n:a.name,id:a.course}))])[0];
  if(!e)return t<'2027-01-01'?`<div class="card"><h3>Eksamen igjen?</h3><div class="muted">Legg inn datoen, så får du nedtelling her.</div><div class="actions"><button class="small" data-a="add" data-c="assignments" data-kind="Eksamen">Legg inn eksamen</button></div></div>`:'';
  const d=range(t,e.date).length-1,h=sum(between(db.sessions,weekStart(t),t),s=>s.minutes)/60;
  return `<div class="card" style="background:var(--card2)"><div class="muted">Eksamen: ${esc(e.n)} · ${nice(e.date)}</div><div class="big">${d===0?'I dag. Lykke til.':d+(d===1?' dag igjen':' dager igjen')}</div><div class="muted">${dec(h)} studietimer denne uken</div></div>`;
}
const baseHome=V.home;
V.home=()=>{
  const goals=db.goals.filter(g=>g.status==='Aktiv'&&isAuto(g));
  const top=examCard()+`<div class="card"><h3>Hurtiglogg i dag</h3><div class="actions"><button class="primary" data-a="quick" data-kind="study" data-n="25">+25 min studie</button><button data-a="quick" data-kind="study" data-n="60">+1 time</button><button data-a="quick" data-kind="pages" data-n="10">+10 sider</button><button data-a="quick" data-kind="train" data-n="1">+ Trening</button></div></div>`+momentum()+
  (goals.length?section('Mot målene',null,'',goals.map(goalCard).join('')):`<a class="btn card" href="#goals" style="display:block;color:inherit;text-decoration:none">Sett opp målbare mål for ${planYear()} ›</a>`);
  const h=baseHome(),i=h.indexOf('<div class="card">');
  return h.slice(0,i)+top+h.slice(i);
};
let statYear;
const baseStats=V.stats;
V.stats=()=>{
  statYear=statYear||Number(today().slice(0,4));
  const months=[...Array(12).keys()].map(i=>{const a=iso(new Date(statYear,i,1,12));return [a,iso(new Date(statYear,i+1,0,12))]});
  const lab=['J','F','M','A','M','J','J','A','S','O','N','D'],t=today();
  const per=m=>months.map(([a,b])=>a>t?0:measured(m,a,b));
  const total=m=>measured(m,statYear+'-01-01',statYear+'-12-31');
  const goals=db.goals.filter(g=>isAuto(g)&&span(g)[0]<=statYear+'-12-31'&&span(g)[1]>=statYear+'-01-01');
  const years=`<div class="head" style="margin-top:14px"><button class="small" data-a="year" data-n="-1" aria-label="Forrige år">‹</button><h2 style="margin:0">${statYear}</h2><button class="small" data-a="year" data-n="1" aria-label="Neste år">›</button></div>`;
  return page('Statistikk','Året ditt mot målene dine.',years+
  `<div class="grid" style="margin-top:10px">${['study','workouts','pages','books','saved','apps'].map(m=>stat(m==='saved'?kr(total(m)):dec(total(m)),METRICS[m][0])).join('')}</div>`+
  section('Mål i '+statYear,null,'',list(goals,goalCard,'Ingen målbare mål dette året. Lag dem under Mål.'))+
  ['study','workouts','pages','habit','saved'].map(m=>chart(per(m),lab,METRICS[m][0]+' per måned')).join('')+
  '<h2>Nylig utvikling</h2>'+baseStats().replace(/^<h1>.*?<\/h1><div class="sub">.*?<\/div>/,''));
};
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;
  if(b.dataset.a==='plan')makePlan();
  if(b.dataset.a==='quick')quick(b.dataset.kind,Number(b.dataset.n));
  if(b.dataset.a==='year'){statYear+=Number(b.dataset.n);render()}
});
