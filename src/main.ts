import './style.css'
import { isSupabaseConfigured, setSessionPersistence, supabase } from './lib/supabase'
import type { User } from '@supabase/supabase-js'

type Entry = {id:string;title:string;teaser?:string;body:string;image_path?:string|null;priority?:number;expires_at?:string|null;social_publish?:boolean;social_publish_state?:string;social_publish_error?:string|null;status:'draft'|'published';published_at:string|null;created_at:string}
const root=document.querySelector<HTMLDivElement>('#app')!
const bucket='mitteilungen-bilder'
const metaOwnerId='a5cb2201-1c57-437b-8f8d-16512962d1c3'
let user:User|null=null
let kind:'news'|'notice'|'mangel'='news'
let editing:string|null=null
function esc(v:unknown){return String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))}
function date(v:string|null|undefined){return v?new Intl.DateTimeFormat('de-DE',{dateStyle:'medium'}).format(new Date(v)):''}
function img(path:string|null|undefined){return path&&supabase?supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl:''}
function say(t:string){const e=root.querySelector<HTMLElement>('#msg');if(e)e.textContent=t}
function frame(html:string,title='Heimburg Mitteilungen'){root.innerHTML='<main class="app"><header><a class="brand" href="./"><b>H</b><span><strong>Heimburg</strong><small>Mitteilungen</small></span></a><span class="internal">Internes Redaktionswerkzeug</span><button class="btn secondary install-app" id="installApp" type="button">App installieren</button></header>'+html+'<footer>Heimburg Mitteilungen</footer></main>';document.title=title}
function welcome(){frame('<section class="welcome"><p class="eyebrow">INTERNES REDAKTIONSSYSTEM</p><h1>Mitteilungen für Heimburg</h1><p>Hier verwalten berechtigte Personen aktuelle Meldungen und wichtige Hinweise für die Homepage.</p><a class="btn" href="./admin/">Zum Redaktionsbereich</a><p class="muted small">Der Link wird nur an Personen weitergegeben, die mitarbeiten dürfen.</p></section>')}
function auth(signup=false){
 frame('<section class="auth"><div class="card"><b class="mark">H</b><p class="eyebrow">INTERNER ZUGANG</p><h1>'+(signup?'Konto erstellen':'Willkommen zurück')+'</h1><p>'+(signup?'Erstelle deinen persönlichen Zugang. Er muss anschließend freigeschaltet werden.':'Melde dich an, um Mitteilungen zu verwalten.')+'</p><form id="auth"><label>E-Mail-Adresse<input name="email" type="email" autocomplete="username" required></label><label>Passwort<input name="password" type="password" minlength="8" autocomplete="'+(signup?'new-password':'current-password')+'" required></label>'+(signup?'':'<label class="remember"><input id="remember" type="checkbox" checked> Angemeldet bleiben</label>')+'<button class="btn">'+(signup?'Registrieren':'Anmelden')+'</button><p id="authmsg" class="error"></p></form><p class="small">'+(signup?'Schon registriert? <a href="./admin/">Anmelden</a>':'Noch kein Zugang? <a href="./admin/?register=1">Konto erstellen</a>')+'</p></div></section>')
 root.querySelector<HTMLFormElement>('#auth')!.onsubmit=async e=>{e.preventDefault();if(!supabase)return;const d=new FormData(e.currentTarget as HTMLFormElement);const email=String(d.get('email')).trim(),password=String(d.get('password'));const out=root.querySelector<HTMLElement>('#authmsg')!;out.textContent='Einen Moment …';if(signup){const r=await supabase.auth.signUp({email,password,options:{emailRedirectTo:'https://appfabrik.github.io/heimburg-mitteilungen/admin/'}});out.textContent=r.error?'Registrierung nicht möglich: '+r.error.message:'Konto erstellt. Falls eine E-Mail-Bestätigung angefordert wird, bestätige bitte den Link aus deinem Postfach. Danach kannst du dich anmelden.';return}setSessionPersistence(root.querySelector<HTMLInputElement>('#remember')?.checked ?? true);const r=await supabase.auth.signInWithPassword({email,password});if(r.error){out.textContent='Anmeldung nicht möglich. Bitte Zugangsdaten prüfen.';return}await admin()}
}
async function permitted(u:User){const r=await supabase!.from('admin_users').select('user_id').eq('user_id',u.id).maybeSingle();return !!r.data&&!r.error}
async function admin(){
 if(!supabase){welcome();return}
 const s=await supabase.auth.getSession();if(!s.data.session){auth(new URLSearchParams(location.search).has('register'));return}
 user=s.data.session.user
 if(!await permitted(user)){frame('<section class="auth"><div class="card"><h1>Zugang wird freigeschaltet</h1><p>Dein Konto wurde angelegt. Bitte lass es von der Projektverwaltung freischalten.</p><button id="logout" class="btn secondary">Abmelden</button></div></section>');root.querySelector('#logout')!.addEventListener('click',async()=>{await supabase!.auth.signOut();auth()});return}
 await load()
}
async function load(){
 const hints=await loadPublicHints();
 for(const h of hints){const source_key=await hintKey(h);const category=h.kategorie||'Mängelmeldung';const description=h.beschreibung||'';const publication_body='Liebe Heimburgerinnen und Heimburger,\\n\\nwir möchten euch über eine Meldung aus dem Mängelmelder informieren.\\n\\n'+description+(h.ort?'\\n\\n📍 '+h.ort:'')+'\\n\\nWir bleiben dran!\\n\\nEuer Ortschaftsrat';await supabase!.from('mangelmeldung_redaktion').upsert({source_key,original_category:category,original_location:h.ort||'',original_description:description,publication_title:'Hinweis aus dem Mängelmelder: '+category,publication_teaser:description.slice(0,260),publication_body},{onConflict:'source_key',ignoreDuplicates:true})}
 const [n,h,m]=await Promise.all([supabase!.from('news_posts').select('*').order('created_at',{ascending:false}),supabase!.from('important_notices').select('*').order('created_at',{ascending:false}),supabase!.from('mangelmeldung_redaktion').select('*').order('created_at',{ascending:false})]);
 if(n.error||h.error||m.error){frame('<p class="error">Inhalte konnten nicht geladen werden. Bitte Verbindung prüfen.</p>');return}
 const noticeById=new Map(((h.data||[]) as any[]).map(item=>[item.id,item]));const mangelRows=((m.data||[]) as any[]).map(item=>({...item,portal_notice:item.portal_notice_id?noticeById.get(item.portal_notice_id):null}));dashboard((n.data||[]) as Entry[],(h.data||[]) as Entry[],mangelRows)
}
async function hintKey(h:PublicHint){const raw=[h.kategorie||'',h.ort||'',h.beschreibung||''].join('|').trim();const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('')}
function dashboard(news:Entry[],notices:Entry[],mangel:any[]=[]){
 const rows=kind==='news'?news:kind==='notice'?notices.filter(x=>!(x as any).source_mangel_id):mangel;
 const items=kind==='mangel'?rows.map(x=>'<article class="entry"><div><span class="status '+esc(x.status)+'">'+esc(mangelStatusLabel(x.status))+'</span><span class="muted small">Mängelmelder · '+esc(x.original_category)+' · '+esc(x.original_location)+'</span><h3>'+esc(x.publication_title||('Hinweis aus dem Mängelmelder: '+(x.original_category||'')))+'</h3><p>'+esc(x.original_description)+'</p><span class="muted small">'+(x.portal_notice_id?'Im Mitteilungsportal unter „Wichtige Hinweise“ veröffentlicht':'Nur intern · noch nicht veröffentlicht')+'</span>'+(x.portal_notice?.social_publish?'<span class="muted small">Social Media: '+esc(x.portal_notice.social_publish_state==='published'?'Facebook und Instagram veröffentlicht':x.portal_notice.social_publish_state==='partial'?'Teilweise veröffentlicht':x.portal_notice.social_publish_state==='pending'?'Veröffentlichung läuft':x.portal_notice.social_publish_state==='failed'?'Veröffentlichung fehlgeschlagen':'angefordert')+(x.portal_notice.social_publish_error?' · '+esc(x.portal_notice.social_publish_error):'')+'</span>':'')+'</div><div class="actions"><button data-mangel-edit="'+x.id+'" class="btn secondary smallbtn">Bearbeiten / veröffentlichen</button></div></article>').join(''):rows.map(x=>'<article class="entry"><div><span class="status '+x.status+'">'+(x.status==='published'?'Veröffentlicht':'Entwurf')+'</span><span class="muted small">'+(kind==='news'?'':'Priorität '+x.priority+' · '+(x.expires_at?'bis '+date(x.expires_at):'ohne Ablaufdatum'))+'</span><h3>'+esc(x.title)+'</h3><p>'+esc(kind==='news'?x.teaser:x.body)+'</p>'+(x.social_publish?'<span class="muted small">Social Media: '+esc(x.social_publish_state||'angefordert')+(x.social_publish_error?' · '+esc(x.social_publish_error):'')+'</span>':'')+'</div><div class="actions"><button data-edit="'+x.id+'" class="btn secondary smallbtn">Bearbeiten</button><button data-toggle="'+x.id+'" data-status="'+x.status+'" class="btn smallbtn">'+(x.status==='published'?'Zurückziehen':'Veröffentlichen')+'</button><button data-delete="'+x.id+'" class="btn danger smallbtn">Löschen</button></div></article>').join('')
 frame('<section class="dashhead"><div><p class="eyebrow">REDAKTIONSBEREICH</p><h1>Guten Tag!</h1><p>Angemeldet als <b>'+esc(user?.email)+'</b>. Alle freigeschalteten Personen haben dieselben Rechte.</p></div><div class="head-actions">'+(user?.id===metaOwnerId?'<span id="metaStatus" class="muted small">Meta-Status wird geprüft …</span><button id="metaConnect" class="btn secondary" disabled>Meta-Status wird geprüft …</button>':'')+'<span id="pushStatus" class="muted small">Push-Status wird geprüft …</span><button id="pushEnable" class="btn secondary" type="button" hidden>Push aktivieren</button><button id="logout" class="btn secondary">Abmelden</button></div></section><p id="msg" class="error"></p><nav class="tabs"><button data-kind="news" class="'+(kind==='news'?'active':'')+'">Aktuelle Meldungen ('+news.length+')</button><button data-kind="notice" class="'+(kind==='notice'?'active':'')+'">Wichtige Hinweise ('+notices.length+')</button><button data-kind="mangel" class="'+(kind==='mangel'?'active':'')+'">Mängelmeldungen ('+mangel.length+')</button></nav><section class="workspace"><div><div class="sectionhead"><h2>'+(kind==='news'?'Aktuelle Meldungen':kind==='notice'?'Wichtige Hinweise':'Mängelmeldungen')+'</h2><button id="new" class="btn">+ Neu erstellen</button></div><div class="entries">'+(items||'<div class="empty">Noch keine Einträge vorhanden.</div>')+'</div></div><aside id="editor" class="editor"><h2>Inhalt verwalten</h2><p>Neuen Eintrag erstellen oder einen bestehenden Eintrag bearbeiten.</p></aside></section>','Redaktion · Heimburg')
 root.querySelector('#logout')!.addEventListener('click',async()=>{await supabase!.auth.signOut();user=null;auth()})
  const metaButton=root.querySelector<HTMLButtonElement>('#metaConnect');
 if(metaButton){
  const statusLabel=root.querySelector<HTMLElement>('#metaStatus');
  void (async()=>{
   const session=await supabase!.auth.getSession();
   const response=await fetch('https://tmuabemtagsmskznuchp.supabase.co/functions/v1/meta-oauth/status',{headers:{Authorization:'Bearer '+session.data.session?.access_token,apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}});
   const data=await response.json();
   if(!response.ok||!data.success)throw new Error(data.error||'Status konnte nicht geladen werden.');
   const facebook=data.facebook,instagram=data.instagram;
   if(facebook?.connected&&instagram?.connected){
    statusLabel!.textContent='Facebook verbunden · Instagram '+String(instagram.account_name||'verbunden')+' verbunden';
    metaButton.textContent='Verbunden';
    metaButton.disabled=true;
   }else{
    statusLabel!.textContent='Meta-Verbindung noch nicht vollständig eingerichtet.';
    metaButton.textContent='Mit Meta verbinden';
    metaButton.disabled=false;
   }
   metaButton.dataset.defaultLabel=metaButton.textContent;
  })().catch(error=>{
   if(statusLabel)statusLabel.textContent='Meta-Status konnte nicht geprüft werden.';
   metaButton.textContent='Meta-Status prüfen';
   metaButton.dataset.defaultLabel=metaButton.textContent;
   metaButton.disabled=false;
   console.error('Meta-Verbindungsstatus:',error);
  });
  metaButton.addEventListener('click',async()=>{
   metaButton.disabled=true;metaButton.textContent='Verbindung wird vorbereitet …';
   const session=await supabase!.auth.getSession();
   const response=await fetch('https://tmuabemtagsmskznuchp.supabase.co/functions/v1/meta-oauth/start',{headers:{Authorization:'Bearer '+session.data.session?.access_token,apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}});
   const data=await response.json();
   if(!response.ok||!data.url){say(data.error||'Meta-Verbindung konnte nicht gestartet werden.');metaButton.disabled=false;metaButton.textContent=metaButton.dataset.defaultLabel||'Mit Meta verbinden';return}
   window.location.assign(data.url);
  });
 }
 void setupPushUi();
 root.querySelectorAll<HTMLButtonElement>('[data-kind]').forEach(b=>b.onclick=()=>{kind=b.dataset.kind as 'news'|'notice'|'mangel';dashboard(news,notices,mangel)})
 root.querySelector('#new')!.addEventListener('click',()=>kind==='mangel'?say('Die Meldungen werden direkt aus dem bestehenden Mängelmelder-Feed übernommen.'):edit(null)); root.querySelectorAll<HTMLButtonElement>('[data-mangel-edit]').forEach(b=>b.onclick=()=>void editMangel(mangel.find(x=>x.id===b.dataset.mangelEdit)))
 if(kind!=='mangel')rows.forEach(x=>{root.querySelector('[data-edit="'+x.id+'"]')?.addEventListener('click',()=>edit(x));root.querySelector('[data-delete="'+x.id+'"]')?.addEventListener('click',async()=>{if(!confirm('Eintrag endgültig löschen?'))return;const r=await supabase!.from(kind==='news'?'news_posts':'important_notices').delete().eq('id',x.id);if(r.error)say(r.error.message);else await load()});root.querySelector('[data-toggle="'+x.id+'"]')?.addEventListener('click',async()=>{if(x.status!=='published'){edit(x);return}if(!confirm('Beitrag aus dem Mitteilungsportal zurückziehen? Bereits veröffentlichte Social-Media-Beiträge bleiben dort bestehen.'))return;const r=await supabase!.from(kind==='news'?'news_posts':'important_notices').update({status:'draft',published_at:null}).eq('id',x.id);if(r.error)say(r.error.message);else await load()})})
}

