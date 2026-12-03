'use strict';
/* STL einlesen und Überhänge analysieren – aus v4, ohne DOM-Zugriffe. */
/* Dreiecke mit NaN/Unendlich (defekte STL, 3MF-Index außerhalb der Vertex-Liste) verwerfen.
   Ohne das vergiftet ein einziges Dreieck total, Bounding-Box und alle Summen (Probe: total = NaN).
   Liefert pos unverändert (gleiches Objekt), wenn alles in Ordnung ist. */
function dropInvalidTris(pos){
  const n=pos.length/9;let bad=0;
  const ok=new Uint8Array(n);
  for(let i=0;i<n;i++){
    const o=i*9;
    /* Summe aus 9 endlichen Werten ist endlich (Doppelte Genauigkeit, kein Überlauf); NaN/±Unendlich machen sie
       zu NaN (s−s ist dann nicht 0). Schneller als 9 × isFinite im Skript-Kontext (190.000 Dreiecke: 270 ms). */
    const sum=pos[o]+pos[o+1]+pos[o+2]+pos[o+3]+pos[o+4]+pos[o+5]+pos[o+6]+pos[o+7]+pos[o+8];
    if(sum-sum===0)ok[i]=1;else bad++;
  }
  if(!bad)return {pos,dropped:0};
  const out=new Float32Array((n-bad)*9);let p=0;
  for(let i=0;i<n;i++)if(ok[i]){out.set(pos.subarray(i*9,i*9+9),p);p+=9}
  return {pos:out,dropped:bad};
}
/* Vorzeichen des Gesamtvolumens eines Teils (Divergenzsatz, Ursprung = erster Eckpunkt). Negativ = die
   Normalen zeigen nach innen. Je TEIL, nicht je Schale: ein Hohlkörper mit korrekt nach innen gerichteter
   Innenschale hat ein positives Gesamtvolumen (Außen − Hohlraum) und bleibt unverändert. */
function signedVolume(pos){
  const n=pos.length/9;if(!n)return 0;
  const ox=pos[0],oy=pos[1],oz=pos[2];let v=0;
  for(let i=0;i<n;i++){
    const o=i*9,ax=pos[o]-ox,ay=pos[o+1]-oy,az=pos[o+2]-oz,bx=pos[o+3]-ox,by=pos[o+4]-oy,bz=pos[o+5]-oz,cx=pos[o+6]-ox,cy=pos[o+7]-oy,cz=pos[o+8]-oz;
    v+=ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx);
  }
  return v/6;
}
/* Nach innen gewundenes Teil erkennen und den Umlaufsinn tauschen (Eckpunkt 2 und 3). Nur bei eindeutig
   negativem Volumen: offene Netze (Flächenstücke) haben ein vom Ursprung abhängiges, ungefähr verschwindendes
   Volumen und werden nicht angefasst (Schwelle 1e-4 · Fläche · größte Ausdehnung; ein geschlossener Würfel
   liegt bei ca. 0,17). Bekannte Grenze: ein offenes Netz mit großer Öffnung kann trotzdem ein falsches
   Vorzeichen haben. Liefert {pos, flipped}. */
const FIX_WINDING_MAX_OPEN=0.05;
/* Anteil der Kanten, die nicht von genau zwei Dreiecken geteilt werden (0 = geschlossen). Läuft nur, wenn das
   Volumen negativ ist – also fast nie; deshalb mit einfachen String-Schlüsseln. */
