'use strict';
const courseName=id=>db.courses.find(c=>c.id===id)?.name||'Uten emne';
const byDate=(a,desc)=>a.slice().sort((x,y)=>(desc?-1:1)*String(x.date||'9999').localeCompare(String(y.date||'9999')));
let goalPct=g=>{if(g.status==='Fullført')return 100;const m=String(g.milestones||'').split('\n').filter(s=>s.trim());return m.length?Math.round(m.filter(s=>/^\s*x\s/i.test(s)).length/m.length*100):num(g.progress)};
const DAYS=['Ma','Ti','On','To','Fr','Lø','Sø'];
const page=(title,sub,body)=>`<h1>${title}</h1><div class="sub">${sub}</div>${body}`;
const stat=(v,l,p)=>`<div class="card"><div class="big">${v}</div><div class="muted">${l}</div>${p===undefined?'':bar(p)}</div>`;
const pct=v=>v===null?'–':v+' %';

function habitRow(h){
  const t=today(),v=h.freq==='weekly'?weekSum(h,t):hVal(h,t),done=hDone(h,t),simple=num(h.target)===1&&!h.unit;
  return `<div class="card"><div class="row"><button class="check ${done?'on':''}" data-a="habit" data-id="${esc(h.id)}" aria-label="Registrer ${esc(h.name)}">${done?'✓':simple?'':'+'}</button><button class="grow" style="background:none;text-align:left;padding:0" data-a="history" data-id="${esc(h.id)}"><h3>${esc(h.name)}</h3><div class="muted">${dec(v)} / ${dec(num(h.target))} ${esc(h.unit)} ${h.freq==='weekly'?'denne uken':'i dag'} · ${streak(h)} ${h.freq==='weekly'?'uker':'dager'} på rad</div></button></div>${simple?'':bar(v/h.target*100)}</div>`;
}
function history(id,month=monthStart(today())){
  const h=db.habits.find(x=>x.id===id);if(!h)return;
  const first=parse(month),end=iso(new Date(first.getFullYear(),first.getMonth()+1,0,12)),pad=(first.getDay()+6)%7;
  const cells=DAYS.map(d=>`<span>${d}</span>`).join('')+'<span></span>'.repeat(pad)+range(month,end).map(d=>{const v=hVal(h,d),full=v>=(h.freq==='weekly'?1:num(h.target));return `<button class="${v?(full?'on':'part'):''}" ${d>today()?'disabled':''} data-a="day" data-id="${esc(id)}" data-d="${d}">${num(d.slice(8))}</button>`}).join('');
  openDialog(`<h2 style="margin-top:0">${esc(h.name)}</h2><div class="muted">${esc(h.category)} · ${esc(h.status)}<br>Denne uken: ${pct(habitRate([h],weekStart(today()),today()))} · Denne måneden: ${pct(habitRate([h],monthStart(today()),today()))}</div><div class="head" style="margin-top:14px"><button class="small" data-a="month" data-id="${esc(id)}" data-d="${monthStart(addDays(month,-1))}" aria-label="Forrige måned">‹</button><h3>${first.toLocaleDateString('nb-NO',{month:'long',year:'numeric'})}</h3><button class="small" data-a="month" data-id="${esc(id)}" data-d="${monthStart(addDays(end,1))}" aria-label="Neste måned">›</button></div><div class="cal">${cells}</div><p class="muted" style="margin-top:8px">Trykk på en dag for å registrere eller rette.</p><div class="actions"><button data-a="edit" data-c="habits" data-id="${esc(id)}">Rediger vane</button><button data-a="close">Lukk</button></div>`);
}
function logHabit(h,d){
  if(num(h.target)===1&&!h.unit){if(h.log[d])delete h.log[d];else h.log[d]=1}
  else{const a=prompt(`Hvor mye ${h.unit||''} totalt ${nice(d)}? (0 nullstiller)`,hVal(h,d)||(h.freq==='weekly'?1:h.target));if(a===null)return false;const n=Number(a.replace(',','.'));if(!isFinite(n)||n<0){toast('Skriv et tall, 0 eller høyere.');return false}if(n)h.log[d]=n;else delete h.log[d]}
  return save();
}

