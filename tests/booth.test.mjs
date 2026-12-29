import test from 'node:test'
import assert from 'node:assert/strict'
import { CameraSession, takePhoto, FILTERS } from '../booth.mjs'
const video = () => ({ srcObject: null, videoWidth: 640, videoHeight: 480, play: async () => {} })
const stream = () => { const track = { stopped: false, stop() { this.stopped = true } }; return { track, getTracks: () => [track] } }
test('explicit camera start requests video only and stop releases the track', async () => {
  const v = video(), s = stream()
  const c = new CameraSession({ async getUserMedia(config) { assert.equal(config.audio, false); return s } }, v)
  assert.equal(await c.start(), true); assert.equal(v.srcObject, s)
  c.stop(); assert.equal(s.track.stopped, true); assert.equal(v.srcObject, null)
})
test('a late permission grant is released after the user cancels', async () => {
  const v = video(), s = stream(); let resolve
  const c = new CameraSession({ getUserMedia: () => new Promise(r => { resolve = r }) }, v)
  const pending = c.start(); c.stop(); resolve(s)
  assert.equal(await pending, false); assert.equal(s.track.stopped, true); assert.equal(v.srcObject, null)
})
test('failed playback releases acquired media', async () => {
  const v = video(), s = stream(); v.play = async () => { throw Error('playback') }
  const c = new CameraSession({ getUserMedia: async () => s }, v)
  await assert.rejects(c.start(), /playback/); assert.equal(s.track.stopped, true)
})
test('missing camera produces a useful error', async () => {
  await assert.rejects(new CameraSession(undefined, video()).start(), /HTTPS or localhost/)
})
test('photo capture uses the actual video dimensions and selected filter', () => {
  const v = video(), ctx = { drawImage(...args) { assert.deepEqual(args, [v,0,0,640,480]) } }
  const c = { getContext: () => ctx, toDataURL: type => { assert.equal(type,'image/png'); return 'data:image/png;base64,aA==' } }
  assert.equal(takePhoto(v,c,'sepia'),'data:image/png;base64,aA==')
  assert.equal(ctx.filter,FILTERS.sepia); assert.equal(c.width,640); assert.equal(c.height,480)
  assert.throws(() => takePhoto({...v,videoWidth:0},c,'none'),/not ready/)
})