function openEdgeShare(pos){
  const n=pos.length/9, cnt=new Map();
  const vk=(o)=>Math.round(pos[o]*1e4)+","+Math.round(pos[o+1]*1e4)+","+Math.round(pos[o+2]*1e4);
  for(let i=0;i<n;i++){
    const k=[vk(i*9),vk(i*9+3),vk(i*9+6)];
    for(let e=0;e<3;e++){const a=k[e],b=k[(e+1)%3],key=a<b?a+"|"+b:b+"|"+a;cnt.set(key,(cnt.get(key)||0)+1)}
  }
  let open=0;for(const c of cnt.values())if(c!==2)open++;
  return cnt.size?open/cnt.size:1;
}
function fixWinding(pos){
  const n=pos.length/9;if(!n)return {pos,flipped:false};
  const v=signedVolume(pos);
  if(!(v<0))return {pos,flipped:false};
  let area=0,mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<n;i++){
    const o=i*9,ux=pos[o+3]-pos[o],uy=pos[o+4]-pos[o+1],uz=pos[o+5]-pos[o+2],wx=pos[o+6]-pos[o],wy=pos[o+7]-pos[o+1],wz=pos[o+8]-pos[o+2];
    area+=Math.hypot(uy*wz-uz*wy,uz*wx-ux*wz,ux*wy-uy*wx)/2;
    for(let k=0;k<9;k++){const a=k%3,c=pos[o+k];if(c<mn[a])mn[a]=c;if(c>mx[a])mx[a]=c}
  }
  const ext=Math.max(mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]);
  if(-v<=1e-4*area*ext)return {pos,flipped:false};
  /* Nur geschlossene Netze drehen: Reliefs, Lithophan-Oberseiten und andere Flächenstücke ohne Rand-Schließung
     haben ein vom Ursprung abhängiges Volumenvorzeichen (Prüfbefund M2: korrekt gewundene Mulde wurde gedreht).
     Geschlossen = höchstens 5 % der Kanten gehören nicht zu genau zwei Dreiecken. */
  if(openEdgeShare(pos)>FIX_WINDING_MAX_OPEN)return {pos,flipped:false};
  const out=new Float32Array(pos.length);
  for(let i=0;i<pos.length;i+=9){out.set(pos.subarray(i,i+3),i);out.set(pos.subarray(i+6,i+9),i+3);out.set(pos.subarray(i+3,i+6),i+6)}
  return {pos:out,flipped:true};
}
// STL-Datei → flaches Dreiecksarray (9 Werte je Dreieck). notes (optional): Hinweise werden angehängt.
function readSTL(buf,notes){
  const bytes=new Uint8Array(buf), dv=new DataView(buf);
  let pos;
  const declared=bytes.length>=84?dv.getUint32(80,true):0;
  const binaryExpected=84+declared*50;
  const looksBinary=bytes.length>=84&&declared>0&&bytes.length>=binaryExpected;
  if(looksBinary){
    pos=new Float32Array(declared*9);
    for(let i=0,p=84;i<declared;i++,p+=50){for(let j=0;j<9;j++)pos[i*9+j]=dv.getFloat32(p+12+j*4,true)}
  }else{
    const text=new TextDecoder('utf-8',{fatal:false}).decode(bytes);
    const re=/vertex\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)\s+([-+0-9.eE]+)/gi;const arr=[];let m;
    while((m=re.exec(text)))arr.push(+m[1],+m[2],+m[3]);
    arr.length-=arr.length%9; pos=new Float32Array(arr);
  }
  if(!pos.length)throw Error('Keine gültigen Dreiecke gefunden');
  const clean=dropInvalidTris(pos);
  if(clean.dropped){
    if(!clean.pos.length)throw Error('Keine gültigen Dreiecke gefunden');
    if(notes)notes.push(clean.dropped+' ungültige Dreieck(e) (NaN/Unendlich) verworfen.');
  }
  return clean.pos;
}
function parseSTL(name,buf){return makeGeom(name,readSTL(buf))}

/* Blick senkrecht nach unten über ein XY-Raster – gemeinsam für Überhanganalyse und Ausrichtung.
   below(): 'inner' = auf gleicher Höhe liegt eine nach oben zeigende Fläche (Innenfläche zweier
   unverschmolzener Körper, z. B. Tinkercad-Export) → kein Überhang; 'part' = Material des Teils
   weiter unten; 'bed' = frei bis zum Bett. sample(): große Dreiecke an mehreren Punkten (≈ 2 mm). */
const PROBE_BED_TOL=0.2, PROBE_COPLANAR=0.05, PROBE_MAX_CELLS=96, PROBE_MAX_SUB=6;
/* Überfüllte Spalten (mehr als PROBE_SPLIT Dreiecke, z. B. feine Prägung neben großen Flächen; gemeldet
   2026-10-03, Trommel-Segment bis 19.000 je Spalte, 7 s) werden beim ersten Zugriff in k×k Unterspalten
   geteilt. Ein Dreieck, dessen XY-Hülle den Punkt enthält, steht auch in dessen Unterspalte (gleiche, monotone
   Zuordnung) – below() sieht also dieselben Kandidaten, das Ergebnis bleibt gleich. Dreiecke, die mehr als
   2×2 Unterspalten überdecken, stehen einmal in einer gemeinsamen Liste, die immer mitgeprüft wird: sonst
   würden große Flächen in jede Unterspalte kopiert (Testkästen auf der Seite: 7 Mio. Einträge, 7,6 s).
   Geteilt werden nur Ausreißer (über PROBE_SPLIT und über PROBE_SPLIT_X_MEDIAN × Median): sind alle Spalten
   gleich voll, bringt Teilen nichts und kostet nur Zeit (Testkästen: Median 150, Trommel: Median 15, max 19.107). */
