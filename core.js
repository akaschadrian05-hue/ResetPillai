'use strict';
const KEY='detox.data.v1', VERSION=1;
const COLLECTIONS=['habits','courses','sessions','assignments','lectures','notes','grades','topics','books','readlogs','routines','workouts','sets','career','checklist','tx','savings','goals','tasks','reviews'];
const CATS=['Studier','Helse','Trening','Økonomi','Disiplin','Personlig utvikling'];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d,12)};
const today=()=>iso(new Date());
const addDays=(s,n)=>{const d=parse(s);d.setDate(d.getDate()+n);return iso(d)};
const weekStart=s=>addDays(s,-((parse(s).getDay()+6)%7));
const monthStart=s=>s.slice(0,8)+'01';
const range=(a,b)=>{const r=[];for(let d=a;d<=b;d=addDays(d,1))r.push(d);return r};
const nice=s=>s?parse(s).toLocaleDateString('nb-NO',{day:'numeric',month:'short',year:s.slice(0,4)===today().slice(0,4)?undefined:'numeric'}):'';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=v=>Number(v)||0;
const sum=(a,f)=>a.reduce((t,x)=>t+num(f(x)),0);
const kr=n=>Math.round(n).toLocaleString('nb-NO')+' kr';
const dec=n=>(Math.round(n*10)/10).toLocaleString('nb-NO');

function seed(){
  const db={version:VERSION,settings:{trainTarget:3,studyTarget:20,budget:0,emergencyTarget:0,monthGoal:'',lastBackup:''}};
  COLLECTIONS.forEach(c=>db[c]=[]);
  const t=today();
  [['Fokusert studering','Studier',2,'timer','daily'],['Lesing','Personlig utvikling',20,'sider','daily'],['Trening eller fysisk aktivitet','Trening',3,'ganger','weekly'],['Planlegge morgendagen','Disiplin',1,'','daily'],['Fast søvnrutine','Helse',1,'','daily'],['Mindre unødvendig skjermtid','Disiplin',1,'','daily'],['Ingen gambling','Økonomi',1,'','daily'],['Personlig utvikling','Personlig utvikling',1,'','daily']]
   .forEach(([name,category,target,unit,freq])=>db.habits.push({id:uid(),name,category,target,unit,freq,status:'Aktiv',created:t,log:{}}));
  [['Gode karakterer på universitetet','Studier','Semester'],['Mestre forskningsmetode og R','Studier','Årlig'],['Bygge en konkurransedyktig CV','Karriere','Årlig'],['Få relevant arbeidserfaring','Karriere','Årlig'],['Bli sterkere og i bedre form','Trening','Årlig'],['Bygge økonomisk trygghet','Økonomi','Livsmål'],['Lese flere bøker','Personlig utvikling','Årlig'],['Internasjonal erfaring og språk','Personlig utvikling','Livsmål']]
   .forEach(([name,category,horizon])=>db.goals.push({id:uid(),name,category,horizon,description:'',date:'',priority:'Middels',progress:0,milestones:'',next:'',status:'Aktiv'}));
  ['Oppdatere CV','Skrive en grunnmal for søknadsbrev','Oppdatere LinkedIn-profil','Spørre noen om å være referanse','Finne tre aktuelle praksisplasser','Ta én nettverkssamtale'].forEach(name=>db.checklist.push({id:uid(),name,done:false}));
  return db;
}
// Checks shape and types so a bad backup can never break the app.
function validate(d){
  if(!d||typeof d!=='object'||d.version!==VERSION||!d.settings||typeof d.settings!=='object')throw Error('Ikke en gyldig Detox-sikkerhetskopi.');
  const out={version:VERSION,settings:{...seed().settings,...d.settings}};
  for(const c of COLLECTIONS){
    const a=d[c]??[];
    if(!Array.isArray(a)||a.some(x=>!x||typeof x!=='object'||typeof x.id!=='string'))throw Error('Skadde data i «'+c+'».');
    out[c]=a;
  }
  out.habits.forEach(h=>{if(!h.log||typeof h.log!=='object')h.log={};if(!/^\d{4}-\d\d-\d\d$/.test(h.created))h.created=today()});
  return out;
}
let db, loadError=null;
function load(){
  try{const raw=localStorage.getItem(KEY);db=raw?validate(JSON.parse(raw)):seed();if(!raw)save()}
  catch(e){loadError=e;db=seed()}
}
function save(){
  if(loadError){toast('Lagring er stoppet for å beskytte gamle data. Se Mer → Data.');return false}
  try{localStorage.setItem(KEY,JSON.stringify(db));return true}
  catch(e){toast('Kunne ikke lagre. Eksporter en sikkerhetskopi nå.');return false}
}
let toastTimer;
function toast(m){const t=document.getElementById('toast');t.textContent=m;t.classList.add('on');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('on'),3500)}

