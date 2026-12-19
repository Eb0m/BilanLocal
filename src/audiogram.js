// Audiometric thresholds, not a medical assessment. Only explicit air-conduction
// dB HL values are transcribed; do not infer missing data or interpret hearing.
export const frequencies=[125,250,500,750,1000,1500,2000,3000,4000,6000,8000]
export const standardFrequencies=[250,500,1000,2000,4000,8000]
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe').toLowerCase().trim()
export function threshold(raw){
 const s=String(raw??'').trim().replace('−','-').replace(',','.')
 if(!/^-?\d+(?:\.\d+)?$/.test(s))return null
 const v=Number(s);return v>=-10&&v<=120?v:null
}
export function audioDate(raw){
 const s=String(raw||'').trim(),m=s.match(/^(\d{4})-(\d{2})-(\d{2})$|^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/)
 if(!m)return ''
 const d=m[1]?s:m[6]+'-'+m[5].padStart(2,'0')+'-'+m[4].padStart(2,'0')
 const date=new Date(d+'T00:00:00Z')
 return !isNaN(date)&&date.toISOString().slice(0,10)===d?d:''
}
const ear=s=>/^(?:od|droite|oreille droite|right|right ear|r)(?:\s*\(?db\s*hl\)?)?$/.test(norm(s))?'right':/^(?:og|gauche|oreille gauche|left|left ear|l)(?:\s*\(?db\s*hl\)?)?$/.test(norm(s))?'left':''
// A deliberately strict parser for a labelled 3-column table, never for a graph.
export function parseAudiogram(text){
 const warnings=[],rows={},duplicates=new Set(),dates=new Set()
 let header=null,skipped=0
 const parts=String(text).split('\f')
 for(const page of parts){
  header=null
  const p=norm(page)
  if(/\b(?:conduction osseuse|bone conduction|osseuse|masque(?:e|es|s)?|masked|vocale|speech audiometry|db\s*spl|absence de reponse|no response)\b/.test(p)){
   warnings.push('Conduction, masquage, unités ou type d’examen potentiellement ambigus : recopiez uniquement les véritables seuils tonals aériens en dB HL après vérification.');continue
  }
  for(const raw of page.split(/\r?\n/)){
   const line=raw.replace(/[*_]/g,'').trim()
   if(!line||/^[| :\-]+$/.test(line)||/^```/.test(line))continue
   const d=line.match(/(?:date\s+(?:de\s+l[’']examen|du\s+(?:test|bilan)|de\s+l[’']audiogramme)|examen\s+du)\s*[:\-]?\s*(\d{4}-\d{2}-\d{2}|\d{1,2}[/.]\d{1,2}[/.]\d{4})/i)
   if(d){const v=audioDate(d[1]);if(v)dates.add(v);continue}
   let cols=/[|;\t]/.test(line)?line.replace(/^\||\|$/g,'').split(/\s*[|;\t]\s*/):null
   if(!cols){
    const h=norm(line).match(/^(?:frequence|frequency|hz)(?:\s*\(?hz\)?)?\s+(oreille droite|oreille gauche|droite|gauche|right ear|left ear|od|og|right|left)(?:\s*\(?db\s*hl\)?)?\s+(oreille droite|oreille gauche|droite|gauche|right ear|left ear|od|og|right|left)(?:\s*\(?db\s*hl\)?)?$/)
    if(h)cols=['Fréquence',h[1],h[2]]
    else if(header&&/^\d{3,4}\s+(?:(?:-?\d+(?:[.,]\d+)?)|—|NR)\s+(?:(?:-?\d+(?:[.,]\d+)?)|—|NR)$/i.test(line))cols=line.split(/\s+/)
   }
   if(!cols||cols.length!==3){if(header)skipped++;continue}
   if(/^(?:frequence|frequency|hz)(?:\s*\(?hz\)?)?$/.test(norm(cols[0]))){
    const a=ear(cols[1]),b=ear(cols[2])
    if(a&&b&&a!==b){header=[a,b];continue}
    header=null;warnings.push('En-têtes des oreilles non reconnus.');continue
   }
   if(!header){skipped++;continue}
   const f=Number(cols[0].trim().replace(/\s*hz$/i,''))
   if(!frequencies.includes(f)){skipped++;continue}
   let hasValue=false
   if(!rows[f])rows[f]={}
   for(let i=1;i<=2;i++){
    const v=threshold(cols[i]),side=header[i-1],key=f+'-'+side
    if(v===null){if(!/^(?:\s*|—|-|NR|non teste)$/i.test(norm(cols[i])))skipped++;continue}
    hasValue=true
    if(duplicates.has(key))continue
    if(rows[f][side]!=null&&rows[f][side]!==v){delete rows[f][side];duplicates.add(key);warnings.push('Valeurs contradictoires pour '+f+' Hz ('+(side==='right'?'OD':'OG')+'). À compléter manuellement.')}
    else rows[f][side]=v
   }
   if(!hasValue)skipped++
  }
 }
 if(dates.size>1){warnings.push('Plusieurs dates d’examen : séparez les audiogrammes.');return {rows:{},date:'',warnings:[...new Set(warnings)],skipped,conflict:true}}
 for(const f of Object.keys(rows))if(!Object.keys(rows[f]).length)delete rows[f]
 if(skipped)warnings.push('Certaines lignes n’ont pas été reconnues. Comparez au document original.')
 return {rows,date:[...dates][0]||'',warnings:[...new Set(warnings)],skipped}
}
export const pointCount=rows=>Object.values(rows).reduce((n,r)=>n+['right','left'].filter(k=>threshold(r[k])!==null).length,0)
export function projectPoint(a,b,p,lowHz,highHz,topDb,bottomDb){
 if(!a||!b||b.x-a.x<.07||b.y-a.y<.07||!frequencies.includes(lowHz)||!frequencies.includes(highHz)||highHz<=lowHz||threshold(topDb)===null||threshold(bottomDb)===null||bottomDb<=topDb)return null
 const tx=(p.x-a.x)/(b.x-a.x),ty=(p.y-a.y)/(b.y-a.y)
 if(tx<-.025||tx>1.025||ty<-.025||ty>1.025)return null
 const hz=lowHz*Math.pow(highHz/lowHz,tx)
 const available=frequencies.filter(f=>f>=lowHz&&f<=highHz)
 const frequency=available.reduce((best,f)=>Math.abs(Math.log2(f/hz))<Math.abs(Math.log2(best/hz))?f:best,available[0])
 if(Math.abs(Math.log2(frequency/hz))>.16)return null
 const db=Math.round((topDb+ty*(bottomDb-topDb))/5)*5
 if(threshold(db)===null)return null
 return {frequency,db}
}
// A standard, original graphical representation for local review and PNG export.
export function drawAudiogram(canvas,rows,date,{exporting=false}={}){
 const w=exporting?1800:1000,h=exporting?1400:690
 canvas.width=w;canvas.height=h
 const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,w,h)
 const scale=w/1000,margin={l:91*scale,r:44*scale,t:(exporting?159:100)*scale,b:(exporting?135:68)*scale}
 const L=margin.l,R=w-margin.r,T=margin.t,B=h-margin.b
 const valid=frequencies.filter(f=>rows[f]&&['right','left'].some(k=>threshold(rows[f][k])!==null))
 const ticks=valid.includes(125)?[125,...standardFrequencies]:standardFrequencies
 const lo=ticks[0],hi=ticks.at(-1),left=lo/Math.pow(2,.14),right=hi*Math.pow(2,.14)
 const x=f=>L+(Math.log2(f/left)/Math.log2(right/left))*(R-L)
 const y=db=>T+(db+10)/130*(B-T)
 const write=(text,xx,yy,size=15,align='center',color='#182332',bold=false)=>{c.fillStyle=color;c.font=(bold?'600 ':'')+size*scale+'px Arial,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(String(text),xx,yy)}
 write('Audiogramme tonal',w/2,24*scale,22,'center','#182332',true)
 write('Conduction aérienne · dB HL'+(date?' · '+date.split('-').reverse().join('/'):''),
 w/2,51*scale,15)
 const rightColor='#b71c32',leftColor='#1556b8'
 const mark=(side,xx,yy,size)=>{c.strokeStyle=side==='right'?rightColor:leftColor;c.lineWidth=2.2*scale;c.beginPath();if(side==='right'){c.fillStyle='#fff';c.arc(xx,yy,size,0,2*Math.PI);c.fill();c.stroke()}else{c.moveTo(xx-size,yy-size);c.lineTo(xx+size,yy+size);c.moveTo(xx+size,yy-size);c.lineTo(xx-size,yy+size);c.stroke()}}
 mark('right',w*.22,75*scale,5*scale);write('Droite (OD)',w*.22+12*scale,75*scale,14,'left',rightColor,true)
 mark('left',w*.61,75*scale,5*scale);write('Gauche (OG)',w*.61+12*scale,75*scale,14,'left',leftColor,true)
 if(exporting)write('Copie personnelle transcrite · vérifier avec le document original',w/2,111*scale,14)
 c.lineWidth=.8*scale;c.strokeStyle='#c2cbd8'
 for(let db=-10;db<=120;db+=10){c.beginPath();c.moveTo(L,y(db));c.lineTo(R,y(db));c.stroke();write(db,L-10*scale,y(db),15,'right')}
 for(const f of ticks){c.beginPath();c.moveTo(x(f),T);c.lineTo(x(f),B);c.stroke();write(f,x(f),B+17*scale,14)}
 for(const f of valid.filter(f=>!ticks.includes(f))){c.strokeStyle='#d9e1eb';c.setLineDash([4*scale,3*scale]);c.beginPath();c.moveTo(x(f),T);c.lineTo(x(f),B);c.stroke();c.setLineDash([]);write(f,x(f),B+34*scale,11)}
 c.strokeStyle='#334155';c.lineWidth=1.2*scale;c.strokeRect(L,T,R-L,B-T)
 c.save();c.translate(20*scale,(T+B)/2);c.rotate(-Math.PI/2);write('Seuil auditif (dB HL)',0,0,16);c.restore()
 write('Fréquence (Hz)',(L+R)/2,B+51*scale,16)
 for(const side of ['right','left']){
  const points=valid.filter(f=>threshold(rows[f][side])!==null).map(f=>[x(f),y(threshold(rows[f][side]))])
  c.strokeStyle=side==='right'?rightColor:leftColor;c.lineWidth=2.1*scale;c.beginPath();points.forEach(([xx,yy],i)=>i?c.lineTo(xx,yy):c.moveTo(xx,yy));c.stroke()
  points.forEach(([xx,yy])=>mark(side,xx,yy,5.4*scale))
 }
 if(exporting)write('BilanLocal — données déclarées par l’utilisateur, non certifiées',w/2,h-22*scale,13)
}