function deadlines(){
  const t=today();
  return byDate([
    ...db.assignments.filter(a=>!a.done).map(a=>({date:a.date,n:a.name,k:a.kind})),
    ...db.courses.filter(c=>c.exam>=t).map(c=>({date:c.exam,n:c.name,k:'Eksamen'})),
    ...db.career.filter(c=>c.date&&['Interessert','Forbereder'].includes(c.status)).map(c=>({date:c.date,n:c.name,k:'Søknad'})),
    ...db.tasks.filter(x=>!x.done&&x.deadline).map(x=>({date:x.deadline,n:x.name,k:'Oppgave'}))
  ]);
}
const dlRow=d=>`<div class="card row"><div class="grow"><h3>${esc(d.n)}</h3><div class="muted">${esc(d.k)}</div></div><span class="tag" ${d.date<today()?'style="color:var(--warn)"':''}>${nice(d.date)}</span></div>`;
function weekChart(){const days=range(weekStart(today()),addDays(weekStart(today()),6));return chart(days.map(d=>d>today()?0:dayScore(d).pct),DAYS,'Uken din (% fullført per dag)')}

const V={};
V.home=()=>{
  const t=today(),s=dayScore(t),w=metrics(weekStart(t),t),m=metrics(monthStart(t),t);
  const tasks=db.tasks.filter(x=>!x.done&&x.date<=t).sort((a,b)=>b.priority-a.priority);
  const dl=deadlines(),habits=active(),goals=db.goals.filter(g=>g.status==='Aktiv');
  const next=tasks[0]?.name||(dl[0]&&dl[0].date<=addDays(t,7)?`${dl[0].n} (${nice(dl[0].date)})`:habits.find(h=>!hDone(h,t))?.name)||'Alt planlagt er gjort. Hvil med god samvittighet.';
  const reading=db.books.filter(b=>b.status==='Leser');
  const best=habits.map(h=>[h,streak(h)]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]).slice(0,3);
  return page('Pillai Reset',new Date().toLocaleDateString('nb-NO',{weekday:'long',day:'numeric',month:'long'})+' · Every minute counts.',
  `<div class="card"><div class="muted">I dag</div><div class="big">${s.pct} %</div><div class="muted">${s.done} av ${s.all} vaner og oppgaver</div>${bar(s.pct)}</div>
  <div class="card" style="background:var(--card2)"><div class="muted">Fokuser på dette nå</div><h3>${esc(next)}</h3></div>
  <div class="grid">${stat(dec(w.study)+' t','studert denne uken',w.study/(db.settings.studyTarget||1)*100)}${stat(w.train+' / '+num(db.settings.trainTarget),'treningsøkter denne uken',w.train/(db.settings.trainTarget||1)*100)}${stat(pct(w.habit),'vaner denne uken')}${stat(pct(m.habit),'vaner denne måneden')}${stat(w.pages,'sider lest denne uken')}${stat(dec(m.study)+' t','studert denne måneden')}</div>
  ${weekChart()}
  ${section('Dagens vaner','habits','Vane',list(habits,habitRow,'Ingen aktive vaner.'))}
  ${section('Kommende frister','tasks','Oppgave',list(dl.slice(0,4),dlRow,'Ingen frister registrert.'))}
  ${reading.length?section('Leser nå',null,'',reading.map(bookCard).join('')):''}
  ${section('Rekker',null,'',list(best,([h,n])=>`<div class="card row"><div class="grow">${esc(h.name)}</div><span class="tag">${n} ${h.freq==='weekly'?'uker':'dager'}</span></div>`,'En rekke starter med én registrering.'))}
  ${section('Aktive mål',null,'',list(goals.slice(0,4),g=>`<div class="card"><div class="head"><h3>${esc(g.name)}</h3><span class="muted">${goalPct(g)} %</span></div>${bar(goalPct(g))}</div>`,'Ingen aktive mål.'))}`);
};
V.habits=()=>page('Vaner','Små steg, uke for uke.',section('Aktive','habits','Vane',list(active(),habitRow,'Legg til din første vane.'))+['Pauset','Arkivert'].map(st=>{const a=db.habits.filter(h=>h.status===st);return a.length?section(st,null,'',a.map(h=>item('habits',h,h.name,h.category,`<div class="actions"><button class="small" data-a="history" data-id="${esc(h.id)}">Historikk</button></div>`)).join('')):''}).join(''));

