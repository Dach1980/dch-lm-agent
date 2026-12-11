import { describe, it, expect } from 'vitest'
import { fromWslPath, toWslPath } from './wslpaths'

describe('toWslPath', () => {
  it('диск → /mnt', () => expect(toWslPath('C:\\Users\\Ann\\proj')).toBe('/mnt/c/Users/Ann/proj'))
  it('корень диска', () => expect(toWslPath('D:\\')).toBe('/mnt/d'))
  it('прямые слэши', () => expect(toWslPath('c:/dev/x')).toBe('/mnt/c/dev/x'))
  it('UNC wsl$', () => expect(toWslPath('\\\\wsl$\\Ubuntu\\home\\ann')).toBe('/home/ann'))
  it('UNC wsl.localhost, корень', () => expect(toWslPath('\\\\wsl.localhost\\Ubuntu')).toBe('/'))
  it('linux-путь не меняется', () => expect(toWslPath('/home/ann')).toBe('/home/ann'))
})
describe('fromWslPath', () => {
  it('/mnt/c → диск', () => expect(fromWslPath('/mnt/c/Users/Ann', 'Ubuntu')).toBe('C:\\Users\\Ann'))
  it('корень диска', () => expect(fromWslPath('/mnt/d', 'Ubuntu')).toBe('D:\\'))
  it('домашняя папка → UNC', () => expect(fromWslPath('/home/ann', 'Ubuntu')).toBe('\\\\wsl.localhost\\Ubuntu\\home\\ann'))
})
