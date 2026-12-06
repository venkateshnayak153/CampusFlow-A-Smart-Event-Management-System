// Original abstract posters generated as SVG, so the demo needs no image files or network.
const COLOURS = {
  competition: ['#134e4a', '#2dd4bf'], fest: ['#7c2d12', '#fb923c'], workshop: ['#312e81', '#a5b4fc'],
  seminar: ['#1e3a8a', '#7dd3fc'], sports: ['#14532d', '#86efac'], cultural: ['#701a75', '#f0abfc'], other: ['#334155', '#fcd34d'],
}

export function posterFor(title, type) {
  const [base, accent] = COLOURS[type] || COLOURS.other
  const seed = [...title].reduce((n, c) => n + c.charCodeAt(0), 0)
  const shapes = Array.from({ length: 7 }, (_, i) => {
    const x = (seed * (i + 3) * 37) % 800
    const y = (seed * (i + 5) * 53) % 400
    return `<circle cx="${x}" cy="${y}" r="${30 + ((seed + i * 29) % 90)}" fill="${accent}" opacity="${0.12 + (i % 3) * 0.1}"/>`
  }).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" preserveAspectRatio="xMidYMid slice"><rect width="800" height="400" fill="${base}"/>${shapes}<rect x="60" y="300" width="180" height="10" rx="5" fill="${accent}"/></svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}