function makeWhatsappText(kind:'news'|'notice',title:string,body:string){
 const greeting='Liebe Heimburgerinnen und Heimburger,';
 const signature='Euer Heimburger Ortschaftsrat';
 let content=body.trim()
  .replace(/https?:\/\/(?:www\.)?heimburg\.jimdo\.com\/?/gi,'')
  .replace(/Weitere Informationen:?\s*$/gim,'')
  .replace(/(?:Liebe Heimburgerinnen und Heimburger,\s*)$/i,'')
  .replace(/(?:Wir bleiben dran!?[\s.!]*)$/i,'')
  .replace(/(?:Euer(?:\s+Heimburger)?\s+Ortschaftsrat)\s*$/i,'')
  .trim();
 content=content.replace(/\n{3,}/g,'\n\n');
 const heading=kind==='notice'?'⚠️ *Wichtiger Hinweis*':'📢 *Aktuelle Meldung*';
 const closing=kind==='notice'?'\n\nWir bleiben dran\n\n'+signature:'\n\n'+signature;
 return heading+'\n\n'+(title.trim()?'*'+title.trim()+'*\n\n':'')+greeting+'\n\n'+content+closing;
}
async function publishMeta(table:'news_posts'|'important_notices',id:string):Promise<any>{
 const session=await supabase!.auth.getSession();
 const response=await fetch('https://tmuabemtagsmskznuchp.supabase.co/functions/v1/meta-publish',{method:'POST',headers:{Authorization:'Bearer '+session.data.session?.access_token,apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,'Content-Type':'application/json'},body:JSON.stringify({table,id})});
 const data=await response.json().catch(()=>({error:'Meta-Antwort konnte nicht gelesen werden.'}));
 return response.ok?data:{...data,success:false};
}
function decodeVapidKey(value:string){const padding='='.repeat((4-value.length%4)%4);const raw=atob((value+padding).replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
async function setupPushUi(){
 const label=root.querySelector<HTMLElement>('#pushStatus');
 const button=root.querySelector<HTMLButtonElement>('#pushEnable');
 if(!label||!button)return;
 if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)){
  label.textContent='Push auf diesem Gerät nicht verfügbar';
  button.hidden=true;
  return;
 }
 const configure=async(requestPermission:boolean)=>{
  button.disabled=true;
  button.hidden=false;
  button.textContent='Push wird eingerichtet …';
  try{
   let permission=Notification.permission;
   if(permission!=='granted'&&requestPermission)permission=await Notification.requestPermission();
   if(permission!=='granted'){
    if(permission==='denied'){
     label.textContent='Push im Browser oder auf dem Gerät blockiert';
     button.hidden=true;
    }else{
     label.textContent='Push-Benachrichtigungen noch nicht aktiviert';
     button.hidden=false;
     button.textContent='Push aktivieren';
     button.disabled=false;
    }
    return;
   }
   const session=await supabase!.auth.getSession();
   const token=session.data.session?.access_token;
   if(!token)throw new Error('Sitzung abgelaufen. Bitte erneut anmelden.');
   const headers={Authorization:'Bearer '+token,apikey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY};
   const keyResponse=await fetch('https://tmuabemtagsmskznuchp.supabase.co/functions/v1/redaktionsdienst/push-key',{headers});
   const keyData=await keyResponse.json().catch(()=>({error:'Push-Schlüssel-Antwort ist ungültig.'}));
   if(!keyResponse.ok||!keyData.publicKey)throw new Error(keyData.error||'Push-Schlüssel konnte nicht geladen werden.');
   const registration=await navigator.serviceWorker.ready;
   let subscription=await registration.pushManager.getSubscription();
   if(!subscription){
    subscription=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeVapidKey(keyData.publicKey)});
   }
   const saved=await fetch('https://tmuabemtagsmskznuchp.supabase.co/functions/v1/redaktionsdienst/subscribe',{
    method:'POST',
    headers:{...headers,'Content-Type':'application/json'},
    body:JSON.stringify(subscription.toJSON())
   });
   const savedData=await saved.json().catch(()=>({error:'Speichern des Push-Abonnements fehlgeschlagen.'}));
   if(!saved.ok||!savedData.success)throw new Error(savedData.error||'Push-Abonnement konnte nicht gespeichert werden.');
   label.textContent='Push-Benachrichtigungen aktiv · bleibt auf diesem Gerät gespeichert';
   button.hidden=true;
   button.disabled=false;
  }catch(error){
   label.textContent=error instanceof Error?error.message:'Push konnte nicht aktiviert werden.';
   button.hidden=false;
   button.disabled=false;
   button.textContent=Notification.permission==='granted'?'Push erneut einrichten':'Push aktivieren';
   console.error('Push-Einrichtung:',error);
  }
 };
 if(Notification.permission==='granted'){
  button.hidden=true;
  await configure(false);
 }else if(Notification.permission==='denied'){
  label.textContent='Push im Browser oder auf dem Gerät blockiert';
  button.hidden=true;
 }else{
  label.textContent='Push-Benachrichtigungen noch nicht aktiviert';
  button.hidden=false;
  button.disabled=false;
  button.textContent='Push aktivieren';
  button.onclick=()=>void configure(true);
 }
}