const PROBE_SPLIT=256, PROBE_SPLIT_X_MEDIAN=16, PROBE_SUB_MAXK=32;
function makeDownProbe(pos){
  const n=pos.length/9;
  let mnx=Infinity,mny=Infinity,mnz=Infinity,mxx=-Infinity,mxy=-Infinity,mxz=-Infinity;
  for(let i=0;i<pos.length;i+=3){
    const x=pos[i],y=pos[i+1],z=pos[i+2];
    if(x<mnx)mnx=x;if(x>mxx)mxx=x;if(y<mny)mny=y;if(y>mxy)mxy=y;if(z<mnz)mnz=z;if(z>mxz)mxz=z;
  }
  const cells=Math.max(1,Math.min(PROBE_MAX_CELLS,Math.ceil(Math.sqrt(n/4))));
  const cw=Math.max((mxx-mnx)/cells,1e-6),ch=Math.max((mxy-mny)/cells,1e-6);
  const cellX=x=>Math.min(cells-1,Math.max(0,Math.floor((x-mnx)/cw))), cellY=y=>Math.min(cells-1,Math.max(0,Math.floor((y-mny)/ch)));
  const grid=Array.from({length:cells*cells},()=>[]);
  for(let i=0;i<n;i++){
    const o=i*9;
    const x0=cellX(Math.min(pos[o],pos[o+3],pos[o+6])),x1=cellX(Math.max(pos[o],pos[o+3],pos[o+6]));
    const y0=cellY(Math.min(pos[o+1],pos[o+4],pos[o+7])),y1=cellY(Math.max(pos[o+1],pos[o+4],pos[o+7]));
    for(let gx=x0;gx<=x1;gx++)for(let gy=y0;gy<=y1;gy++)grid[gy*cells+gx].push(i);
  }
  const sub=new Map(),lens=grid.map(l=>l.length).sort((a,b)=>a-b);
  const splitAt=Math.max(PROBE_SPLIT,PROBE_SPLIT_X_MEDIAN*lens[lens.length>>1]);
  function split(idx){
    const list=grid[idx],gx=idx%cells,gy=(idx-gx)/cells,k=Math.min(PROBE_SUB_MAXK,Math.max(2,Math.ceil(Math.sqrt(list.length/16))));
    const x0=mnx+gx*cw,y0=mny+gy*ch,sw=cw/k,sh=ch/k;
    const sx=x=>Math.min(k-1,Math.max(0,Math.floor((x-x0)/sw))),sy=y=>Math.min(k-1,Math.max(0,Math.floor((y-y0)/sh)));
    const lists=new Array(k*k),wide=[];
    for(const i of list){
      const o=i*9;
      const a0=sx(Math.min(pos[o],pos[o+3],pos[o+6])),a1=sx(Math.max(pos[o],pos[o+3],pos[o+6]));
      const b0=sy(Math.min(pos[o+1],pos[o+4],pos[o+7])),b1=sy(Math.max(pos[o+1],pos[o+4],pos[o+7]));
      if((a1-a0+1)*(b1-b0+1)>4){wide.push(i);continue}
      for(let a=a0;a<=a1;a++)for(let b=b0;b<=b1;b++)(lists[b*k+a]||(lists[b*k+a]=[])).push(i);
    }
    const s={sx,sy,k,lists,wide};sub.set(idx,s);return s;
  }
  const NONE=[];
  // Kandidaten für Punkt (px,py): gemeinsame Liste großer Dreiecke + Unterspalte, sonst die ganze Spalte
  const columns=(px,py)=>{
    const idx=cellY(py)*cells+cellX(px);
    if(grid[idx].length<=splitAt)return [grid[idx]];
    const s=sub.get(idx)||split(idx);
    return [s.wide,s.lists[s.sy(py)*s.k+s.sx(px)]||NONE];
  };
  const upFacing=o=>(pos[o+3]-pos[o])*(pos[o+7]-pos[o+1])-(pos[o+4]-pos[o+1])*(pos[o+6]-pos[o])>0;
  function below(px,py,pz,self){
    let res='bed';
    for(const list of columns(px,py))for(const j of list){
      if(j===self)continue;
      const o=j*9,x0=pos[o],y0=pos[o+1],x1=pos[o+3],y1=pos[o+4],x2=pos[o+6],y2=pos[o+7];
      const d=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
      if(!d)continue;
      const a=((y1-y2)*(px-x2)+(x2-x1)*(py-y2))/d,b=((y2-y0)*(px-x2)+(x0-x2)*(py-y2))/d,c=1-a-b;
      if(a<0||b<0||c<0)continue;
      const z=a*pos[o+2]+b*pos[o+5]+c*pos[o+8];
      if(Math.abs(z-pz)<=PROBE_COPLANAR){if(upFacing(o))return 'inner'}
      else if(z<pz&&z>mnz+PROBE_BED_TOL)res='part';
    }
    return res;
  }
  /* Nur „Innenfläche?“ – mehr will makeGeom nicht wissen (gemeldet 2026-10-03: 1,25 Mio. Dreiecke, ~9 s in
     below()). Gleiche Bedingung wie dort (Punkt in der XY-Projektion, |z−pz| ≤ PROBE_COPLANAR, Dreieck zeigt
     nach oben), aber vor der Rechnung verworfen, wenn pz nicht im z-Bereich des Dreiecks liegt: der
     interpolierte z-Wert liegt immer darin, der Zuschlag deckt Rundung ab. Alles aus pos (ein Speicherbereich –
     getrennte Hilfsfelder machten es durch Cache-Fehlzugriffe 3× langsamer). */
  function inner(px,py,pz,self){
    const lo=pz-PROBE_COPLANAR-1e-6*(1+Math.abs(pz)),hi=pz+PROBE_COPLANAR+1e-6*(1+Math.abs(pz));
    for(const list of columns(px,py))for(const j of list){
      if(j===self)continue;
      const o=j*9,z0=pos[o+2],z1=pos[o+5],z2=pos[o+8];
      if((z0<lo&&z1<lo&&z2<lo)||(z0>hi&&z1>hi&&z2>hi))continue;
      const x0=pos[o],y0=pos[o+1],x1=pos[o+3],y1=pos[o+4],x2=pos[o+6],y2=pos[o+7];
      if((x1-x0)*(y2-y0)-(y1-y0)*(x2-x0)<=0)continue;   // zeigt nicht nach oben (wie upFacing)
      const d=(y1-y2)*(x0-x2)+(x2-x1)*(y0-y2);
      if(!d)continue;
      const a=((y1-y2)*(px-x2)+(x2-x1)*(py-y2))/d,b=((y2-y0)*(px-x2)+(x0-x2)*(py-y2))/d,c=1-a-b;
      if(a<0||b<0||c<0)continue;
      if(Math.abs(a*z0+b*z1+c*z2-pz)<=PROBE_COPLANAR)return true;
    }
    return false;
  }
  // Verdeckter Flächenanteil von Dreieck i (gleiche Teilpunkte wie sample(), nur mit inner())
  function innerArea(i,area){
    const o=i*9,m=Math.max(1,Math.min(PROBE_MAX_SUB,Math.ceil(Math.sqrt(area/4)))),w=area/(m*m);
    let h=0;
    for(let a=0;a<m;a++)for(let b=0;a+b<m;b++)for(let flip=0;flip<(a+b<m-1?2:1);flip++){
      const fa=(a+(flip?2:1)/3)/m,fb=(b+(flip?2:1)/3)/m,fc=1-fa-fb;
      if(inner(fa*pos[o]+fb*pos[o+3]+fc*pos[o+6],fa*pos[o+1]+fb*pos[o+4]+fc*pos[o+7],fa*pos[o+2]+fb*pos[o+5]+fc*pos[o+8],i))h+=w;
    }
    return h;
  }
  // Dreieck i in m² Teildreiecke zerlegen und deren Mittelpunkte prüfen; cb(ergebnis, teilfläche)
  function sample(i,area,cb){
    const o=i*9,m=Math.max(1,Math.min(PROBE_MAX_SUB,Math.ceil(Math.sqrt(area/4)))),w=area/(m*m);
    for(let a=0;a<m;a++)for(let b=0;a+b<m;b++)for(let flip=0;flip<(a+b<m-1?2:1);flip++){
      const fa=(a+(flip?2:1)/3)/m,fb=(b+(flip?2:1)/3)/m,fc=1-fa-fb;
      cb(below(fa*pos[o]+fb*pos[o+3]+fc*pos[o+6],fa*pos[o+1]+fb*pos[o+4]+fc*pos[o+7],fa*pos[o+2]+fb*pos[o+5]+fc*pos[o+8],i),w);
    }
  }
  return {mnz,mxz,below,sample,innerArea};
}

