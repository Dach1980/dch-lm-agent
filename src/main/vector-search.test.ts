import {it,expect} from 'vitest'
import {cosine,embeddingUrl} from './vector-search'
it('ranks equal vectors highest',()=>{expect(cosine([1,0],[1,0])).toBe(1);expect(cosine([1,0],[0,1])).toBe(0)})
it('rejects dimension mismatch and zero norm',()=>{expect(()=>cosine([1],[1,2])).toThrow();expect(()=>cosine([0],[1])).toThrow()})
it('rejects remote embeddings',()=>expect(()=>embeddingUrl('https://example.com/v1')).toThrow())
it('uses local endpoint',()=>expect(embeddingUrl('http://127.0.0.1:1234/v1').href).toBe('http://127.0.0.1:1234/v1/embeddings'))
