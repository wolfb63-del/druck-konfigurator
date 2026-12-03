'use strict';
/* Start und Bedienrahmen: Datei laden, Menüs, Tabs, Druckerumschaltung, Viewer-Bedienung. */

// Sprachwahl (js/i18n.js); ohne sie deutsch. Zahlen: fmtNum aus i18n.js
// (util.js überdeckt den Namen num() mit dem Zahlen-Parser)
const A_TF=(s,v)=>typeof trf==='function'?trf(s,v):s.replace(/\{(\w+)\}/g,(m,k)=>v&&k in v?v[k]:m);
const A_NUM=(v,d)=>typeof fmtNum==='function'?fmtNum(v,d):de(v,d);
// Meldungen aus import.js/stl.js (feste Sätze und Sätze mit Namen/Zahlen, Regeln in js/i18n-en-ui.js)
const A_MSG=s=>typeof uiRules==='function'?uiRules(s,'import'):s;

/* ================= DATEI LADEN (aus v4) ================= */
const input=$('file');
let dragDepth=0;
['dragenter','dragover','dragleave','drop'].forEach(ev=>document.addEventListener(ev,e=>{e.preventDefault();e.stopPropagation()}));
document.addEventListener('dragenter',()=>{dragDepth++;document.body.classList.add('dragging')});
document.addEventListener('dragleave',()=>{if(--dragDepth<=0){dragDepth=0;document.body.classList.remove('dragging')}});
document.addEventListener('drop',e=>{
  dragDepth=0;document.body.classList.remove('dragging');
  const files=e.dataTransfer&&e.dataTransfer.files;if(files&&files.length)loadFiles([...files]);
});
input.addEventListener('change',()=>{if(input.files.length)loadFiles([...input.files])});
$('clear').addEventListener('click',()=>{input.value='';project=null;geom=null;objectTouched=false;$('object').value=objectBase;$('objectHint').classList.add('hidden');$('fileinfo').textContent='Noch keine Datei geladen.';clearModel();update()});

const readBytes=file=>new Promise((ok,fail)=>{const r=new FileReader();r.onload=()=>ok(new Uint8Array(r.result));r.onerror=()=>fail(r.error||Error(A_TF('Lesefehler')));r.readAsArrayBuffer(file)});

// STEP-Lesemodul (OpenCascade als WASM, ca. 7,6 MB) erst beim ersten STEP laden. Das WASM liegt als Base64 in
// vendor/occt-wasm.js, weil der Browser per file:// kein fetch auf Dateien erlaubt.
let occtPromise=null;
function loadScript(src){return new Promise((ok,fail)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>fail(Error(src+' konnte nicht geladen werden'));document.head.appendChild(s)})}
function loadOcct(){
  if(!occtPromise)occtPromise=(async()=>{
    await loadScript('vendor/occt-import-js.js');await loadScript('vendor/occt-wasm.js');
    const bin=atob(window.OCCT_WASM_B64),wasmBinary=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++)wasmBinary[i]=bin.charCodeAt(i);
    window.OCCT_WASM_B64=null;
    return occtimportjs({wasmBinary});
  })().catch(e=>{occtPromise=null;throw e});
  return occtPromise;
}

// Eine oder mehrere Dateien (STL, 3MF, STEP, ZIP) → Projekt mit Teileliste
async function loadFiles(files){
  $('fileinfo').textContent=files.length===1?A_TF('Lese {name} …',{name:files[0].name}):A_TF('Lese {n} Dateien …',{n:files.length});
  try{
    const entries=await Promise.all(files.map(async f=>({name:f.name,bytes:await readBytes(f)})));
    const occt=entries.some(e=>STEP_EXT.test(e.name))?await loadOcct():null;
    const imp=importModels(entries,fflate,occt);
    // slot: 0-basiert oder null (= Slot aus dem Export-Dialog); 3MF-Teile behalten den Slot des Designers
    const parts=imp.parts.map((p,i)=>({id:i,name:p.name,origPos:p.pos,R:IDENTITY3,geom:makeGeom(p.name,p.pos),slot:p.extruder?p.extruder-1:null,plate:p.plate||1,objectId:p.objectId||null,partId:p.partId||null,partIds:p.partIds||null,instance:p.instance||0,transform:p.transform||null,input:null}));
    showProject({name:imp.name,parts,threemf:imp.threemf,notes:imp.notes});
  }catch(e){
    $('fileinfo').textContent=A_TF('Modell konnte nicht gelesen werden: {msg}. Bitte die Datei prüfen oder erneut exportieren.',{msg:A_MSG(e.message)});
  }
}

