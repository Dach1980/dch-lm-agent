export type SourceLocator={path:string;revision:string;kind:'lines'|'page'|'paragraphs'|'cells';start:number;end?:number;section?:string;sheet?:string;cell?:string;url?:string;sourceProject?:string;sourceTitle?:string;fileStamp?:string}
export type ProjectExcerpt={text:string;locator:SourceLocator}
export type ProjectRetrieval={mode:'ALL_READABLE'|'RANKED'|'EMPTY_INDEX'|'READ_ERRORS'|'NO_MATCH';available:number;readFailures:number;semanticHits?:number}
export type ProjectContext={noSave?:boolean;retrieval?:ProjectRetrieval;thread?:string;followup?:{goal:string;answer:string};members?:{id:string;stamp:string;revision:string}[];stamp:string;title:string;excerpts:ProjectExcerpt[];notes:string[];warnings:string[];revision:string}
export type ProjectInfo={id:string;title:string;kind:'folder'|'file'|'github'|'combined';location:string;notes:{id:string;text:string}[]}