V.plan=()=>{
  const t=today(),tm=addDays(t,1);
  const row=x=>item('tasks',x,(x.priority?'★ ':'')+x.name,nice(x.date)+(x.deadline?' · frist '+nice(x.deadline):''),'',true);
  const old=db.tasks.filter(x=>!x.done&&x.date<t);
  return page('Plan','Prioriter, gjør, se tilbake.',
  section('I dag','tasks','Oppgave',list(db.tasks.filter(x=>x.date===t).sort((a,b)=>b.priority-a.priority),row,'Hva er viktigst i dag?'))+
  (old.length?section('Fra tidligere',null,'',old.map(row).join('')+'<button data-a="carry">Flytt alle til i dag</button>'):'')+
  `<div class="head"><h2>I morgen</h2><button class="small" data-a="add" data-c="tasks" data-date="${tm}">+ Planlegg</button></div>`+list(db.tasks.filter(x=>x.date===tm),row,'Ikke planlagt ennå.')+
  section('Senere',null,'',list(byDate(db.tasks.filter(x=>x.date>tm)),row,'Ingenting lenger frem.'))+
  `<div class="card"><h3>Oppsummer dagen</h3><div class="muted">${dayScore(t).done} av ${dayScore(t).all} fullført. Flytt det som gjenstår, eller slett det med god samvittighet.</div></div>`+
  section('Ukesoppsummering','reviews','Ny',list(byDate(db.reviews,true),r=>item('reviews',r,'Uken fra '+nice(r.date),[r.p1,r.p2,r.p3].filter(Boolean).join(' · ')||'Ingen prioriteter',`<div class="muted" style="white-space:pre-line">${[['Bra',r.good],['Ikke bra',r.bad],['Lærte',r.learned],['Forbedre',r.improve]].filter(x=>x[1]).map(x=>'\n'+x[0]+': '+esc(x[1])).join('')}</div>`),'Ta ti minutter på slutten av uken.')));
};

function bookCard(b){const p=Math.round(num(b.read)/num(b.total)*100)||0,min=sum(db.readlogs.filter(l=>l.book===b.id),l=>l.minutes);return item('books',b,b.title,`${b.author||'Ukjent forfatter'} · ${b.status} · ${num(b.read)}/${num(b.total)} sider (${p} %) · ${dec(min/60)} t`,bar(p)+(b.start||b.end?`<div class="muted">${b.start?'Start '+nice(b.start):''} ${b.end?'· Ferdig '+nice(b.end):''}</div>`:'')+(b.note?`<p class="muted" style="white-space:pre-line">${esc(b.note)}</p>`:''))}
V.study=sub=>{
  const t=today(),tabs={over:'Oversikt',tasks:'Frister',method:'Metode og R',books:'Lesing',notes:'Notater'};sub=tabs[sub]?sub:'over';
  let b='';
  if(sub==='over'){
    const weeks=[5,4,3,2,1,0].map(i=>addDays(weekStart(t),-7*i));
    const cr=db.grades.filter(g=>'ABCDEF'.includes(g.grade)&&g.grade!=='F'),pts=sum(cr,g=>g.credits);
    const avg=pts?sum(cr,g=>(5-'ABCDE'.indexOf(g.grade))*g.credits)/pts:0;
    b=chart(weeks.map(w=>metrics(w,addDays(w,6)).study),weeks.map(w=>nice(w).replace('.','')),'Studietimer per uke')+
    section('Emner og semester','courses','Emne',list(db.courses,c=>item('courses',c,(c.code?c.code+' · ':'')+c.name,`${c.semester||''} ${c.exam?'· eksamen '+nice(c.exam):''} · ${dec(sum(db.sessions.filter(s=>s.course===c.id),s=>s.minutes)/60)} t totalt`,c.goal?`<p class="muted">Mål: ${esc(c.goal)}</p>`:''),'Legg til emnene dine dette semesteret.'))+
    section('Studieøkter','sessions','Økt',list(byDate(db.sessions,true).slice(0,15),s=>item('sessions',s,courseName(s.course),`${nice(s.date)} · ${s.minutes} min ${s.note?'· '+s.note:''}`),'Ingen økter ennå.'))+
    section('Karakterer','grades','Karakter',(pts?`<div class="card">Vektet snitt: <b>${'EDCBA'[Math.round(avg)-1]}</b> (${dec(avg)} av 5, A = 5)</div>`:'')+list(db.grades,g=>item('grades',g,g.grade+' · '+g.name,courseName(g.course)+' · '+g.credits+' sp'),'Ingen karakterer registrert.'));
  }
  if(sub==='tasks')b=section('Pensum, innleveringer, eksamener','assignments','Frist',list(byDate(db.assignments),a=>item('assignments',a,a.name,`${a.kind} · ${courseName(a.course)} · ${nice(a.date)}`,'',true),'Ingen frister.'))+section('Forelesninger','lectures','Forelesning',list(byDate(db.lectures,true),a=>item('lectures',a,a.name,`${courseName(a.course)} · ${nice(a.date)}`,'',true),'Ingen forelesninger.'));
  if(sub==='method')b=addBtn('topics','Tema')+['Kvalitativ metode','Kvantitativ metode','R'].map(a=>{const x=db.topics.filter(q=>q.area===a),d=x.filter(q=>q.level==='Fullført').length;return section(a,null,'',(x.length?`<div class="muted">${d} av ${x.length} fullført · ${x.filter(q=>q.level==='Trenger øving').length} trenger øving</div>${bar(d/x.length*100)}`:'')+list(x,q=>item('topics',q,q.name,q.level,q.note?`<p class="muted">${esc(q.note)}</p>`:''),'Ingen temaer ennå.'))}).join('');
  if(sub==='books')b=section('Bøker','books','Bok',list(db.books,bookCard,'Hva leser du nå?'))+section('Leseøkter','readlogs','Leseøkt',list(byDate(db.readlogs,true).slice(0,15),l=>item('readlogs',l,db.books.find(x=>x.id===l.book)?.title||'Bok',`${nice(l.date)} · ${l.pages} sider · ${l.minutes} min`),'Ingen leseøkter.'));
  if(sub==='notes')b=section('Emnenotater','notes','Notat',list(db.notes,n=>item('notes',n,n.name,courseName(n.course),`<p style="white-space:pre-line">${esc(n.text)}</p>`),'Ingen notater.'));
  return page('Studier','Statsvitenskap · NTNU',chips('study',tabs,sub)+b);
};
const chips=(route,tabs,on)=>`<div class="chips">${Object.entries(tabs).map(([k,v])=>`<a href="#${route}/${k}" class="${k===on?'on':''}">${v}</a>`).join('')}</div>`;