/* Objekt-Erkennung (js/object-detect.js): Vorauswahl mit Begründung, solange der Nutzer das Feld nicht selbst geändert hat */
let objectTouched=false,objectBase=$('object').value;   // objectBase = Wert, den der Nutzer gewählt hat (nicht der Vorschlag)
$('object').addEventListener('change',()=>{objectTouched=true;objectBase=$('object').value;$('objectHint').classList.add('hidden')});
/* Vorschlags-Karte unter „Objekt“: Hinweis, dass es nur eine Einschätzung ist, was die Wahl festlegt, und zwei Wege weiter.
   „Passt so“ übernimmt die Wahl (gilt dann als vom Nutzer bestätigt), „Anders wählen“ springt ins Feld. */
function renderObjectHint(hint,reason,d){
  const key=d.key;
  const T=A_TF,t=s=>typeof tr==='function'?tr(s):s;
  const kind=getMat($('material').value).kind,v=OBJ[key][kind==='tpu'?'tpu':'pla'];
  const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
  hint.textContent='';
  hint.classList.toggle('unsure',!!d.unsure);
  hint.appendChild(el('span','suggest-badge',t(d.unsure?'Unsicherer Vorschlag':'Automatischer Vorschlag')));
  hint.appendChild(el('p','suggest-reason',reason));
  if(d.unsure)hint.appendChild(el('p','suggest-unsure',t(d.unsureWhy==='multi'?'Mehrere Beschreibungen passen – prüfe die Wahl besonders.':'Der Messwert liegt nah an der Erkennungsgrenze – prüfe die Wahl besonders.')));
  hint.appendChild(el('p','suggest-effect',T('Das legt fest: {w} Wandlinien, {t} Deckschichten, {b} Bodenschichten, {i} % Füllung. Material und Priorität passen die Werte weiter an.',{w:v.wr||v.w,t:v.t,b:v.b,i:v.ir?v.ir.replace(/\s*%$/,''):v.i})));
  const note=t('Das ist nur eine Einschätzung aus der Form des Modells – du kennst den Einsatzzweck besser. Wähle einfach etwas anderes, wenn es nicht passt.');
  hint.title=note;   // im Cockpit ist die Zeile ausgeblendet, der Hinweis bleibt als Tooltip
  hint.appendChild(el('p','suggest-note',note));
  const row=el('div','suggest-actions');
  const ok=el('button','linkbtn',t('Passt so'));ok.type='button';
  ok.addEventListener('click',()=>{objectTouched=true;objectBase=$('object').value;hint.classList.add('hidden')});
  const other=el('button','linkbtn suggest-other',t('Anders wählen'));other.type='button';
  other.addEventListener('click',()=>{$('object').focus();try{$('object').showPicker()}catch(e){/* nicht überall verfügbar */}});
  if(d.alt&&OBJ[d.alt]){
    const alt=el('button','linkbtn',T('Stattdessen: {obj}',{obj:t(OBJ[d.alt].label)}));alt.type='button';
    alt.addEventListener('click',()=>{$('object').value=d.alt;$('object').dispatchEvent(new Event('change',{bubbles:true}))});   // wie von Hand gewählt: gilt als Nutzerwahl
    row.appendChild(alt);
  }
  row.appendChild(ok);row.appendChild(other);hint.appendChild(row);
  hint.classList.remove('hidden');
}
function suggestObject(g){
  const hint=$('objectHint');
  if(objectTouched||typeof detectObject!=='function')return;
  // TPU-Arten (Reifen, Hülle, Spielzeug) wählt der Nutzer selbst; die Form verrät sie nicht
  if(OBJ[objectBase]&&OBJ[objectBase].tpuOnly){hint.classList.add('hidden');return}
  // Datei-Signale (Farbwechsel, Slots) gelten für das ganze Projekt: nur bei einem Teil dem Teil zuschreiben, sonst nur die Form
  const single=!project||project.parts.length===1;
  const cc=single&&project&&project.threemf&&project.threemf.colourChanges||[];
  const slotCount=single&&project?new Set(project.parts.filter(p=>p.slot!=null).map(p=>p.slot)).size:0;
  const d=detectObject(g,{colourChanges:cc,slotCount,analysis:analyze(g,+$('thresh').value)});
  if(!d){$('object').value=objectBase;hint.classList.add('hidden');return}   // kein Treffer: zurück auf die Wahl des Nutzers, nicht auf den alten Vorschlag
  $('object').value=d.key;   // von Hand gesetzt gilt „geändert“, ein Programmwert löst kein change aus
  const obj=typeof tr==='function'?tr(OBJ[d.key].label):OBJ[d.key].label,T=A_TF;
  const w={obj};
  const msg={plate:()=>T('Erkannt: {obj} – flache Platte mit {n} Farbwechseln nach Höhe (wie HueForge).',{...w,n:d.n}),changes:()=>T('Erkannt: {obj} – die Datei wechselt {n}-mal nach Höhe den Extruder.',{...w,n:d.n}),
    slots:()=>T('Erkannt: {obj} – die Teile nutzen {n} verschiedene Slots.',{...w,n:d.n}),overhang:()=>T('Erkannt: {obj} – {p} % der Oberfläche hängen über {th}°.',{...w,p:A_NUM(d.ratio*100,0),th:d.th}),thin:()=>T('Erkannt: {obj} – mittlere Wanddicke etwa {mm} mm.',{...w,mm:A_NUM(d.mm,1)})}[d.why]();
  renderObjectHint(hint,msg,d);
}

