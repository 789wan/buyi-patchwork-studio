const size = 144
const pitch = 6
const palette = new Map<string, HTMLCanvasElement>()
const relief = new Float32Array(size * size)
const yarns = Array.from({ length: size / pitch }, (_, i) => Math.sin(i * 2.41) * 5.1 + Math.cos(i * 1.21) * 2)
let seed = 4791

for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    const warp = ((Math.floor(x / pitch) + Math.floor(y / pitch)) % 2) === 0
    const strand = warp ? x : y
    const along = warp ? y : x
    const cross = Math.abs((strand % pitch) - (pitch - 1) / 2)
    const roundness = 1 - (cross / (pitch / 2)) ** 1.7
    const crossover = Math.sin(Math.PI * ((along % pitch) + .5) / pitch)
    relief[y * size + x] = (roundness - .52) * 30 + crossover * 4 + yarns[Math.floor(strand / pitch)] +
      Math.sin((strand + along) * 1.72) * 2 + (seed / 4294967296 - .5) * 11
  }
}

export function burlapTileFor(color: string) {
  const cached = palette.get(color)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d')!
  const image = context.createImageData(size, size)
  const [red, green, blue] = [1, 3, 5].map((offset) => Number.parseInt(color.slice(offset, offset + 2), 16))
  for (let i = 0; i < relief.length; i++) {
    const index = i * 4
    image.data[index] = red + relief[i]
    image.data[index + 1] = green + relief[i]
    image.data[index + 2] = blue + relief[i]
    image.data[index + 3] = 255
  }
  context.putImageData(image, 0, 0)
  if (palette.size >= 32) palette.delete(palette.keys().next().value!)
  palette.set(color, canvas)
  return canvas
}