V.train=sub=>{
  const t=today(),weeks=[7,6,5,4,3,2,1,0].map(i=>addDays(weekStart(t),-7*i)),w=metrics(weekStart(t),t);
  const dateOf=s=>db.workouts.find(x=>x.id===s.workout)?.date||'';
  const names=[...new Set(db.sets.map(s=>s.name.toLowerCase()))];
  const ex=names.includes(decodeURIComponent(sub||''))?decodeURIComponent(sub):names[0];
  let strength='';
  if(ex){const all=db.sets.filter(s=>s.name.toLowerCase()===ex),ds=[...new Set(all.map(dateOf))].sort().slice(-8);strength=chart(ds.map(d=>Math.max(...all.filter(s=>dateOf(s)===d).map(s=>num(s.weight)))),ds.map(d=>d.slice(8)+'.'+d.slice(5,7)),'Toppvekt (kg): '+ex)}
  const runs=byDate(db.workouts.filter(x=>x.km>0)).slice(-8);
  return page('Trening','Jevnt slår hardt.',
  `<div class="card"><div class="big">${w.train} / ${num(db.settings.trainTarget)}</div><div class="muted">økter denne uken</div>${bar(w.train/(db.settings.trainTarget||1)*100)}<div class="actions"><button class="small" data-a="setting" data-k="trainTarget" data-l="Ukemål for antall treningsøkter">Endre ukemål</button></div></div>`+
  section('Økter','workouts','Økt',list(byDate(db.workouts,true).slice(0,12),x=>item('workouts',x,x.name,`${x.type} · ${nice(x.date)} · ${x.minutes} min${x.km?` · ${dec(x.km)} km (${dec(x.minutes/x.km)} min/km)`:''}`,db.sets.filter(s=>s.workout===x.id).map(s=>`<div class="row" style="margin-top:8px"><span class="grow">${esc(s.name)} · ${s.sets}×${s.reps} · ${dec(s.weight)} kg</span><button class="small" data-a="edit" data-c="sets" data-id="${esc(s.id)}">Rediger</button></div>`).join('')+`<div class="actions"><button class="small" data-a="add" data-c="sets" data-workout="${esc(x.id)}">+ Øvelse</button></div>`),'Logg din første økt.'))+
  chart(weeks.map(a=>metrics(a,addDays(a,6)).train),weeks.map(a=>a.slice(8)+'.'+a.slice(5,7)),'Økter per uke')+
  (ex?`<label>Velg øvelse<select id="exsel">${names.map(n=>`<option ${n===ex?'selected':''}>${esc(n)}</option>`).join('')}</select></label>`+strength:'')+
  (runs.length?chart(runs.map(r=>r.km),runs.map(r=>r.date.slice(8)+'.'+r.date.slice(5,7)),'Kondisjon (km)'):'')+
  section('Personlige rekorder',null,'',list(names,n=>{const best=db.sets.filter(s=>s.name.toLowerCase()===n).sort((a,b)=>b.weight-a.weight||b.reps-a.reps)[0];return `<div class="card row"><div class="grow">${esc(best.name)}</div><span class="tag">${dec(best.weight)} kg × ${best.reps}</span></div>`},'Rekorder vises når du logger øvelser.'))+
  section('Programmer','routines','Program',list(db.routines,r=>item('routines',r,r.name,'',`<p style="white-space:pre-line">${esc(r.plan)}</p><div class="actions"><button class="small" data-a="add" data-c="workouts" data-name="${esc(r.name)}">Logg økt fra program</button></div>`),'Lag faste programmer her.')));
};