function showProject(p){
  project=p;
  objectTouched=false;
  initPartInputs(p.parts);
  renderFileInfo();
  $('importNotes').classList.toggle('hidden',!p.notes.length);
  $('partList').classList.toggle('hidden',p.parts.length<2);
  $('modelCard').classList.add('loaded');$('modelBadge').classList.remove('hidden');
  selectPart(0);
}

// Modell-Karte: Name, Anzahl Teile/Dreiecke/Platten, ursprünglicher Drucker, Lesemeldungen (auch nach Sprachwechsel neu)
function renderFileInfo(){
  const p=project;if(!p)return;
  const n=p.parts.reduce((s,x)=>s+x.geom.n,0),plates=p.threemf&&p.threemf.plates.length>1?p.threemf.plates.length:0;
  const orig=p.threemf&&p.threemf.settings&&p.threemf.settings.printer_settings_id;
  $('fileinfo').innerHTML='<b translate="no">'+esc(p.name)+'</b><br>'+(p.parts.length>1?A_TF('{n} Teile',{n:p.parts.length})+' · ':'')+A_TF('{n} Dreiecke',{n:A_NUM(n,0)})+
    (plates?' · '+A_TF('{n} Platten',{n:plates}):'')+
    (orig?'<br><small>'+esc(A_TF('Ursprünglich für: {name}',{name:orig}))+'</small>':'');
  $('importNotes').textContent=p.notes.map(A_MSG).join(' ');
}

// Gewähltes Teil bestimmt Datenblatt, Überhanganalyse und 3D-Ansicht
function selectPart(i){
  project.selected=i;
  loadPartIntoForm(project.parts[i]);
  showModel(project.parts[i].geom);
}

