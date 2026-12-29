export const FILTERS = Object.freeze({
  none: 'none', grayscale: 'grayscale(100%)', sepia: 'sepia(80%) saturate(120%)',
  blur: 'blur(2px)', brightness: 'brightness(140%)', contrast: 'contrast(150%)',
  hue: 'hue-rotate(90deg) saturate(150%)', invert: 'invert(100%)', saturate: 'saturate(200%)',
  warm: 'sepia(20%) saturate(120%) hue-rotate(10deg)', cool: 'hue-rotate(180deg) saturate(110%)',
  dramatic: 'contrast(150%) brightness(90%) saturate(130%)'
})
const stopTracks = stream => stream?.getTracks().forEach(track => track.stop())

// Camera start/stop is explicit. A permission request that resolves after cancellation
// is discarded and its tracks are released immediately.
export class CameraSession {
  constructor(device, video) {
    this.device = device
    this.video = video
    this.stream = null
    this.generation = 0
  }
  async start() {
    if (!this.device?.getUserMedia) throw new Error('Camera access requires a supported browser on HTTPS or localhost.')
    const generation = ++this.generation
    const stream = await this.device.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: false })
    if (generation !== this.generation) { stopTracks(stream); return false }
    this.stream = stream
    this.video.srcObject = stream
    try {
      await this.video.play()
      if (generation !== this.generation) return false
      if (!this.video.videoWidth || !this.video.videoHeight) throw new Error('Camera video is not ready. Please retry.')
      return true
    } catch (error) {
      if (generation !== this.generation) return false
      this.stop()
      throw error
    }
  }
  stop() {
    ++this.generation
    stopTracks(this.stream)
    this.stream = null
    this.video.srcObject = null
  }
}

