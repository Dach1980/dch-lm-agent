import {createHash} from 'node:crypto'
import {request,target,type GitTarget} from './github'

export type BlobEntry={path:string;sha:string;size:number}
const oid=/^[a-f0-9]{40}$/
const leafHash=(b:Buffer)=>createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')

export async function snapshotHead(s:GitTarget,token:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const base=target(s),r=await request(base+'/commits/'+encodeURIComponent(s.githubBranch),token,signal,undefined,fetcher)
 if(!oid.test(r?.sha??'')||!oid.test(r?.commit?.tree?.sha??''))throw Error('GITHUB_HEAD_UNVERIFIED')
 return {rev:r.sha as string,tree:r.commit.tree.sha as string,base}
}

export async function snapshotTree(head:Awaited<ReturnType<typeof snapshotHead>>,token:string,signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<BlobEntry[]>{
 const r=await request(head.base+'/git/trees/'+head.tree+'?recursive=1',token,signal,undefined,fetcher)
 if(r?.sha!==head.tree||r.truncated||!Array.isArray(r.tree)||r.tree.length>100_000)throw Error('GITHUB_TREE_INCOMPLETE')
 const rows=r.tree as (BlobEntry&{type:string;mode:string})[]
 return rows.filter(e=>e?.type==='blob'&&typeof e.path==='string'&&['100644','100755'].includes(e.mode)&&typeof e.sha==='string'&&oid.test(e.sha)&&Number.isSafeInteger(e.size)&&e.size>=0)
  .map(({path,sha,size})=>({path,sha,size}))
}

export async function snapshotBlob(head:Awaited<ReturnType<typeof snapshotHead>>,entry:BlobEntry,maxBytes:number,token:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 if(!oid.test(entry.sha)||!Number.isSafeInteger(entry.size)||entry.size<0||entry.size>maxBytes)throw Error('SOURCE_SIZE_LIMIT')
 const b=await request(head.base+'/git/blobs/'+entry.sha,token,signal,undefined,fetcher)
 if(b?.sha!==entry.sha||b.encoding!=='base64'||typeof b.content!=='string'||b.content.length>Math.ceil(maxBytes*1.5))throw Error('GITHUB_BLOB_INVALID')
 const bytes=Buffer.from(b.content,'base64')
 if(bytes.length!==entry.size||leafHash(bytes)!==entry.sha)throw Error('GITHUB_BLOB_MISMATCH')
 return bytes
}
