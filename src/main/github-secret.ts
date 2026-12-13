import {profileDir} from './profile'
import {app,safeStorage} from 'electron'
import fs from 'node:fs'
import path from 'node:path'
const file=()=>path.join(profileDir(),'github-token.enc')
function available(){return process.platform==='win32' && safeStorage.isEncryptionAvailable()}
export function setGithubToken(token:unknown){
  if(typeof token!=='string'||token.length>512||!/^(github_pat_|ghp_)[A-Za-z0-9_]+$/.test(token)) throw new Error('Нужен GitHub PAT')
  if(!available()) throw new Error('Защищённое хранилище Windows недоступно')
  fs.mkdirSync(path.dirname(file()),{recursive:true})
  fs.writeFileSync(file(),safeStorage.encryptString(token),{mode:0o600})
}
export function githubToken(){
  if(!available()||!fs.existsSync(file())) throw new Error('GitHub токен не настроен')
  return safeStorage.decryptString(fs.readFileSync(file()))
}
export function hasGithubToken(){try{return !!githubToken()}catch{return false}}
export function clearGithubToken(){fs.rmSync(file(),{force:true})}
