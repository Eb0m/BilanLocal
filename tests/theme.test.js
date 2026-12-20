import test from 'node:test'
import assert from 'node:assert/strict'
import {createAppearance,themeKey,themePreference,resolvedTheme} from '../src/theme.js'

function fixture(preference,systemDark=false,{blocked=false}={}){
 const root={dataset:{}},meta={},calls=[]
 let callback
 const media={matches:systemDark,addEventListener:(event,listener)=>{assert.equal(event,'change');callback=listener}}
 const values=new Map([[themeKey,preference]])
 const storage={getItem(key){calls.push(['read',key]);if(blocked)throw Error('disabled');return values.get(key)},setItem(key,value){calls.push(['write',key,value]);if(blocked)throw Error('disabled');values.set(key,value)}}
 const appearance=createAppearance({root,meta,media,storage})
 return {root,meta,appearance,calls,values,system(dark){media.matches=dark;callback()}}
}
test('Theme defaults to the system and updates without reload',()=>{
 const f=fixture(undefined)
 assert.equal(f.appearance.preference,'system');assert.equal(f.root.dataset.theme,'light');assert.equal(f.meta.content,'#f6f9ff')
 f.system(true);assert.equal(f.root.dataset.theme,'dark');assert.equal(f.meta.content,'#0c111b')
 f.system(false);assert.equal(f.root.dataset.theme,'light');assert.deepEqual(f.calls,[['read',themeKey]])
})
test('Manual choice overrides the system until automatic mode is restored',()=>{
 const f=fixture('dark')
 assert.equal(f.root.dataset.theme,'dark')
 f.system(false);assert.equal(f.root.dataset.theme,'dark')
 f.appearance.set('light');f.system(true);assert.equal(f.root.dataset.theme,'light')
 assert.equal(f.values.get(themeKey),'light')
 f.appearance.set('system');assert.equal(f.root.dataset.theme,'dark');assert.equal(f.values.get(themeKey),'system')
 assert.equal(fixture('light',true).root.dataset.theme,'light')
 assert.equal(fixture('dark',false).root.dataset.theme,'dark')
 assert.ok(f.calls.every(([,key])=>key===themeKey))
})
test('Invalid or unavailable storage falls back safely, with working session preference',()=>{
 assert.equal(themePreference('bad'),'system');assert.equal(resolvedTheme(null,true),'dark')
 const f=fixture('bad',true,{blocked:true});assert.equal(f.root.dataset.theme,'dark')
 f.appearance.set('light');assert.equal(f.root.dataset.theme,'light')
 f.system(true);assert.equal(f.root.dataset.theme,'light')
 f.appearance.set('system');assert.equal(f.root.dataset.theme,'dark')
})
