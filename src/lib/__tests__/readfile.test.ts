import { describe, expect, it } from 'vitest'
import { readFile } from '../readfile'

/** A file whose bytes arrive in the given pieces, as one kept in a cloud drive does */
function slowFile(pieces: number[][], fail = false): File {
  const file = new File([new Uint8Array(pieces.flat())], 'x.zip')
  file.stream = () =>
    new ReadableStream({
      start(c) {
        for (const p of pieces) c.enqueue(new Uint8Array(p))
        if (!fail) c.close()
      },
      pull(c) {
        if (fail) c.error(new DOMException('gone', 'NotReadableError'))
      },
    }) as ReturnType<File['stream']>
  return file
}

describe('readFile', () => {
  it('returns every byte in order and says how much has arrived', async () => {
    const told: number[] = []
    const bytes = await readFile(slowFile([[1], [2, 3], [4]]), (p) => told.push(p))
    expect([...bytes]).toEqual([1, 2, 3, 4])
    expect(told).toEqual([0, 25, 75, 100])
  })
  it('reads an empty file', async () => {
    expect((await readFile(new File([], 'x'))).length).toBe(0)
  })
  it('says what to do when a cloud file cannot be fetched', async () => {
    await expect(readFile(slowFile([], true))).rejects.toThrow('download it to this device first')
  })
  it('refuses a file that ends early or runs past its size, instead of returning damaged bytes', async () => {
    for (const size of [5, 3]) {
      const file = slowFile([[1, 2], [3, 4]])
      Object.defineProperty(file, 'size', { value: size })
      await expect(readFile(file)).rejects.toThrow('download it to this device first')
    }
  })
})