/* Habits */
const hVal=(h,d)=>num(h.log[d]);
const weekSum=(h,d)=>sum(range(weekStart(d),addDays(weekStart(d),6)),x=>hVal(h,x));
const hDone=(h,d)=>h.freq==='weekly'?weekSum(h,d)>=num(h.target):hVal(h,d)>=num(h.target);
const active=()=>db.habits.filter(h=>h.status==='Aktiv');
function streak(h){
  const step=h.freq==='weekly'?7:1;let d=today(),n=0;
  if(!hDone(h,d))d=addDays(d,-step); // the current period is not over yet
  while(hDone(h,d)&&n<5000){n++;d=addDays(d,-step)}
  return n;
}
// Share of target periods met between a and b, counted from the habit's first day.
function habitRate(hs,a,b){
  let done=0,all=0;
  for(const h of hs){
    const first=[h.created,...Object.keys(h.log)].sort()[0];
    const from=a>first?a:first, to=b<today()?b:today();
    if(from>to)continue;
    if(h.freq==='weekly'){for(let w=weekStart(from);w<=to;w=addDays(w,7)){all++;if(hDone(h,w))done++}}
    else for(const d of range(from,to)){all++;if(hDone(h,d))done++}
  }
  return all?Math.round(done/all*100):null;
}
function dayScore(d){
  const hs=active().filter(h=>h.freq==='daily'&&(h.created<=d||h.log[d])), ts=db.tasks.filter(t=>t.date===d);
  const all=hs.length+ts.length, done=hs.filter(h=>hDone(h,d)).length+ts.filter(t=>t.done).length;
  return {all,done,pct:all?Math.round(done/all*100):0};
}
const between=(a,from,to)=>a.filter(x=>x.date>=from&&x.date<=to);
function metrics(a,b){
  return {
    habit:habitRate(active(),a,b),
    study:sum(between(db.sessions,a,b),x=>x.minutes)/60,
    pages:sum(between(db.readlogs,a,b),x=>x.pages),
    train:between(db.workouts,a,b).length,
    tasks:between(db.tasks,a,b).filter(t=>t.done).length,
    career:db.career.filter(c=>c.applied>=a&&c.applied<=b).length,
    saved:sum(between(db.tx,a,b).filter(t=>t.type==='Sparing'),t=>t.amount)
  };
}

/* UI helpers */
const bar=p=>`<div class="bar"><i style="width:${Math.max(0,Math.min(100,num(p)))}%"></i></div>`;
const empty=m=>`<div class="card muted">${m}</div>`;
function chart(values,labels,title){
  const max=Math.max(...values,1),w=320/values.length;
  return `<div class="card"><h3>${esc(title)}</h3><svg viewBox="0 0 320 130" role="img" aria-label="${esc(title+': '+labels.map((l,i)=>l+' '+dec(values[i])).join(', '))}">${values.map((v,i)=>{const h=v/max*85,x=i*w+w*.2;return `<rect x="${x}" y="${105-h}" width="${w*.6}" height="${Math.max(h,2)}" rx="4" fill="${v?'#9BBF8A':'#27402f'}"/><text x="${x+w*.3}" y="${99-h}" text-anchor="middle">${v?dec(v):''}</text><text x="${x+w*.3}" y="122" text-anchor="middle">${esc(labels[i])}</text>`}).join('')}</svg></div>`;
}