// Teilewahl in der 3D-Ansicht (dort ist die Teileliste des Einstellungs-Tabs nicht sichtbar)
function renderPartSwitch3d(){
  const box=$('partSwitch3d'),multi=!!project&&project.parts.length>1;
  box.classList.toggle('hidden',!multi);
  if(!multi)return;
  const sel=$('partSelect3d');
  sel.innerHTML=project.parts.map((p,i)=>'<option value="'+i+'">'+(i+1)+'/'+project.parts.length+' · '+esc(p.name)+'</option>').join('');
  sel.value=String(project.selected);
}
$('partSelect3d').addEventListener('change',e=>selectPart(+e.target.value));
$('partSwitch3d').addEventListener('click',e=>{
  const b=e.target.closest('[data-part-step]');if(!b||!project)return;
  const n=project.parts.length;selectPart((project.selected+ +b.dataset.partStep+n)%n);
});

function renderPartList(){
  renderPartSwitch3d();
  const list=$('partList');
  if(!project||project.parts.length<2){list.innerHTML='';return}
  const th=+$('thresh').value,label={none:A_TF('ohne Stützen'),few:A_TF('wenig Stützen'),needed:'Stützen nötig'};
  const slots=typeof slotChoices==='function'?slotChoices():[];
  list.innerHTML=project.parts.map((p,i)=>{
    const g=p.geom,lv=analyze(g,th).level,sel=i===project.selected;
    const sc=p.slot!=null&&slots[p.slot],col=sc&&/^#[0-9a-f]{6}$/i.test(sc.colour)?sc.colour:'#999999';
    const slot=p.slot!=null?'<span class="pslot" style="background:'+col+'"></span>'+A_TF('Slot {n}',{n:p.slot+1})+' · ':'';
    const plate=project.threemf&&project.threemf.plates.length>1?A_TF('Platte {n}',{n:p.plate})+' · ':'';
    return '<li><button type="button" data-part="'+i+'"'+(sel?' aria-current="true"':'')+' title="'+esc(p.name)+'"><span class="pname" translate="no">'+esc(p.name)+'</span>'+
      '<span class="pmeta">'+slot+plate+A_NUM(g.x,0)+'×'+A_NUM(g.y,0)+'×'+A_NUM(g.z,0)+' mm</span><span class="plevel '+lv+'">'+label[lv]+'</span>'+(typeof Stability!=='undefined'?Stability.badge(g):'')+'</button></li>';
  }).join('');
}
$('partList').addEventListener('click',e=>{const b=e.target.closest('[data-part]');if(b&&+b.dataset.part!==project.selected){selectPart(+b.dataset.part);const nb=$('partList').querySelector('[data-part="'+b.dataset.part+'"]');if(nb)nb.focus()}});

// Maße und Dreiecke des gewählten Teils (auch nach Sprachwechsel neu: Zahlenformat)
function renderModelStats(g){
  if(!g)return;
  $('sx').textContent=A_NUM(g.x,1)+' mm';$('sy').textContent=A_NUM(g.y,1)+' mm';$('sz').textContent=A_NUM(g.z,1)+' mm';$('sv').textContent=A_NUM(g.vol/1000,1)+' cm³';
  $('info').textContent=g.name+'  —  '+A_NUM(g.x,1)+' × '+A_NUM(g.y,1)+' × '+A_NUM(g.z,1)+' mm  —  '+A_TF('{n} Dreiecke',{n:A_NUM(g.n,0)});
}
function showModel(g){
  geom=g;
  suggestObject(g);
  renderModelStats(g);
  $('ohBar').classList.remove('hidden');
  // Ohne Renderer bleibt der Hinweis „3D-Ansicht nicht verfügbar“ sichtbar (wie in v4).
  if(Viewer.show(g))$('viewerEmpty').classList.add('hidden');
  Stability.paint(g);
  if(miniReady){$('miniView').classList.remove('hidden');MiniView.show(g);MiniView.colorize(+$('thresh').value)}
  update();
}
function clearModel(){
  Viewer.clear();
  if(miniReady){MiniView.clear();$('miniView').classList.add('hidden')}
  $('ohBar').classList.add('hidden');$('info').textContent='';
  document.querySelectorAll('.oh-info').forEach(el=>{el.textContent=''});
  $('modelCard').classList.remove('loaded');$('modelBadge').classList.add('hidden');
  $('partList').classList.add('hidden');$('partList').innerHTML='';$('importNotes').classList.add('hidden');
  $('viewerEmpty').classList.remove('hidden');
}

