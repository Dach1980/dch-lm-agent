export type Revision={path:string;sha:string;review?:{sha:string}}
export function revision(j:Revision){
 return JSON.stringify([j.path,j.sha,j.review?.sha??''])
}
export function eligible(j:Revision & {attempted?:boolean;state:{stage:string};uncertain?:boolean},folder:string){
 return !!folder&&j.path.startsWith(folder)&&!j.uncertain&&!j.attempted&&j.state.stage==='Новое'
}
export function inScope(folder:string,paths:string[]){
 if(!/^docs\/(audit\/)?tasks\/(?:[A-Za-z0-9_-]+\/)+$/.test(folder))return false
 return paths.length>0&&paths.every(p=>p.startsWith(folder)||p.startsWith(folder.replace('/tasks/','/reviews/')))
}
