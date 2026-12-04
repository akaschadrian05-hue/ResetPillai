'use strict';
const NAV=[['home','◉','Oversikt'],['habits','✓','Vaner'],['plan','☰','Plan'],['study','✎','Studier'],['train','▲','Trening'],['more','⋯','Mer']];
let lastRoute;
function render(){
  const [r,sub]=location.hash.slice(1).split('/'),route=V[r]?r:'home',el=document.getElementById('view');
  try{el.innerHTML=V[route](sub)}catch(e){console.error(e);el.innerHTML='<h1>Noe gikk galt</h1><p>Dataene dine er ikke slettet. <a href="#data" style="color:var(--hi)">Åpne Data</a> og eksporter en kopi.</p>';if(route==='data')el.innerHTML+='<button data-a="export">Eksporter JSON</button>'}
  const tab=NAV.some(n=>n[0]===route)?route:'more';
  document.getElementById('nav').innerHTML=NAV.map(([k,i,l])=>`<a href="#${k}" class="${k===tab?'on':''}"><b aria-hidden="true">${i}</b>${l}</a>`).join('');
  if(route!==lastRoute){lastRoute=route;scrollTo(0,0);el.classList.remove('in');void el.offsetWidth;el.classList.add('in')}
}
async function download(name,text){
  const file=new File([text],name,{type:'application/json'});
  // The iOS share sheet is the reliable way to save a file from a home-screen app.
  if(/iPhone|iPad/.test(navigator.userAgent)&&navigator.canShare?.({files:[file]})){try{await navigator.share({files:[file]});return true}catch(e){return false}}
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);return true;
}
function replaceAll(next){
  try{const old=localStorage.getItem(KEY);if(old)localStorage.setItem(KEY+'.before',old)}
  catch(e){if(!confirm('Det er ikke plass til en angrekopi. Fortsette likevel?'))return false}
  const prev=db,err=loadError;db=next;loadError=null;
  if(!save()){db=prev;loadError=err;return false}
  render();return true;
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-a]');if(!b)return;
  const {a,c,id,d,k,l,...preset}=b.dataset;
  if(a==='copy'){const t=document.getElementById('mycode');try{await navigator.clipboard.writeText(t.value);toast('Kopiert')}catch(err){t.select();toast('Marker og kopier teksten.')}}
  if(a==='myname'){const v=prompt('Navnet de andre ser',db.settings.myName||'');if(v!==null){db.settings.myName=v.trim().slice(0,30);save();render()}}
  if(a==='addfriend'){const f=readCode(document.getElementById('theircode').value);if(!f)return toast('Koden kunne ikke leses.');if(f.n===myScore().n)return toast('Navnet er likt ditt. Be den andre velge et annet.');const o=friends().filter(x=>x.n!==f.n);if(o.length>=2)return toast('Tavlen har plass til to andre. Fjern en først.');db.settings.friends=[...o,f];save();render();toast('Oppdatert')}
  if(a==='unfriend'&&confirm('Fjerne fra tavlen?')){db.settings.friends=friends().filter(x=>x.n!==id);save();render()}
  if(a==='add')edit(c,null,preset);
  if(a==='edit')edit(c,id);
  if(a==='close')closeDialog();
  if(a==='del')remove(c,id);
  if(a==='toggle'){const r=db[c].find(x=>x.id===id);r.done=!r.done;save();render()}
  if(a==='habit'){const h=db.habits.find(x=>x.id===id);if(logHabit(h,today()))render()}
  if(a==='day'){const h=db.habits.find(x=>x.id===id);if(logHabit(h,d)){render();history(id,monthStart(d))}}
  if(a==='history')history(id);
  if(a==='month')history(id,d);
  if(a==='carry'){db.tasks.forEach(t=>{if(!t.done&&t.date<today())t.date=today()});save();render()}
  if(a==='setting'||a==='textsetting'){const v=prompt(l,db.settings[k]||'');if(v===null)return;if(a==='setting'){const n=Number(v.replace(/\s/g,'').replace(',','.'));if(!isFinite(n)||n<0)return toast('Skriv et tall, 0 eller høyere.');db.settings[k]=n}else db.settings[k]=v.trim();save();render()}
  if(a==='export'){const ok=await download(`detox-backup-${today()}.json`,JSON.stringify(db,null,2));if(ok&&!loadError){db.settings.lastBackup=today();save();render()}}
  if(a==='raw')download('detox-radata.json',localStorage.getItem(KEY)||'');
  if(a==='wipe'&&confirm('Slette ALLE data? Eksporter gjerne først.')&&confirm('Helt sikker?')){const s=seed();COLLECTIONS.forEach(x=>s[x]=[]);if(replaceAll(s))toast('Alt er slettet')}
  if(a==='undo'&&confirm('Gjenopprette dataene fra før siste import eller sletting?')){try{if(replaceAll(validate(JSON.parse(localStorage.getItem(KEY+'.before')))))toast('Gjenopprettet')}catch(err){toast('Kunne ikke gjenopprette.')}}
});
document.addEventListener('change',async e=>{
  if(e.target.id==='month'&&e.target.value){financeMonth=e.target.value;render()}
  if(e.target.id==='exsel')location.hash='train/'+encodeURIComponent(e.target.value);
  if(e.target.id==='import'){
    const f=e.target.files[0];if(!f)return;
    try{const next=validate(JSON.parse(await f.text()));if(confirm('Erstatte alle data med innholdet i filen?')&&replaceAll(next))toast('Sikkerhetskopien er gjenopprettet')}
    catch(err){toast('Import avbrutt: '+(err instanceof SyntaxError?'filen er ikke gyldig JSON.':err.message))}
    e.target.value='';
  }
});
addEventListener('hashchange',()=>{closeDialog();render()});
addEventListener('storage',e=>{if(e.key===KEY){loadError=null;load();render()}});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!document.getElementById('dlg').open)render()});
load();render();
navigator.storage?.persist?.().catch(()=>{});
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(e=>console.warn('Offline ikke tilgjengelig',e));
