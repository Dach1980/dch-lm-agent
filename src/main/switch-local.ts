export type LocalTextOnly={host:string;model:string;apiKey:string}
export function switchGooseLocal(s:{baseUrl:string;model:string;apiKey:string}):LocalTextOnly{
 const url=new URL(s.baseUrl)
 if(url.protocol!=='http:'||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||!['/','/v1','/v1/'].includes(url.pathname)||url.username||url.password||url.search||url.hash||!s.model?.trim()||s.model.length>200)
  throw Error('Для Switch выберите модель и локальную LM Studio в настройках профиля')
 return {host:url.origin,model:s.model.trim(),apiKey:s.apiKey||'lm-studio'}
}
export function gooseTextEnvironment(o:LocalTextOnly){
 return {GOOSE_MODE:'chat', GOOSE_PROVIDER:'openai', GOOSE_MODEL:o.model, OPENAI_HOST:o.host,
  OPENAI_BASE_PATH:'v1/chat/completions', OPENAI_API_KEY:o.apiKey, GOOSE_DISABLE_SESSION_NAMING:'true'}
}
export function requireChatMode(r:{modes?:{currentModeId?:string}}){
 if(r.modes?.currentModeId!=='chat')throw Error('Goose ACP не подтвердил Chat Only. Материалы не переданы.')
}