$('thresh').addEventListener('input',()=>{$('threshVal').textContent=$('thresh').value+'°';Stability.paint(geom);if(miniReady)MiniView.colorize(+$('thresh').value);update()});

/* ================= DRUCKER-UMSCHALTUNG ================= */
const printerButtons=[...document.querySelectorAll('.printer-switch [data-printer]')];
function syncPrinterSwitch(){
  printerButtons.forEach(b=>b.setAttribute('aria-checked',String(b.dataset.printer===$('printer').value)));
}
printerButtons.forEach(b=>b.addEventListener('click',()=>{
  // „Anderer Drucker“ öffnet immer die Auswahl (auch zum Wechseln des Modells)
  if(b.dataset.printer==='orca'){openPrinterPicker();return}
  if($('printer').value===b.dataset.printer)return;
  $('printer').value=b.dataset.printer;
  $('printer').dispatchEvent(new Event('change'));
  syncPrinterSwitch();
}));
// Pfeiltasten wechseln innerhalb der Radiogruppe
document.querySelector('.printer-switch').addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  const i=printerButtons.findIndex(b=>b.getAttribute('aria-checked')==='true');
  const next=printerButtons[(i+(e.key==='ArrowRight'?1:printerButtons.length-1))%printerButtons.length];
  next.click();next.focus();
});

/* ================= MENÜS ================= */
const menus=[...document.querySelectorAll('.menu')];
function closeMenus(except){
  menus.forEach(m=>{if(m===except)return;m.querySelector('.menu-list').classList.remove('open');m.querySelector('.menu-btn').setAttribute('aria-expanded','false')});
}
menus.forEach(m=>{
  const btn=m.querySelector('.menu-btn'),list=m.querySelector('.menu-list');
  btn.addEventListener('click',()=>{
    const open=!list.classList.contains('open');
    closeMenus(m);list.classList.toggle('open',open);btn.setAttribute('aria-expanded',String(open));
    if(open){const first=list.querySelector('button:not(:disabled)');if(first)first.focus()}
  });
  list.addEventListener('keydown',e=>{
    const items=[...list.querySelectorAll('button:not(:disabled)')],i=items.indexOf(document.activeElement);
    if(e.key==='ArrowDown'){e.preventDefault();items[(i+1)%items.length].focus()}
    if(e.key==='ArrowUp'){e.preventDefault();items[(i+items.length-1)%items.length].focus()}
  });
  // Nach der Aktion schließen; die Aktion selbst hängt an der ID bzw. data-action.
  list.addEventListener('click',e=>{
    const item=e.target.closest('button');if(!item||item.disabled)return;
    closeMenus();btn.focus({preventScroll:true});
    if(item.dataset.toast)toast(item.dataset.toast);
    else if(item.id==='copyBtn')setTimeout(()=>toast(item.textContent),120);
  });
});
document.addEventListener('click',e=>{if(!e.target.closest('.menu'))closeMenus()});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeMenus()});

/* data-action: gemeinsame Aktionen für Menü, Modellkarte und leere 3D-Ansicht */
const ACTIONS={
  open:()=>input.click(),
  profiles:()=>{renderMyList();$('profilesDlg').showModal()},
  help:()=>$('helpDlg').showModal(),
  disclaimer:()=>{if($('helpDlg').open)$('helpDlg').close();$('disclaimerDlg').showModal()},
  privacy:()=>{if($('helpDlg').open)$('helpDlg').close();$('privacyDlg').showModal()},
  copymail:()=>copyText(CONTACT_MAIL,A_TF('Adresse kopiert: {mail}',{mail:CONTACT_MAIL}))
};
/* Kontakt nur zum Kopieren statt mailto: – ein mailto-Link öffnet das Standard-Mailprogramm von Windows
   (oft Outlook), auch wenn jemand im Browser mailt (gemeldet 2026-10-02). */