V.career=()=>page('Karriere','Internasjonalt, diplomati, politikkanalyse.',
  section('Muligheter og erfaring','career','Ny',list(byDate(db.career),c=>item('career',c,c.name,[c.org,c.type,c.status,c.date&&'frist/dato '+nice(c.date)].filter(Boolean).join(' · '),(c.next?`<p>→ ${esc(c.next)}</p>`:'')+(c.note?`<p class="muted" style="white-space:pre-line">${esc(c.note)}</p>`:'')),'Registrer søknader, verv, språk, ferdigheter og milepæler.'))+
  section('Profesjonell sjekkliste','checklist','Punkt',list(db.checklist,c=>item('checklist',c,c.name,'','',true),'Tom sjekkliste.')));

let financeMonth=today().slice(0,7);
V.money=()=>{
  const tx=db.tx.filter(x=>x.date.startsWith(financeMonth)),of=k=>sum(tx.filter(x=>x.type===k),x=>x.amount);
  const inc=of('Inntekt'),fix=of('Fast utgift'),vari=of('Variabel utgift'),sav=of('Sparing'),debt=of('Nedbetaling av gjeld'),spent=fix+vari,budget=num(db.settings.budget);
  const cats={};tx.filter(x=>x.type.includes('utgift')).forEach(x=>{const k=x.category||'Annet';cats[k]=(cats[k]||0)+x.amount});
  const set=(k,l,text)=>`<button class="small" data-a="setting" data-k="${k}" data-l="${l}">${text}</button>`;
  const buffer=sum(db.savings.filter(s=>s.kind==='Bufferkonto'),s=>s.current),em=num(db.settings.emergencyTarget);
  return page('Økonomi','Manuelt og privat. Ingen bankkobling.',
  `<label>Måned<input type="month" id="month" value="${financeMonth}"></label><div class="grid" style="margin-top:10px">${stat(kr(inc),'inntekt')}${stat(kr(spent),'utgifter')}${stat(kr(fix),'faste')}${stat(kr(vari),'variable')}${stat(kr(sav),'spart')}${stat(kr(debt),'nedbetalt gjeld')}</div>
  <div class="card">Igjen etter utgifter, sparing og gjeld: <b>${kr(inc-spent-sav-debt)}</b></div>
  <div class="card"><h3>Månedsbudsjett</h3>${budget?`<div class="muted">${kr(spent)} av ${kr(budget)} brukt</div>${bar(spent/budget*100)}${spent>budget?`<div style="color:var(--warn)">${kr(spent-budget)} over budsjett</div>`:''}`:'<div class="muted">Ikke satt</div>'}<div class="actions">${set('budget','Månedsbudsjett for utgifter (kr)','Sett budsjett')}</div></div>
  <div class="card"><h3>Bufferkonto</h3>${em?`<div class="muted">${kr(buffer)} av ${kr(em)}</div>${bar(buffer/em*100)}`:'<div class="muted">Sett et mål, og legg til et sparemål av typen «Bufferkonto».</div>'}<div class="actions">${set('emergencyTarget','Mål for bufferkonto (kr)','Sett buffermål')}</div></div>
  <div class="card"><h3>Månedens økonomimål</h3><p>${esc(db.settings.monthGoal)||'<span class="muted">Ikke satt</span>'}</p><div class="actions"><button class="small" data-a="textsetting" data-k="monthGoal" data-l="Økonomimål for måneden">Endre</button></div></div>`+
  section('Tips for måneden',null,'',moneyTips(inc,fix,vari,sav,debt,budget,cats).map(x=>`<div class="card">${esc(x)}</div>`).join('')+'<p class="muted">Enkle tommelfingerregler ut fra det du har registrert, ikke finansiell rådgivning.</p>')+
  section('Sparemål og gjeld','savings','Nytt',list(db.savings,s=>item('savings',s,s.name,`${s.kind} · ${kr(s.current)} av ${kr(s.target)} ${s.kind==='Gjeld'?'nedbetalt':'spart'}`,bar(s.current/s.target*100)),'Ingen sparemål ennå.'))+
  (Object.keys(cats).length?section('Forbruk per kategori',null,'',Object.entries(cats).sort((a,b)=>b[1]-a[1]).map(([k,v])=>`<div class="card"><div class="head"><span>${esc(k)}</span><span>${kr(v)}</span></div>${bar(v/spent*100)}</div>`).join('')):'')+
  section('Transaksjoner','tx','Ny',list(byDate(tx,true),x=>item('tx',x,kr(x.amount)+' · '+x.type,[nice(x.date),x.category,x.note].filter(Boolean).join(' · ')),'Ingen transaksjoner denne måneden.')));
};