function mangelStatusLabel(status:string){return status==='erledigt'?'Erledigt':status==='weitergeleitet'?'Weitergeleitet / in Bearbeitung':'Eingegangen'}
async function editMangel(x:any){
 const aside=root.querySelector<HTMLElement>('#editor')!;
 const defaultBody='Liebe Heimburgerinnen und Heimburger,\n\nwir möchten euch über eine Meldung aus dem Mängelmelder informieren.\n\n'+(x.original_description||'')+(x.original_location?'\n\n📍 '+x.original_location:'')+'\n\nWir bleiben dran!\n\nEuer Ortschaftsrat';
 aside.innerHTML='<h2>Mängelmeldung bearbeiten</h2><div class="source-box"><b>Ursprüngliche Meldung (bleibt unverändert)</b><p>'+esc(x.original_category)+' · '+esc(x.original_location)+'</p><p>'+esc(x.original_description)+'</p></div><form id="mform"><h3>Beitrag für „Wichtige Hinweise“</h3><label>Überschrift<input name="title" maxlength="160" required value="'+esc(x.publication_title||('Hinweis aus dem Mängelmelder: '+(x.original_category||'')))+'"></label><label>Veröffentlichungstext<textarea name="publication_body" rows="8" required>'+esc(x.publication_body||defaultBody)+'</textarea></label><label>Bild (optional, JPG, PNG, WebP)<input id="mangelPhoto" type="file" accept="image/jpeg,image/png,image/webp"></label><div class="actions"><button type="button" id="mangelDraft" class="btn secondary">Entwurf speichern</button><button type="button" id="mangelWhatsapp" class="btn secondary">WhatsApp-Text kopieren</button></div><label class="switch-row"><span>Zusätzlich auf Facebook und Instagram veröffentlichen</span><span class="switch"><input id="socialPublishMangel" type="checkbox" '+(x.social_publish?'checked':'')+'><span class="switch-track"></span></span></label><p class="muted small">Ausgeschaltet: nur Mitteilungsportal. Eingeschaltet: Mitteilungsportal, Facebook und Instagram. Das ausgewählte Bild wird mitveröffentlicht.</p><button type="submit" class="btn">Veröffentlichen</button><hr><h3>Interner Bearbeitungsstand</h3><label>Bearbeitungsstand<select name="status"><option value="eingegangen">Eingegangen</option><option value="weitergeleitet">Weitergeleitet / in Bearbeitung</option><option value="erledigt">Erledigt</option></select></label><label>Interne Bearbeitungsnotiz<textarea name="body" rows="4" placeholder="Bisherige Schritte und Bearbeitungsstand …">'+esc(x.body||'')+'</textarea></label><button type="button" id="mangelStatusSave" class="btn secondary">Bearbeitungsstand speichern</button></form><p id="editmsg" class="error"></p>';
 aside.querySelector<HTMLSelectElement>('[name=status]')!.value=x.status||'eingegangen';
 const form=aside.querySelector<HTMLFormElement>('#mform')!;
 const message=aside.querySelector<HTMLElement>('#editmsg')!;
 const upload=async()=>{let path=x.image_path||null;const file=aside.querySelector<HTMLInputElement>('#mangelPhoto')?.files?.[0];if(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024)throw new Error('Bitte JPG, PNG oder WebP bis maximal 10 MB auswählen.');const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const next=crypto.randomUUID()+'.'+ext;const up=await supabase!.storage.from(bucket).upload(next,file,{contentType:file.type});if(up.error)throw new Error('Bild-Upload fehlgeschlagen: '+up.error.message);path=next}return path};
 const saveDraft=async()=>{if(!form.reportValidity())return;message.textContent='Entwurf wird gespeichert …';try{const path=await upload();const d=new FormData(form);const r=await supabase!.from('mangelmeldung_redaktion').update({publication_title:String(d.get('title')).trim(),publication_body:String(d.get('publication_body')).trim(),publication_teaser:String(d.get('publication_body')).trim().slice(0,260),image_path:path,social_publish:aside.querySelector<HTMLInputElement>('#socialPublishMangel')?.checked??false,updated_at:new Date().toISOString()}).eq('id',x.id);if(r.error)throw new Error(r.error.message);await load();say('Der Mängelmelder-Beitrag wurde als interner Entwurf gespeichert.')}catch(error){message.textContent=error instanceof Error?error.message:'Speichern fehlgeschlagen.'}};
 const publish=async()=>{if(!form.reportValidity())return;message.textContent='Veröffentlichung wird vorbereitet …';try{const path=await upload();const social=aside.querySelector<HTMLInputElement>('#socialPublishMangel')?.checked??false;if(social&&!path)throw new Error('Für die gemeinsame Veröffentlichung auf Facebook und Instagram muss ein Bild hinzugefügt werden.');const d=new FormData(form);const noticePayload={title:String(d.get('title')).trim(),body:String(d.get('publication_body')).trim(),image_path:path,priority:2,expires_at:null,status:'published',published_at:new Date().toISOString(),created_by:user?.id,social_publish:social,source_mangel_id:x.id};let noticeId=x.portal_notice_id as string|null;if(noticeId){const updated=await supabase!.from('important_notices').update(noticePayload).eq('id',noticeId).select('id').single();if(updated.error)throw new Error(updated.error.message);noticeId=updated.data.id}else{const existing=await supabase!.from('important_notices').select('id').eq('source_mangel_id',x.id).maybeSingle();if(existing.error)throw new Error(existing.error.message);if(existing.data){noticeId=existing.data.id;const updated=await supabase!.from('important_notices').update(noticePayload).eq('id',noticeId).select('id').single();if(updated.error)throw new Error(updated.error.message)}else{const inserted=await supabase!.from('important_notices').insert(noticePayload).select('id').single();if(inserted.error)throw new Error(inserted.error.message);noticeId=inserted.data.id}}const saved=await supabase!.from('mangelmeldung_redaktion').update({publication_title:noticePayload.title,publication_body:noticePayload.body,publication_teaser:noticePayload.body.slice(0,260),image_path:path,social_publish:social,portal_notice_id:noticeId,updated_at:new Date().toISOString()}).eq('id',x.id);if(saved.error)throw new Error(saved.error.message);let socialMessage='';if(social){const result=await publishMeta('important_notices',noticeId!);socialMessage=result.success?' Facebook und Instagram wurden ebenfalls veröffentlicht.':' Social Media: '+(result.error||result.message||'Veröffentlichung prüfen.')}await load();say('Die Meldung wurde unter „Wichtige Hinweise“ veröffentlicht.'+socialMessage)}catch(error){message.textContent=error instanceof Error?error.message:'Veröffentlichung fehlgeschlagen.'}};
 aside.querySelector('#mangelDraft')!.addEventListener('click',()=>void saveDraft());
 aside.querySelector('#mangelWhatsapp')!.addEventListener('click',async()=>{const d=new FormData(form);const text=makeWhatsappText('notice',String(d.get('title')||''),String(d.get('publication_body')||''));try{await navigator.clipboard.writeText(text);message.textContent='WhatsApp-Text wurde kopiert.'}catch{message.textContent='Kopieren nicht möglich. Bitte den Text markieren und kopieren.'}});
 form.onsubmit=e=>{e.preventDefault();void publish()};
 aside.querySelector('#mangelStatusSave')!.addEventListener('click',async()=>{const d=new FormData(form);const r=await supabase!.from('mangelmeldung_redaktion').update({status:String(d.get('status')),body:String(d.get('body')||'').trim(),updated_at:new Date().toISOString()}).eq('id',x.id);if(r.error){message.textContent=r.error.message;return}await load();say('Bearbeitungsstand gespeichert.')});
}
function edit(x:Entry|null){
 editing=x?.id||null
 const news=kind==='news'
 const aside=root.querySelector<HTMLElement>('#editor')!
 aside.innerHTML='<h2>'+(news?'Aktuelle Meldung':'Wichtiger Hinweis')+'</h2><form id="entryform"><label>Überschrift<input name="title" maxlength="160" required value="'+esc(x?.title)+'"></label>'+(news?'<label>Kurzer Anreißer<textarea name="teaser" maxlength="280" rows="2">'+esc(x?.teaser)+'</textarea></label>':'')+'<label>Vollständiger Text<textarea name="body" rows="7" required>'+esc(x?.body??(news?'Liebe Heimburgerinnen und Heimburger,\n\nin Heimburg gibt es Neues zu berichten! Wir möchten euch auf dem Laufenden halten und euch über aktuelle Entwicklungen, Ereignisse und Neuigkeiten aus unserem Ort informieren.\n\n[Hier folgt die eigentliche Meldung.]\n\nEuer Ortschaftsrat':'Liebe Heimburgerinnen und Heimburger,\n\nwir möchten euch über eine wichtige Angelegenheit informieren, die unseren Ort betrifft. Uns ist es wichtig, dass ihr gut informiert seid und wisst, was gerade los ist.\n\n[Hier folgt die eigentliche Meldung.]\n\nWir bleiben dran!\n\nEuer Ortschaftsrat'))+'</textarea></label><label>Bild (optional, JPG, PNG, WebP)<input id="photo" type="file" accept="image/jpeg,image/png,image/webp"></label><label class="remember"><input id="remove" type="checkbox"> Vorhandenes Bild entfernen</label>'+(news?'':'<label>Priorität<select name="priority"><option value="1" '+(x?.priority===1?'selected':'')+'>Hoch</option><option value="2" '+(!x||x.priority===2?'selected':'')+'>Normal</option><option value="3" '+(x?.priority===3?'selected':'')+'>Niedrig</option></select></label><label>Gültig bis (optional)<input name="expires" type="date" value="'+esc(x?.expires_at)+'"></label>')+'<div class="actions"><button type="button" id="draft" class="btn secondary">Entwurf speichern</button><button type="button" id="copyWhatsapp" class="btn secondary">WhatsApp-Text kopieren</button></div><label class="switch-row"><span>Zusätzlich auf Facebook und Instagram veröffentlichen</span><span class="switch"><input id="socialPublish" type="checkbox" '+(x?.social_publish?'checked':'')+'><span class="switch-track"></span></span></label><p class="muted small">Ausgeschaltet: nur Mitteilungsportal. Eingeschaltet: Mitteilungsportal, Facebook und Instagram. Das ausgewählte Bild wird mitveröffentlicht.</p><button class="btn">Veröffentlichen</button><p id="editmsg" class="error"></p></form>'
 const form=aside.querySelector<HTMLFormElement>('#entryform')!
 const save=async(publish:boolean)=>{if(!form.reportValidity())return;const d=new FormData(form);const out=aside.querySelector<HTMLElement>('#editmsg')!;out.textContent='Speichert …';let path=(x as Entry&{image_path?:string|null}|null)?.image_path||null;const oldPath=path;const removeOld=aside.querySelector<HTMLInputElement>('#remove')?.checked??false;if(removeOld)path=null;const file=aside.querySelector<HTMLInputElement>('#photo')?.files?.[0];if(file){if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>10*1024*1024){out.textContent='Bitte JPG, PNG oder WebP bis maximal 10 MB auswählen.';return}const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';const next=crypto.randomUUID()+'.'+ext;const up=await supabase!.storage.from(bucket).upload(next,file,{contentType:file.type});if(up.error){out.textContent='Bild-Upload fehlgeschlagen: '+up.error.message;return}path=next}
 const social=aside.querySelector<HTMLInputElement>('#socialPublish')?.checked??false;if(publish&&social&&!path){out.textContent='Für die gemeinsame Veröffentlichung auf Facebook und Instagram muss ein Bild hinzugefügt werden.';return}const common={title:String(d.get('title')).trim(),body:String(d.get('body')).trim(),status:publish?'published':'draft',published_at:publish?new Date().toISOString():null,created_by:user?.id,social_publish:social}
 const payload=news?{...common,teaser:String(d.get('teaser')||'').trim(),image_path:path}:{...common,image_path:path,priority:Number(d.get('priority')||2),expires_at:String(d.get('expires')||'')||null}
 const table=news?'news_posts':'important_notices';const r=editing?await supabase!.from(table).update(payload).eq('id',editing).select('id').single():await supabase!.from(table).insert(payload).select('id').single()
 if(r.error){out.textContent='Speichern fehlgeschlagen: '+r.error.message;return}if(oldPath&&(removeOld||path!==oldPath))await supabase!.storage.from(bucket).remove([oldPath]);let socialMessage='';if(publish&&social){const result=await publishMeta(table,r.data.id);socialMessage=result.success?' Facebook und Instagram wurden ebenfalls veröffentlicht.':' Social Media: '+(result.error||result.message||'Veröffentlichung prüfen.')}await load();if(socialMessage)say('Beitrag im Mitteilungsportal veröffentlicht.'+socialMessage)
 }
 aside.querySelector('#draft')!.addEventListener('click',()=>void save(false))
 aside.querySelector('#copyWhatsapp')!.addEventListener('click',async()=>{const d=new FormData(form);const text=makeWhatsappText(news?'news':'notice',String(d.get('title')||''),String(d.get('body')||''));try{await navigator.clipboard.writeText(text);say('WhatsApp-Text wurde kopiert.')}catch{say('Kopieren nicht möglich. Bitte den Text markieren und kopieren.')}})
 form.onsubmit=e=>{e.preventDefault();void save(true)}
}
type PublicHint = {kategorie?:string;ort?:string;beschreibung?:string;status?:string};
const publicHintsUrl='https://script.google.com/macros/s/AKfycbynG_0BVxze7sMqDCOv8w7Vwrxnxu_wUrOhbkLuYayyYlvY01mMlsDS99NgW-xf4HkH/exec'
function loadPublicHints():Promise<PublicHint[]>{
 return new Promise(resolve=>{
  const callback='receivePublicHints'
  const w=window as unknown as Window&{[key:string]:unknown}
  const timer=window.setTimeout(()=>{delete w[callback];resolve([])},9000)
  w[callback]=(data:unknown)=>{
   window.clearTimeout(timer);delete w[callback]
   const items=(data as {items?:unknown[]}|null)?.items
   resolve(Array.isArray(items)?items.map(v=>{const x=(v&&typeof v==='object'?v:{}) as Record<string,unknown>;return {kategorie:String(x.kategorie??''),ort:String(x.ort??''),beschreibung:String(x.beschreibung??''),status:String(x.status??'')}}).filter(x=>x.beschreibung.trim()):[])
  }
  const script=document.createElement('script')
  script.src=publicHintsUrl+'?callback='+callback+'&_='+Date.now()
  script.onerror=()=>{window.clearTimeout(timer);delete w[callback];resolve([])}
  document.head.appendChild(script)
  window.setTimeout(()=>script.remove(),10000)
 })
}
async function embed(kind:'news'|'notice'){
 const news=kind==='news',table=news?'news_posts':'important_notices'
 let q=supabase!.from(table).select('*').eq('status','published').order('published_at',{ascending:false})
 if(!news)q=q.or('expires_at.is.null,expires_at.gte.'+new Date().toISOString().slice(0,10)).order('priority',{ascending:true}).order('published_at',{ascending:false})
 const r=await q
 // Die Mängelmelder-Hinweise müssen auch dann erscheinen, wenn die optionale
 // manuelle Supabase-Tabelle gerade nicht lesbar ist.
 const manualRows=r.error?[]:(r.data||[])
 const manual=manualRows.map((x:Entry)=>{const photo=img(x.image_path);const meta=((x as any).source_mangel_id?'Mängelmelder-Hinweis':'Wichtiger Hinweis')+(x.expires_at?' · gültig bis '+date(x.expires_at):'');return '<article class="public-card">'+(photo?'<img src="'+esc(photo)+'" alt="" loading="lazy">':'')+'<div class="public-body"><small>'+esc(meta)+'</small><h2>'+esc(x.title)+'</h2><button data-open="'+x.id+'" class="readmore">Ganzen Beitrag lesen →</button></div><dialog id="d-'+x.id+'"><button class="close" data-close="'+x.id+'">×</button>'+(photo?'<img src="'+esc(photo)+'" alt="">':'')+'<div class="dialogbody"><small>'+esc(meta)+'</small><h2>'+esc(x.title)+'</h2><div>'+esc(x.body).replace(/\n/g,'<br>')+'</div></div></dialog></article>'})
 const cards=manual.join('')
 const heading=news?'Aktuelle Meldungen':'Wichtige Hinweise'
 root.innerHTML='<main class="embed-frame"><header class="embed-titlebar">'+heading+'</header><section class="embed-scroll"><div class="embed">'+(cards||'<div class="empty"><h2>'+(news?'Aktuell keine Meldungen':'Aktuell keine wichtigen Hinweise')+'</h2><p>Zurzeit liegen keine veröffentlichten Inhalte vor.</p></div>')+'</div></section></main>'
 root.querySelectorAll<HTMLButtonElement>('[data-open]').forEach(b=>b.onclick=()=>root.querySelector<HTMLDialogElement>('#d-'+b.dataset.open)?.showModal())
 root.querySelectorAll<HTMLButtonElement>('[data-close]').forEach(b=>b.onclick=()=>root.querySelector<HTMLDialogElement>('#d-'+b.dataset.close)?.close());root.querySelectorAll<HTMLButtonElement>('[data-hint-open]').forEach(b=>b.onclick=()=>root.querySelector<HTMLDialogElement>('#hint-'+b.dataset.hintOpen)?.showModal());root.querySelectorAll<HTMLButtonElement>('[data-hint-close]').forEach(b=>b.onclick=()=>root.querySelector<HTMLDialogElement>('#hint-'+b.dataset.hintClose)?.close())

}
if(!isSupabaseConfigured){frame('<section class="welcome"><h1>Einrichtung noch nicht abgeschlossen</h1><p>Datenbankverbindung fehlt.</p></section>')}
else if(location.pathname.includes('/embed/news'))void embed('news')
else if(location.pathname.includes('/embed/notices')||location.pathname.includes('/embed/important'))void embed('notice')
else if(location.pathname.includes('/admin'))void admin()
else welcome()
if(supabase)supabase.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'){user=null;if(location.pathname.includes('/admin'))auth()}if(event==='TOKEN_REFRESHED'&&session)user=session.user})
let installPromptEvent: any = null;
const isStandalone = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as Navigator & {standalone?: boolean}).standalone === true;
window.addEventListener('beforeinstallprompt', (event: Event) => {
 event.preventDefault();
 installPromptEvent = event as Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>};
 const button = document.querySelector<HTMLButtonElement>('#installApp');
 if (button) button.hidden = false;
});
window.addEventListener('appinstalled', () => {
 installPromptEvent = null;
 const button = document.querySelector<HTMLButtonElement>('#installApp');
 if (button) button.hidden = true;
});
document.addEventListener('click', async (event) => {
 const target = event.target as HTMLElement;
 const button = target.closest<HTMLButtonElement>('#installApp');
 if (!button) return;
 if (installPromptEvent) {
  await installPromptEvent.prompt();
  const choice = await installPromptEvent.userChoice;
  installPromptEvent = null;
  if (choice.outcome === 'accepted') button.hidden = true;
  return;
 }
 if (window.top !== window.self) {
  window.open('https://appfabrik.github.io/heimburg-mitteilungen/', '_blank', 'noopener');
  return;
 }
 alert('Bitte im Browsermenü „App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.');
});
if (isStandalone) {
 const hideInstallButton = () => { const button = document.querySelector<HTMLButtonElement>('#installApp'); if (button) button.hidden = true; };
 window.addEventListener('DOMContentLoaded', hideInstallButton);
}
if('serviceWorker'in navigator&&import.meta.env.PROD){void navigator.serviceWorker.register('/heimburg-mitteilungen/sw.js?v=12',{scope:'/heimburg-mitteilungen/'}).then(reg=>console.info('Heimburg Mitteilungen PWA bereit:',reg.scope)).catch(err=>console.error('PWA-Service-Worker konnte nicht registriert werden:',err))}