const CONTACT_MAIL='bw.3d.druck@gmail.com';
function copyText(text,msg){
  const fallback=()=>{const t=document.createElement('textarea');t.value=text;t.setAttribute('readonly','');t.style.position='fixed';t.style.opacity='0';
    document.body.appendChild(t);t.select();let ok=false;try{ok=document.execCommand('copy')}catch(e){}t.remove();
    toast(ok?msg:A_TF('Kopieren nicht möglich – Adresse: {text}',{text}))};
  if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(text).then(()=>toast(msg),fallback);else fallback();
}
document.addEventListener('click',e=>{
  const a=e.target.closest('[data-action]');if(a&&ACTIONS[a.dataset.action])ACTIONS[a.dataset.action]();
  const c=e.target.closest('[data-click]');if(c)$(c.dataset.click).click();
  const x=e.target.closest('[data-close]');if(x)x.closest('dialog').close();
});
['profilesDlg','helpDlg'].forEach(id=>$(id).addEventListener('click',e=>{if(e.target===e.currentTarget)e.currentTarget.close()}));

/* Erklärungen (?): per Maus, Tastatur und Tippen erreichbar. Der Text steht im title-Attribut
   (so erzeugt vom Rechenkern); er wandert nach data-tip, damit kein doppelter Browser-Tooltip erscheint. */
function enhanceHelp(){
  document.querySelectorAll('.help[title]').forEach(el=>{
    el.dataset.tip=el.title;el.removeAttribute('title');
    el.tabIndex=0;el.setAttribute('role','button');el.setAttribute('aria-label',el.dataset.tip);   // Wortlaut = Wörterbuch-Schlüssel (js/i18n.js)
  });
}
let tipOwner=null;
function showTip(el){
  const tip=$('tip');tipOwner=el;tip.textContent=el.dataset.tip;tip.hidden=false;
  el.setAttribute('aria-expanded','true');
  const r=el.getBoundingClientRect(),w=Math.min(320,window.innerWidth-16);
  tip.style.left=Math.max(8,Math.min(r.left-12,window.innerWidth-w-8))+'px';
  const below=r.bottom+8,h=tip.offsetHeight;
  tip.style.top=(below+h>window.innerHeight?r.top-h-8:below)+'px';
}
function hideTip(){if(!tipOwner)return;tipOwner.setAttribute('aria-expanded','false');tipOwner=null;$('tip').hidden=true}
document.addEventListener('mouseover',e=>{const h=e.target.closest('.help[data-tip]');if(h)showTip(h);else if(tipOwner&&!tipOwner.contains(document.activeElement)&&document.activeElement!==tipOwner)hideTip()});
document.addEventListener('focusin',e=>{const h=e.target.closest('.help[data-tip]');if(h)showTip(h);else hideTip()});
document.addEventListener('click',e=>{const h=e.target.closest('.help[data-tip]');if(h){e.preventDefault();tipOwner===h?hideTip():showTip(h)}});
document.addEventListener('keydown',e=>{
  const h=e.target.closest&&e.target.closest('.help[data-tip]');
  if(h&&(e.key==='Enter'||e.key===' ')){e.preventDefault();tipOwner===h?hideTip():showTip(h)}
  if(e.key==='Escape')hideTip();
});
document.addEventListener('scroll',hideTip,true);

let toastTimer=0;
function toast(text){
  const t=$('toast');t.textContent=text;t.classList.add('show');
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),2200);
}

/* Drucken: alle Aufklappbereiche öffnen, danach Zustand wiederherstellen */
let foldState=[];
window.addEventListener('beforeprint',()=>{
  const folds=[...document.querySelectorAll('details.fold')];
  foldState=folds.map(d=>d.open);folds.forEach(d=>{d.open=true});
});
window.addEventListener('afterprint',()=>{document.querySelectorAll('details.fold').forEach((d,i)=>{d.open=foldState[i]??d.open})});

