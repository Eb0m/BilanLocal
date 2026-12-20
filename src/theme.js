// A single independent preference. No health information is read or written.
export const themeKey='BilanLocal.appearance.v1'
export const themePreference=value=>['light','dark','system'].includes(value)?value:'system'
export const resolvedTheme=(preference,systemDark)=>themePreference(preference)==='system'?(systemDark?'dark':'light'):preference
export function createAppearance({root,meta,media,storage}){
 let preference='system'
 try{preference=themePreference(storage?.getItem(themeKey))}catch{}
 function apply(){
  const theme=resolvedTheme(preference,media.matches)
  root.dataset.theme=theme
  if(meta)meta.content=theme==='dark'?'#0c111b':'#f6f9ff'
  return theme
 }
 function set(value){
  preference=themePreference(value)
  try{storage?.setItem(themeKey,preference)}catch{}
  return apply()
 }
 apply()
 if(media.addEventListener)media.addEventListener('change',apply)
 else media.addListener?.(apply)
 return {get preference(){return preference},set}
}
// Executed before the stylesheet and body to avoid flashing the wrong theme.
export function browserAppearance(){
 let storage
 try{storage=window.localStorage}catch{}
 return createAppearance({root:document.documentElement,meta:document.querySelector('meta[name=theme-color]'),media:window.matchMedia('(prefers-color-scheme: dark)'),storage})
}
