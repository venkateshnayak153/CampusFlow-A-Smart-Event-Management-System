import { formatDate, formatRange } from './format.js'

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image()
  img.onload = () => resolve(img)
  img.onerror = () => reject(new Error('The QR image could not be read.'))
  img.src = src
})

/** Draws the ticket (with the server's QR image) to a PNG and downloads it. */
export async function downloadTicket({ event, studentName, qrPngDataUrl }) {
  const qr = await loadImage(qrPngDataUrl)
  const canvas = document.createElement('canvas')
  canvas.width = 700
  canvas.height = 900
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 700, 900)
  ctx.fillStyle = '#0f766e'
  ctx.fillRect(0, 0, 700, 90)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 32px sans-serif'
  ctx.fillText('CampusFlow Ticket', 40, 57)
  ctx.fillStyle = '#111827'
  const lines = [event.title, studentName, formatDate(event.start), formatRange(event.start, event.end), event.venueName || event.venue?.name || '']
  lines.forEach((line, i) => {
    ctx.font = i === 0 ? 'bold 30px sans-serif' : '24px sans-serif'
    ctx.fillText(String(line), 40, 155 + i * 48, 620)
  })
  ctx.drawImage(qr, 150, 420, 400, 400)
  const link = document.createElement('a')
  link.href = canvas.toDataURL('image/png')
  link.download = `ticket-${String(event.title).replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`
  link.click()
}