V.goals=()=>page('Mål','Retninger, ikke krav.',addBtn('goals','Mål')+['Kortsiktig','Månedlig','Semester','Årlig','Livsmål'].map(h=>{const a=db.goals.filter(g=>g.horizon===h);return a.length?section(h,null,'',a.map(g=>item('goals',g,g.name,[g.category,g.priority+' prioritet',g.status,g.date&&nice(g.date)].filter(Boolean).join(' · '),`${bar(goalPct(g))}<div class="muted">${goalPct(g)} %</div>`+(g.description?`<p>${esc(g.description)}</p>`:'')+(g.milestones?`<p class="muted" style="white-space:pre-line">${esc(g.milestones)}</p>`:'')+(g.next?`<p>→ ${esc(g.next)}</p>`:''))).join('')):''}).join(''));

V.stats=()=>{
  const t=today(),ws=weekStart(t),ms=monthStart(t),pm=monthStart(addDays(ms,-1)),len=range(ms,t).length;
  let pe=addDays(pm,len-1);if(pe>=ms)pe=addDays(ms,-1);
  const rows=[['Vaner fullført','habit',pct],['Studietimer','study',dec],['Sider lest','pages',dec],['Treningsøkter','train',dec],['Oppgaver fullført','tasks',dec],['Søknader sendt','career',dec],['Spart','saved',kr]];
  const table=(title,a,b,l1,l2)=>`<h2>${title}</h2><div class="card">${rows.map(([n,k,f])=>`<div class="row" style="padding:5px 0"><span class="grow">${n}</span><b>${f(a[k])}</b><span class="muted" style="min-width:90px;text-align:right">${f(b[k])}</span></div>`).join('')}<div class="muted">${l1} mot ${l2} (samme antall dager)</div></div>`;
  const weeks=[5,4,3,2,1,0].map(i=>addDays(ws,-7*i)),wl=weeks.map(a=>a.slice(8)+'.'+a.slice(5,7)),wm=weeks.map(a=>metrics(a,addDays(a,6)));
  const days=range(addDays(t,-6),t),done=db.goals.filter(g=>g.status==='Fullført').length,w=metrics(ws,t);
  const goal=(l,v,g,u)=>`<div class="card"><div class="head"><span>${l}</span><span class="muted">${dec(v)} / ${g} ${u}</span></div>${bar(v/(g||1)*100)}</div>`;
  return page('Statistikk','Bare det du faktisk har registrert.',
  `<div class="grid" style="margin-top:12px">${stat(dayScore(t).pct+' %','i dag')}${stat(pct(w.habit),'vaner denne uken')}${stat(pct(metrics(ms,t).habit),'vaner denne måneden')}${stat(dec(sum(db.sessions,s=>s.minutes)/60)+' t','studert totalt')}${stat(db.books.filter(b=>b.status==='Fullført').length,'bøker fullført')}${stat(done+' / '+db.goals.length,'mål fullført')}</div>`+
  table('Uke',w,metrics(addDays(ws,-7),addDays(t,-7)),'Denne uken','forrige uke')+table('Måned',metrics(ms,t),metrics(pm,pe),'Denne måneden','forrige måned')+
  `<h2>Nå mot mål</h2>`+goal('Studietimer denne uken',w.study,num(db.settings.studyTarget),'t')+goal('Trening denne uken',w.train,num(db.settings.trainTarget),'økter')+`<button class="small" data-a="setting" data-k="studyTarget" data-l="Ukemål for studietimer">Endre studiemål</button>`+
  db.savings.map(s=>goal(esc(s.name),num(s.current),num(s.target),'kr')).join('')+db.goals.filter(g=>g.status==='Aktiv').map(g=>goal(esc(g.name),goalPct(g),100,'%')).join('')+
  `<h2>Historikk</h2>`+chart(days.map(d=>dayScore(d).pct),days.map(d=>DAYS[(parse(d).getDay()+6)%7]),'Daglig fullføring (%)')+chart(wm.map(x=>x.habit||0),wl,'Vaner per uke (%)')+chart(wm.map(x=>x.study),wl,'Studietimer')+chart(wm.map(x=>x.pages),wl,'Sider lest')+chart(wm.map(x=>x.train),wl,'Treningsøkter')+chart(wm.map(x=>x.career),wl,'Søknader sendt')+chart(wm.map(x=>x.saved),wl,'Sparing (kr)')+
  section('Rekker',null,'',list(active(),h=>`<div class="card row"><span class="grow">${esc(h.name)}</span><span class="tag">${streak(h)} ${h.freq==='weekly'?'uker':'dager'}</span></div>`,'Ingen aktive vaner.'))+
  `<p class="muted">Vaneprosenten gjelder aktive vaner, fra de ble opprettet. Daglig fullføring tar med daglige vaner og dagens oppgaver.</p>`);
};

