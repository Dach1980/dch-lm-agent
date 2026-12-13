const busy=new Set<string>()
export async function exclusive<T>(key:string,fn:()=>Promise<T>){
 if(busy.has(key))throw Error('Модель уже занята. Повторите после завершения запроса.')
 busy.add(key)
 try{return await fn()}finally{busy.delete(key)}
}
