import {test} from 'node:test'
import assert from 'node:assert/strict'
import {parseAudiogram,threshold,pointCount,projectPoint,audioDate} from '../src/audiogram.js'
test('audiogramme : colonnes OD/OG, zéro et date',()=>{
 const p=parseAudiogram("Date de l'examen : 14/02/2025\n| Fréquence (Hz) | OD (dB HL) | OG (dB HL) |\n|---|---|---|\n|250|0|15|\n|500|10|—|\n|1000|-5|20|")
 assert.equal(p.date,'2025-02-14');assert.equal(p.rows[250].right,0);assert.equal(p.rows[500].left,undefined);assert.equal(p.rows[1000].right,-5);assert.equal(pointCount(p.rows),5)
})
test('colonnes inversées et table explicite seulement',()=>{
 const p=parseAudiogram('Fréquence | OG | OD\n500 | 10 | 20')
 assert.deepEqual(p.rows,{500:{right:20,left:10}})
 assert.equal(pointCount(parseAudiogram('250 500 1000 2000\n10 20 30 40').rows),0)
})
test('osseuse, masquage, conflit de dates ou de mesures',()=>{
 assert.equal(pointCount(parseAudiogram('Conduction osseuse\nHz | OD | OG\n500 | 10 | 20').rows),0)
 const p=parseAudiogram("Date de l'examen : 2025-01-01\nHz | OD | OG\n500 | 10 | 20\n500 | 15 | 20")
 assert.equal(p.rows[500].right,undefined);assert.equal(p.rows[500].left,20)
 assert.equal(parseAudiogram("Date de l'examen : 2025-01-01\nHz | OD | OG\n500 | 10 | 20\nDate de l'examen : 2025-01-02").conflict,true)
})
test('bornes / date invalide / absence de réponse',()=>{
 assert.equal(audioDate('31/02/2025'),'')
 for(const v of ['NR','100+','',null,'121','-11'])assert.equal(threshold(v),null)
 assert.equal(threshold('0'),0);assert.equal(threshold('−5'),-5)
})
test('pointage calibré logarithmique et rejet hors grille',()=>{
 const a={x:.1,y:.1},b={x:.9,y:.9}
 assert.deepEqual(projectPoint(a,b,{x:.42,y:.34},250,8000,0,100),{frequency:1000,db:30})
 assert.equal(projectPoint(a,b,{x:.99,y:.99},250,8000,0,100),null)
 assert.equal(projectPoint(a,b,{x:.15,y:.5},250,8000,0,100),null)
})
