export type SourceLocator={path:string;revision:string;kind:'lines'|'page'|'paragraphs'|'cells';start:number;end?:number;section?:string;sheet?:string;cell?:string;url?:string;sourceProject?:string;sourceTitle?:string}
export type ProjectExcerpt={text:string;locator:SourceLocator}
export type ProjectContext={members?:{id:string;stamp:string;revision:string}[];stamp:string;title:string;excerpts:ProjectExcerpt[];notes:string[];warnings:string[];revision:string}
export type ProjectInfo={id:string;title:string;kind:'folder'|'github'|'combined';location:string;notes:{id:string;text:string}[]}