export function takePhoto(video, canvas, filter) {
  if (!video.videoWidth || !video.videoHeight) throw new Error('Camera video is not ready.')
  canvas.width = video.videoWidth
  canvas.height = video.videoHeight
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Photo capture is not supported in this browser.')
  context.filter = FILTERS[filter] || 'none'
  context.drawImage(video, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/png')
}

class PhotoBooth {
  constructor() {
    const byId = id => document.getElementById(id)
    this.video = byId('video'); this.canvas = byId('canvas')
    this.cameraBtn = byId('cameraBtn'); this.captureBtn = byId('captureBtn')
    this.galleryBtn = byId('toggleGallery'); this.gallery = byId('gallery')
    this.galleryGrid = byId('galleryGrid'); this.status = byId('status'); this.countdown = byId('countdown')
    this.camera = new CameraSession(navigator.mediaDevices, this.video)
    this.photos = []
    this.filter = 'none'
    this.captureId = 0
    this.startAttempt = 0
    this.starting = false
    this.capturing = false
    this.ready = false
    this.galleryVisible = false
    this.cameraBtn.addEventListener('click', () => this.toggleCamera())
    this.captureBtn.addEventListener('click', () => this.capture())
    this.galleryBtn.addEventListener('click', () => this.toggleGallery())
    document.querySelectorAll('.filter-btn').forEach(btn => btn.addEventListener('click', () => {
      this.filter = btn.dataset.filter
      document.querySelectorAll('.filter-btn').forEach(option => {
        const active = option === btn
        option.classList.toggle('active', active)
        option.setAttribute('aria-pressed', String(active))
      })
      this.video.style.filter = FILTERS[this.filter] || 'none'
    }))
    window.addEventListener('pagehide', () => this.stopCamera())
    this.renderGallery()
    this.syncControls()
  }
  syncControls() {
    this.cameraBtn.textContent = this.starting ? 'Cancel Camera Request' : this.ready ? 'Stop Camera' : 'Start Camera'
    this.captureBtn.disabled = !this.ready || this.capturing || this.photos.length >= 30
  }
  stopCamera(message = 'Camera stopped. Start it again when you are ready.') {
    this.camera.stop()
    ++this.startAttempt
    ++this.captureId
    this.starting = false; this.capturing = false; this.ready = false
    this.countdown.style.display = 'none'
    this.status.textContent = message
    this.syncControls()
  }
  async toggleCamera() {
    if (this.starting || this.ready) { this.stopCamera(); return }
    this.starting = true
    const attempt = ++this.startAttempt
    const generation = this.camera.generation + 1
    this.status.textContent = 'Waiting for camera access…'
    this.syncControls()
    try {
      const started = await this.camera.start()
      if (!started || generation !== this.camera.generation) return
      this.ready = true
      for (const track of this.camera.stream.getTracks()) track.addEventListener('ended', () => {
        if (this.camera.generation === generation) this.stopCamera('Camera disconnected. You can retry.')
      }, { once: true })
      this.status.textContent = 'Camera ready! Choose a filter and capture a photo.'
    } catch (error) {
      if (attempt !== this.startAttempt) return
      this.status.textContent = error.name === 'NotAllowedError'
        ? 'Camera access was denied. Allow access in your browser, then try again.'
        : (error.message || 'Camera unavailable. Please retry.')
    } finally {
      if (attempt === this.startAttempt) this.starting = false
      this.syncControls()
    }
  }
  async capture() {
    if (!this.ready || this.capturing || this.photos.length >= 30) return
    this.capturing = true
    const id = ++this.captureId
    this.syncControls()
    try {
      for (let i=3; i>0; i--) {
        if (id !== this.captureId) return
        this.countdown.textContent = String(i); this.countdown.style.display = 'block'
        await new Promise(resolve => setTimeout(resolve, 1000))
      }
      if (id !== this.captureId || !this.ready) return
      const dataUrl = takePhoto(this.video, this.canvas, this.filter)
      this.photos.push({ id: crypto.randomUUID?.() || String(Date.now()), filter: this.filter, dataUrl })
      this.renderGallery()
      this.status.textContent = this.photos.length >= 30
        ? 'Gallery is full. Download and remove a photo to capture more.'
        : `Photo captured! Total photos: ${this.photos.length}`
    } catch (error) {
      if (id === this.captureId) this.status.textContent = error.message || 'Capture failed. Try again.'
    } finally {
      if (id === this.captureId) {
        this.countdown.style.display = 'none'; this.capturing = false; this.syncControls()
      }
    }
  }
  renderGallery() {
    this.galleryGrid.replaceChildren()
    if (!this.photos.length) {
      const empty = document.createElement('p'); empty.className = 'gallery-empty'
      empty.textContent = 'No photos yet. Capture a photo to see it here.'
      this.galleryGrid.append(empty)
    }
    for (const photo of this.photos) {
      const item = document.createElement('div'); item.className = 'gallery-item'
      const image = document.createElement('img'); image.src = photo.dataUrl; image.alt = `Captured photo — ${photo.filter} filter`
      const actions = document.createElement('div'); actions.className = 'photo-actions'
      const download = document.createElement('button'); download.type = 'button'; download.className = 'download-btn'; download.textContent = 'Download'
      download.addEventListener('click', () => {
        const link = document.createElement('a'); link.download = `photo-booth-${photo.filter}-${photo.id}.png`; link.href = photo.dataUrl; link.click()
      })
      const remove = document.createElement('button'); remove.type = 'button'; remove.className = 'remove-btn'; remove.textContent = 'Remove'
      remove.addEventListener('click', () => {
        this.photos = this.photos.filter(item => item.id !== photo.id); this.renderGallery(); this.syncControls()
        this.status.textContent = 'Photo removed from this session.'
      })
      actions.append(download, remove); item.append(image, actions); this.galleryGrid.append(item)
    }
    this.galleryBtn.textContent = this.galleryVisible ? 'Hide Gallery' : `View Gallery (${this.photos.length})`
    this.galleryBtn.setAttribute('aria-expanded', String(this.galleryVisible))
  }
  toggleGallery() {
    this.galleryVisible = !this.galleryVisible
    this.gallery.classList.toggle('active', this.galleryVisible)
    this.renderGallery()
  }
}
if (typeof window !== 'undefined') window.addEventListener('DOMContentLoaded', () => new PhotoBooth())
