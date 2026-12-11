import { describe, expect, it } from 'vitest'
import { chartData } from './chart'
describe('chart validation', () => {
  it('accepts numeric values', () => expect(chartData('{"title":"A","items":[{"label":"B","value":0}]}')).not.toBeNull())
  it('rejects negative numbers', () => expect(chartData('{"title":"A","items":[{"label":"B","value":-1}]}')).toBeNull())
  it('rejects non numeric values', () => expect(chartData('{"title":"A","items":[{"label":"B","value":"1"}]}')).toBeNull())
})