/* ================= TABS ================= */
const TAB_KEY='druckKonfigurator.tab';
const tabs={settings:[$('tabSettings'),$('viewSettings')],'3d':[$('tab3d'),$('view3d')]};
function setTab(name){
  Object.entries(tabs).forEach(([k,[btn,view]])=>{const on=k===name;btn.setAttribute('aria-selected',String(on));view.hidden=!on});
  document.body.dataset.tab=name;
  try{localStorage.setItem(TAB_KEY,name)}catch(e){/* nur Komfort */}
}
Object.entries(tabs).forEach(([k,[btn]])=>btn.addEventListener('click',()=>setTab(k)));
document.querySelector('.tabs').addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight'].includes(e.key)){const next=document.body.dataset.tab==='3d'?'settings':'3d';setTab(next);tabs[next][0].focus()}
});

/* ================= VIEWER-BEDIENUNG (aus 3dView) ================= */
function toggleButton(id,onChange){
  const b=$(id);
  b.addEventListener('click',()=>{const on=!b.classList.contains('active');b.classList.toggle('active',on);onChange(on)});
}
toggleButton('btnWireframe',on=>Viewer.setWireframe(on));
toggleButton('btnAxes',on=>Viewer.setAxes(on));
toggleButton('btnClip',on=>{Viewer.setClip(on);$('clipPanel').classList.toggle('hidden',!on)});
toggleButton('btnMeasure',on=>Viewer.setMeasure(on,text=>{$('measureLabel').textContent=text}));
['x','y','z'].forEach(axis=>{
  $('clipAxis'+axis.toUpperCase()).addEventListener('click',()=>{
    ['X','Y','Z'].forEach(k=>$('clipAxis'+k).classList.toggle('active',k===axis.toUpperCase()));
    $('clipSlider').value=0;Viewer.setClipAxis(axis);
  });
});
$('clipSlider').addEventListener('input',()=>Viewer.setClipFraction(Number($('clipSlider').value)/100));

/* ================= START (aus v4) ================= */
// Kleine 3D-Vorschau in der Modell-Spalte (fällt ohne WebGL einfach weg)
let miniReady=false;
if(MiniView.available()){try{MiniView.init($('miniView'));miniReady=true}catch(e){/* ohne Vorschau weiter */}}
if(Viewer.available()){
  try{Viewer.init($('stage'))}catch(e){$('viewerEmpty').textContent='3D-Ansicht konnte nicht gestartet werden. Die Analyse funktioniert trotzdem.'}
}else $('viewerEmpty').textContent='3D-Ansicht nicht verfügbar (three.js fehlt im Ordner vendor/). Die Analyse und alle Empfehlungen funktionieren trotzdem.';
loadStore();
if(store.last.printer&&PRINTERS[store.last.printer])$('printer').value=store.last.printer;
fillNozzleMaterialSelect();
fillMaterialSelect(store.last.material||'pla_hs');
if(store.last.nozD&&NOZ[nkey(store.last.nozD)])$('nozD').value=store.last.nozD;
if(store.last.nozM&&NOZZLE_MATERIALS[store.last.nozM]&&currentPrinter().nozzleOptions.includes(store.last.nozM))$('nozM').value=store.last.nozM;
if(!storageOK)persist();
syncPrinterSwitch();
try{if(localStorage.getItem(TAB_KEY)==='3d')setTab('3d')}catch(e){/* nur Komfort */}

/* Haftungsausschluss: beim ersten Start (und nach inhaltlicher Änderung, neue Versionsnummer) einmal bestätigen.
   Ist kein Speichern möglich, erscheint er bei jedem Start – lieber einmal zu oft als gar nicht. */
const DISCLAIMER_KEY='druckKonfigurator.disclaimer',DISCLAIMER_VERSION='1';
$('disclaimerOk').addEventListener('click',()=>{try{localStorage.setItem(DISCLAIMER_KEY,DISCLAIMER_VERSION)}catch(e){/* nicht speicherbar */}$('disclaimerDlg').close()});
{let seen=null;try{seen=localStorage.getItem(DISCLAIMER_KEY)}catch(e){/* nicht lesbar */}
 if(seen!==DISCLAIMER_VERSION)$('disclaimerDlg').showModal()}
update();
