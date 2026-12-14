// Only called on explicit operator input, never on a model response.
export function manualReport(text:string){
 if(!/^\/bionic-report\b/i.test(text))return
 const match=/^\/bionic-report (BIONIC-11[AB])\r?\n([\s\S]+)$/i.exec(text)
 if(!match||!match[2].trim())throw Error('Введите /bionic-report BIONIC-11A или BIONIC-11B и полный Markdown с новой строки.')
 return JSON.stringify({task_id:match[1].toUpperCase(),content:match[2]})
}