// Dreiecke → Analyse-Grundlage (Maße, Winkel je Fläche, Bettkontakt); Bett = tiefster Punkt.
function makeGeom(name,pos){
  const n=pos.length/9;
  if(!n)throw Error('Keine gültigen Dreiecke gefunden');
  let mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];
  for(let i=0;i<pos.length;i+=3){for(let k=0;k<3;k++){const v=pos[i+k];if(v<mn[k])mn[k]=v;if(v>mx[k])mx[k]=v}}
  // per-face data: overhang angle from vertical (90 = flat ceiling, 0 = wall, <0 = faces up), area, "on bed"
  const ang=new Float32Array(n), area=new Float32Array(n), bed=new Uint8Array(n);
  let vol=0,total=0;
  const bedTol=0.2; // everything within the first layer counts as resting on the bed
  for(let i=0;i<n;i++){
    const o=i*9;
    const ax=pos[o],ay=pos[o+1],az=pos[o+2],bx=pos[o+3],by=pos[o+4],bz=pos[o+5],cx=pos[o+6],cy=pos[o+7],cz=pos[o+8];
    const ux=bx-ax,uy=by-ay,uz=bz-az,wx=cx-ax,wy=cy-ay,wz=cz-az;
    const nx=uy*wz-uz*wy,ny=uz*wx-ux*wz,nz=ux*wy-uy*wx;
    const len=Math.hypot(nx,ny,nz);
    area[i]=len/2; total+=len/2;
    const z=len?nz/len:0;
    /* Auf 0,001° gerundet (Absicherung): genau 45° (Fase aus CAD) darf nicht vom Gleitkomma-Rauschen der
       Float32-Koordinaten abhängen (bis ca. 1e-5°). Die Grenze selbst gilt als druckbar (a > th). */
    ang[i]=Math.round((90-Math.acos(Math.max(-1,Math.min(1,-z)))*180/Math.PI)*1e3)/1e3;
    bed[i]=Math.max(az,bz,cz)<=mn[2]+bedTol?1:0;
    vol+=(ax*(by*cz-bz*cy)-ay*(bx*cz-bz*cx)+az*(bx*cy-by*cx))/6;
  }
  let bedArea=0;for(let i=0;i<n;i++)if(bed[i]&&ang[i]>80)bedArea+=area[i];
  // Anteil nach unten zeigender Flächen, der nur Innenfläche ist (zählt nicht als Überhang)
  const hidden=new Float32Array(n);
  if(n>1){const probe=makeDownProbe(pos);for(let i=0;i<n;i++){if(bed[i]||ang[i]<=0||!area[i])continue;hidden[i]=probe.innerArea(i,area[i])/area[i]}}
  return {name,pos,n,ang,area,bed,hidden,total,bedArea,vol:Math.abs(vol),x:mx[0]-mn[0],y:mx[1]-mn[1],z:mx[2]-mn[2],mn,mx};
}

