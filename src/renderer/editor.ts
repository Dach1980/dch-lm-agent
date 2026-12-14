import {diffLines} from 'diff'
import type {State} from './quality'

export function changes(before:string,after:string){
 return diffLines(before,after,{maxEditLength:2000,timeout:300})
}
export function edited(state:State,raw:string):State{
 const draft=raw.trim()
 if(!draft||draft===state.draft.trim())throw Error('Введите изменённый текст')
 if(new TextEncoder().encode(draft).length>48000)throw Error('Превышен размер 48 КБ')
 return {...state,draft,stage:'После редактирования',review:undefined,reviewOnly:true,
   stats:[],issues:[],seen:[],chunks:undefined,revisions:[...(state.revisions||[]),state.draft]}
}