V.more=()=>page('Mer','Alt annet.',['friends:Vanekonkurranse','career:Karriere','money:Økonomi','goals:Mål','stats:Statistikk','data:Data og personvern'].map(x=>{const[k,v]=x.split(':');return `<a class="card row" href="#${k}" style="color:inherit;text-decoration:none"><span class="grow">${v}</span>›</a>`}).join(''));

V.data=()=>page('Data og personvern','Dataene er dine.',
  (loadError?`<div class="card" style="color:var(--warn)">Lagrede data kunne ikke leses (${esc(loadError.message)}). De er ikke overskrevet. Last ned råfilen før du gjenoppretter eller sletter.<div class="actions"><button data-a="raw">Last ned rådata</button></div></div>`:'')+
  `<div class="card"><h3>Sikkerhetskopi</h3><div class="muted">Sist eksportert: ${db.settings.lastBackup?nice(db.settings.lastBackup):'aldri'}</div><div class="actions"><button class="primary" data-a="export">Eksporter JSON</button><label class="btn" style="margin:0;color:var(--text);font-size:16px">Importer / gjenopprett<input type="file" id="import" accept=".json,application/json" hidden></label></div><p class="muted">Import erstatter alt innhold i appen.</p>${localStorage.getItem(KEY+'.before')?'<button class="small" data-a="undo">Angre siste import eller sletting</button>':''}</div>
  <div class="card"><h3>Personvern</h3><p>Alt lagres i nettleserens lokale lagring på denne enheten. Appen sender ingenting, og har ingen konto, reklame eller sporing. Den som leverer nettsiden (vertstjenesten) kan se vanlige tilkoblingslogger, men ikke innholdet ditt.</p><p style="margin-top:8px"><b>Dataene er ikke kryptert av appen.</b> Alle med tilgang til den ulåste telefonen kan lese dem. Sikkerhetskopien er en vanlig tekstfil, så oppbevar den trygt. Sletter du nettleserdata eller appen, kan alt forsvinne. Ikke skriv inn passord eller kortnummer.</p></div>
  <div class="card"><h3>Slett alt</h3><div class="actions"><button class="danger" data-a="wipe">Slett alle data</button></div></div>`);