/* Fast waagerechte Decke (> 80°) ab dieser Fläche: immer "needed", auch bei kleinem Gesamtüberhang.
   Eine freie Decke hängt in der Luft und lässt sich nicht durch "Vorschau prüfen" abtun (Hacken_V1.stl liegend:
   277 mm² Überhang, davon 148 mm² Decke, lief durch die 300-mm²-Grenze als "few"). Die Regel wirkt überall, wo
   analyze() genutzt wird (Datenblatt, Teile-Listenbadge, Objekt-Erkennung). Bekannte Grenze: kurze Brücken (< ca. 5 mm) wären druckbar,
   werden hier trotzdem als "needed" gemeldet – lieber eine Stütze zu viel vorgeschlagen als keine. */
const SUPPORT_CEILING_MM2=50;
/* Gesamtüberhang (> th), ab dem "few" endet: max(100 mm², 3 % der Oberfläche). Vorher 300 mm²; dabei
   rutschte der Haken stehend (143 mm², waagerechter Zylinderarm, nur 33 mm² Decke) durch, obwohl Orca
   „schwebende Regionen“ meldete. Der Wert 100 ist ein Erfahrungswert aus diesem einen Fall, kein
   Messwert; wie oft er harmlose Teile zusätzlich meldet, ist nicht an einer Modellsammlung geprüft. */