/* Generic forms: every record type is described once, so add/edit/delete behave the same. */
const F=(k,label,type='text',extra={})=>({k,label,type,...extra});
const S=(k,label,options)=>F(k,label,'select',{options});
const courseOpts=()=>[['','Uten emne'],...db.courses.map(c=>[c.id,c.name])];
const bookOpts=()=>db.books.map(b=>[b.id,b.title]);
const workoutOpts=()=>db.workouts.slice().sort((a,b)=>b.date.localeCompare(a.date)).map(w=>[w.id,nice(w.date)+' · '+w.name]);
const DATE=(k='date',label='Dato',req=true)=>F(k,label,'date',{req,def:req?today:''});
const N=(k,label,extra={})=>F(k,label,'number',extra);
const NAME=(label='Navn',k='name')=>F(k,label,'text',{req:true});
const SCHEMA={
 habits:['vane',[NAME(),S('category','Kategori',CATS),S('freq','Frekvens',[['daily','Daglig'],['weekly','Ukentlig']]),N('target','Mål per dag/uke',{req:true,def:1,min:0.1}),F('unit','Enhet (timer, sider, ganger …)'),S('status','Status',['Aktiv','Pauset','Arkivert'])]],
 courses:['emne',[NAME('Emnenavn'),F('code','Emnekode'),F('semester','Semester'),DATE('exam','Eksamensdato',false),F('goal','Faglig mål','textarea')]],
 sessions:['studieøkt',[S('course','Emne',courseOpts),DATE(),N('minutes','Minutter',{req:true,min:1}),F('note','Hva jobbet du med?')]],
 assignments:['frist',[NAME('Tittel'),S('course','Emne',courseOpts),S('kind','Type',['Innlevering','Pensum','Eksamen','Annet']),DATE('date','Frist'),F('done','Fullført','checkbox')]],
 lectures:['forelesning',[NAME('Tema'),S('course','Emne',courseOpts),DATE(),F('done','Deltatt / gjennomgått','checkbox')]],
 notes:['notat',[NAME('Tittel'),S('course','Emne',courseOpts),F('text','Notat','textarea')]],
 grades:['karakter',[NAME('Vurdering'),S('course','Emne',courseOpts),S('grade','Karakter',['A','B','C','D','E','F','Bestått']),N('credits','Studiepoeng',{def:7.5,min:0})]],
 topics:['metodetema',[NAME('Tema'),S('area','Område',['Kvalitativ metode','Kvantitativ metode','R']),S('level','Status',['Ikke startet','Lærer','Trenger øving','Fullført']),F('note','Notat','textarea')]],
 books:['bok',[NAME('Tittel','title'),F('author','Forfatter'),N('total','Antall sider',{req:true,min:1}),N('read','Sider lest',{def:0,min:0}),S('status','Status',['Vil lese','Leser','Fullført','Satt på pause']),DATE('start','Startdato',false),DATE('end','Fullført dato',false),F('note','Egne notater','textarea')]],
 readlogs:['leseøkt',[S('book','Bok',bookOpts),DATE(),N('pages','Sider lest nå',{req:true,min:0}),N('minutes','Minutter',{min:0})]],
 routines:['treningsprogram',[NAME(),F('plan','Øvelser, sett og repetisjoner','textarea')]],
 workouts:['treningsøkt',[NAME('Navn på økten'),S('type','Type',['Styrke','Løping','Annen kondisjon','Annet']),DATE(),N('minutes','Varighet (min)',{min:0}),N('km','Distanse (km)',{min:0}),F('note','Notat','textarea')]],
 sets:['øvelse',[S('workout','Økt',workoutOpts),NAME('Øvelse'),N('sets','Sett',{req:true,min:1,def:3}),N('reps','Repetisjoner',{req:true,min:1,def:8}),N('weight','Vekt (kg)',{min:0})]],
 career:['mulighet',[NAME('Tittel'),F('org','Organisasjon'),S('type','Type',['Praksisplass','Sommerjobb','Arbeidserfaring','Frivillig arbeid','Studentorganisasjon','Nettverk','Ferdighet','Språk','CV','Milepæl']),S('status','Status',['Interessert','Forbereder','Søkt','Intervju','Akseptert','Avslått','Pågår','Fullført']),DATE('date','Søknadsfrist / dato',false),DATE('applied','Søkt dato',false),F('next','Neste steg'),F('note','Notat','textarea')]],
 checklist:['sjekkpunkt',[NAME('Punkt'),F('done','Fullført','checkbox')]],
 tx:['transaksjon',[S('type','Type',['Inntekt','Fast utgift','Variabel utgift','Sparing','Nedbetaling av gjeld']),N('amount','Beløp (kr)',{req:true,min:0}),DATE(),F('category','Kategori (mat, husleie …)'),F('note','Notat (aldri kortnummer eller passord)')]],
 savings:['sparemål / gjeld',[NAME(),S('kind','Type',['Sparemål','Bufferkonto','Gjeld']),N('target','Målbeløp / opprinnelig gjeld (kr)',{req:true,min:1}),N('current','Spart / nedbetalt hittil (kr)',{def:0,min:0})]],
 goals:['mål',[NAME('Mål'),F('description','Beskrivelse','textarea'),S('category','Kategori',[...CATS,'Karriere']),S('horizon','Tidshorisont',['Kortsiktig','Månedlig','Semester','Årlig','Livsmål']),DATE('date','Måldato',false),S('priority','Prioritet',['Høy','Middels','Lav']),N('progress','Fremdrift % (brukes uten milepæler)',{def:0,min:0,max:100}),F('milestones','Milepæler, én per linje. Start med x når den er nådd','textarea'),F('next','Neste handling'),S('status','Status',['Aktiv','Pauset','Fullført'])]],
 tasks:['oppgave',[NAME('Oppgave'),DATE('date','Planlagt dag'),DATE('deadline','Frist',false),F('priority','Dagens prioritet','checkbox'),F('done','Fullført','checkbox')]],
 reviews:['ukesoppsummering',[DATE('date','Uke (velg en dag i uken)'),F('good','Hva gikk bra?','textarea'),F('bad','Hva gikk ikke bra?','textarea'),F('learned','Hva lærte jeg?','textarea'),F('improve','Hva vil jeg forbedre neste uke?','textarea'),F('p1','Prioritet 1'),F('p2','Prioritet 2'),F('p3','Prioritet 3')]]
};
function openDialog(html){const d=document.getElementById('dlg');d.innerHTML=html;if(!d.open)d.showModal();d.scrollTop=0}
const closeDialog=()=>document.getElementById('dlg').close();
function edit(col,id,preset={}){
  const [label,fields]=SCHEMA[col], rec=db[col].find(x=>x.id===id);
  if(col==='readlogs'&&!db.books.length)return toast('Legg til en bok først.');
  if(col==='sets'&&!db.workouts.length)return toast('Logg en treningsøkt først.');
  const html=fields.map(f=>{
    let v=rec?rec[f.k]:preset[f.k]??(typeof f.def==='function'?f.def():f.def??'');
    const attr=`name="${f.k}" ${f.req?'required':''}`;
    if(f.type==='checkbox')return `<label class="row"><input type="checkbox" ${attr} ${v?'checked':''} style="width:24px">${f.label}</label>`;
    let input;
    if(f.type==='select'){const o=(typeof f.options==='function'?f.options():f.options).map(o=>Array.isArray(o)?o:[o,o]);input=`<select ${attr}>${o.map(([val,t])=>`<option value="${esc(val)}" ${val===v?'selected':''}>${esc(t)}</option>`).join('')}</select>`}
    else if(f.type==='textarea')input=`<textarea ${attr}>${esc(v)}</textarea>`;
    else input=`<input type="${f.type}" ${attr} value="${esc(v)}" ${f.type==='number'?`step="any" inputmode="decimal" min="${f.min??''}" max="${f.max??''}"`:''}>`;
    return `<label>${f.label}${input}</label>`;
  }).join('');
  openDialog(`<h2 style="margin-top:0">${rec?'Rediger':'Ny'}: ${label}</h2><form id="form">${html}<div class="actions"><button class="primary">Lagre</button><button type="button" data-a="close">Avbryt</button>${rec?`<button type="button" class="danger" data-a="del" data-c="${col}" data-id="${esc(id)}">Slett</button>`:''}</div></form>`);
  document.getElementById('form').onsubmit=e=>{
    e.preventDefault();const el=e.target.elements,data={};
    for(const f of fields){const i=el[f.k];data[f.k]=f.type==='checkbox'?i.checked:f.type==='number'?num(i.value):i.value.trim();if(f.req&&data[f.k]===''){toast('Fyll ut: '+f.label);return}}
    const before=JSON.stringify(db);
    if(col==='reviews')data.date=weekStart(data.date);
    if(col==='readlogs'){ // keep the book's page count in step with its reading log
      const move=(bid,n)=>{const b=db.books.find(x=>x.id===bid);if(b){b.read=Math.max(0,Math.min(num(b.total),num(b.read)+n));if(n>0&&b.status==='Vil lese'){b.status='Leser';b.start=b.start||data.date}if(b.read>=num(b.total)&&n>0){b.status='Fullført';b.end=b.end||data.date}}};
      if(rec)move(rec.book,-rec.pages);move(data.book,data.pages);
    }
    if(col==='career'&&!data.applied&&['Søkt','Intervju','Akseptert','Avslått'].includes(data.status))data.applied=today();
    if(rec)Object.assign(rec,data);else db[col].push({id:uid(),...(col==='habits'?{created:today(),log:{}}:{}),...data});
    if(!save()){db=JSON.parse(before);return}
    closeDialog();render();toast('Lagret');
  };
}
function remove(col,id){
  if(!confirm('Slette dette permanent?'))return;
  const r=db[col].find(x=>x.id===id);if(!r)return;
  if(col==='readlogs'){const b=db.books.find(x=>x.id===r.book);if(b)b.read=Math.max(0,num(b.read)-num(r.pages))}
  db[col]=db[col].filter(x=>x.id!==id);
  if(col==='workouts')db.sets=db.sets.filter(s=>s.workout!==id);
  if(col==='books')db.readlogs=db.readlogs.filter(s=>s.book!==id);
  if(col==='courses')['sessions','assignments','lectures','notes','grades'].forEach(c=>db[c].forEach(x=>{if(x.course===id)x.course=''}));
  save();closeDialog();render();
}
const addBtn=(col,text)=>`<button class="small" data-a="add" data-c="${col}">+ ${text}</button>`;
const section=(title,col,btn,body)=>`<div class="head"><h2>${title}</h2>${col?addBtn(col,btn):''}</div>${body}`;
function item(col,r,title,meta,extra='',check=false){
  return `<div class="card"><div class="row">${check?`<button class="check ${r.done?'on':''}" data-a="toggle" data-c="${col}" data-id="${esc(r.id)}" aria-label="Marker fullført">${r.done?'✓':''}</button>`:''}<div class="grow"><h3>${esc(title)}</h3><div class="muted">${esc(meta)}</div></div><button class="small" data-a="edit" data-c="${col}" data-id="${esc(r.id)}">Rediger</button></div>${extra}</div>`;
}
const list=(arr,fn,msg)=>arr.length?arr.map(fn).join(''):empty(msg);