function moneyTips(inc,fix,vari,sav,debt,budget,cats){
  if(!inc&&!(fix+vari))return ['Registrer inntekt og utgifter for å få tips.'];
  const t=[],spent=fix+vari,left=inc-spent-sav-debt,p=n=>Math.round(n/inc*100);
  if(!inc)t.push('Legg inn inntekten for måneden, så kan tipsene sammenligne den med utgiftene.');
  else{
    if(left<0)t.push(`Det går ut ${kr(-left)} mer enn det kommer inn. Se først på de variable utgiftene.`);
    if(p(fix)>50)t.push(`Faste utgifter er ${p(fix)} % av inntekten. En vanlig tommelfingerregel er rundt 50 %. Gå gjennom abonnementer og avtaler.`);
    if(p(sav)<10)t.push(`Du har spart ${p(sav)} % av inntekten. Prøv et fast beløp rett etter at pengene kommer, selv om det er lite.`);
    else t.push(`Du har spart ${p(sav)} % av inntekten denne måneden.`);
    if(left>0)t.push(`${kr(left)} er ikke fordelt ennå. Bestem om det skal til buffer, gjeld eller forbruk.`);
  }
  if(budget&&spent>budget)t.push(`Utgiftene er ${kr(spent-budget)} over budsjettet.`);
  if(!budget)t.push('Sett et månedsbudsjett, så blir det lettere å følge med.');
  const top=Object.entries(cats).sort((a,b)=>b[1]-a[1])[0];
  if(top&&spent)t.push(`Største kategori er «${top[0]}» med ${kr(top[1])} (${Math.round(top[1]/spent*100)} % av utgiftene).`);
  if(db.savings.some(s=>s.kind==='Gjeld'&&s.current<s.target))t.push('Har du gjeld med høy rente, lønner det seg vanligvis å betale den ned først.');
  return t;
}
/* Competition without a server: each person sends a short code holding only a name and this week's numbers. */
const CODE='DETOX1:';
function myScore(){const t=today(),w=weekStart(t);return {n:db.settings.myName||'Meg',w,d:t,p:habitRate(active(),w,t)||0,s:Math.max(0,...active().filter(h=>h.freq==='daily').map(streak))}}
function readCode(text){
  const i=text.indexOf(CODE);if(i<0)return null;
  try{const o=JSON.parse(decodeURIComponent(text.slice(i+CODE.length).trim().split(/\s/)[0]));
    const n=String(o.n||'').slice(0,30);
    return n&&/^\d{4}-\d\d-\d\d$/.test(o.w)&&/^\d{4}-\d\d-\d\d$/.test(o.d)?{n,w:o.w,d:o.d,p:Math.max(0,Math.min(100,num(o.p))),s:Math.max(0,num(o.s))}:null}
  catch(e){return null}
}
const friends=()=>Array.isArray(db.settings.friends)?db.settings.friends.filter(f=>f&&f.n):[];
V.friends=()=>{
  const me=myScore(),code=CODE+encodeURIComponent(JSON.stringify(me));
  const all=[{...me,me:true},...friends()].sort((a,b)=>(b.w===me.w)-(a.w===me.w)||b.p-a.p||b.s-a.s);
  return page('Vanekonkurranse','Du og to andre, uke for uke.',
  all.map(f=>`<div class="card"><div class="head"><h3>${esc(f.n)}${f.me?' (deg)':''}</h3><span class="big">${f.w===me.w?num(f.p)+' %':'–'}</span></div>${bar(f.w===me.w?f.p:0)}<div class="muted">${f.w===me.w?`Lengste daglige rekke: ${num(f.s)} · oppdatert ${esc(nice(f.d))}`:'Ingen kode for denne uken ennå'}</div>${f.me?'':`<button class="small danger" data-a="unfriend" data-id="${esc(f.n)}">Fjern</button>`}</div>`).join('')+
  `<h2>Din kode</h2><div class="card"><textarea id="mycode" readonly aria-label="Din kode">${esc(code)}</textarea><div class="actions"><button class="primary" data-a="copy">Kopier koden</button><button data-a="myname">Endre navn</button></div><p class="muted">Send den til de andre. Den inneholder bare navn, dato, ukens vaneprosent og lengste rekke.</p></div>
  <h2>Legg inn kode fra en annen</h2><div class="card"><textarea id="theircode" aria-label="Kode fra en annen" placeholder="Lim inn her"></textarea><div class="actions"><button data-a="addfriend">Oppdater tavlen</button></div></div>`);
};