const SUPPORT_FEW_MAX_MM2=100;

/* Steile Überhänge: Flächen über 60° (von der Senkrechten, wie geom.ang) bis 80°. Darüber sind es fast
   waagerechte Decken – die brauchen Stützen oder werden als Brücke gedruckt. 0,5° Abstand, damit eine 60°-Fläche mit
   Rundungsfehlern nicht zählt. „Deutlich“ ab 100 mm² und 1 % der Oberfläche.
   Anlass: Druckvergleich 2026-12-01 (Snapmaker U1, PLA, 0,2 mm, je ein Druck, nur nach Foto): „Überhang umkehren“
   machte die 65°-Unterseite deutlich gleichmäßiger, bei 55°/60° kein klarer Unterschied.
   Bekannte Grenzen: auch die Decke waagerechter Bohrungen, größere Kugeln (ab etwa 32 mm Durchmesser) und liegende
   Zylinder (bei 50 mm Länge ab etwa 20 mm Durchmesser) liegen in diesem Winkelbereich; mehrere kleine Stellen werden zusammengezählt; die Mindestwerte sind gesetzt,
   nicht gemessen. */
const STEEP_MIN_DEG=60.5,STEEP_MAX_DEG=80,STEEP_MIN_MM2=100,STEEP_MIN_RATIO=0.01,STEEP_BED_ZONE_MM=1;
function steepOverhang(geom){
  if(!geom)return null;
  let area=0;
  for(let i=0;i<geom.n;i++){
    const a=geom.ang[i];
    if(geom.bed[i]||a<=STEEP_MIN_DEG||a>STEEP_MAX_DEG)continue;
    // Verrundete Unterkanten ganz im untersten Millimeter liegen praktisch auf dem Bett
    if(geom.pos&&Math.max(geom.pos[i*9+2],geom.pos[i*9+5],geom.pos[i*9+8])<=geom.mn[2]+STEEP_BED_ZONE_MM)continue;
    area+=geom.area[i]*(1-(geom.hidden?geom.hidden[i]:0));
  }
  const ratio=area/Math.max(1,geom.total);
  return {area,ratio,hit:area>=STEEP_MIN_MM2&&ratio>=STEEP_MIN_RATIO};
}

/* Verrundete oder gefaste Unterkanten: Schräge Flächen (bis 70°), die ganz im untersten Millimeter liegen, tragen sich
   auf dem Bett selbst und zählen nicht als Überhang (ähnlich steepOverhang, dort aber bis 80°). Anlass (2026-12-03): Handyhülle aus TPU,
   722 von 1333 mm² Überhang an der Unterkante, „Stützen nötig“, obwohl das Original ohne Stützen druckt.
   Flacher geneigte Flächen (> 70°) zählen auch dort. Bekannte Grenzen: Eine 70°-Schräge von 1 mm Höhe kragt
   bis ca. 2,7 mm aus und wird nicht mehr gemeldet; ein Dreieck, das über 1 mm hinausreicht, zählt ganz (grobe Netze,
   Rundungen ab ca. 3,4 mm Radius bei Schwelle 45°). Die Einfärbung im Modell zeigt die Flächen weiterhin an, und der
   Lage-Vorschlag (orient.js) wendet dieselbe Regel an. */
const SUPPORT_BED_ZONE_MM=1,SUPPORT_BED_ZONE_MAX_DEG=70;
function analyze(geom,th){
  if(!geom)return null;
  let flagged=0,ceiling=0;
  for(let i=0;i<geom.n;i++){
    if(geom.bed[i])continue;
    const a=geom.ang[i];
    if(a<=SUPPORT_BED_ZONE_MAX_DEG&&geom.pos&&Math.max(geom.pos[i*9+2],geom.pos[i*9+5],geom.pos[i*9+8])<=geom.mn[2]+SUPPORT_BED_ZONE_MM+1e-3)continue;
    const ar=geom.area[i]*(1-(geom.hidden?geom.hidden[i]:0));
    if(a>th)flagged+=ar;
    if(a>80)ceiling+=ar;
  }
  const ratio=flagged/Math.max(1,geom.total);
  let level;
  if(flagged<30||ratio<0.002)level='none';
  else if(flagged<Math.max(SUPPORT_FEW_MAX_MM2,0.03*geom.total)&&ceiling<SUPPORT_CEILING_MM2)level='few';
  else level='needed';
  return {th,flagged,ceiling,ratio,level};
}
