declare module 'snowball-stemmers' {
  export function newStemmer(language:'russian'|'english'):{stem(word:string):string}
}
declare module 'stopword' {
  export const eng:string[]
  export const rus:string[]
}
