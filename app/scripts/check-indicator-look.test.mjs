import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  BAND_THRESHOLD,
  SPARK_SAME,
  bandCenter,
  outerRadius,
  sameShareBlurred,
  judgeLook
} from './indicator-look/judge.mjs'

const W = 20
const H = 10
const blank = (w = W, h = H, v = 255) => Buffer.alloc(w * h * 4, v)
const paint = (buf, w, x, y, v) => {
  const i = (y * w + x) * 4
  buf[i] = buf[i + 1] = buf[i + 2] = v
}

test('bandCenter ignores antialiasing-level differences and finds the band column', () => {
  const still = blank()
  const noise = blank()
  for (let x = 0; x < W; x++) paint(noise, W, x, 5, 255 - BAND_THRESHOLD)
  assert.equal(bandCenter(noise, still, W, H), null)
  const band = blank()
  for (let y = 0; y < H; y++) paint(band, W, 14, y, 0)
  assert.equal(bandCenter(band, still, W, H), 14)
})

test('outerRadius measures drawn pixels right of centre', () => {
  const f = blank()
  for (let x = 10; x <= 16; x++) paint(f, W, x, 5, 100)
  assert.equal(outerRadius(f, W, H, [255, 255, 255]), 6)
})

test('blurred comparison passes edge antialiasing but fails a 1px shift of a mark', () => {
  const w = 40
  const h = 40
  const mark = (dx, edge) => {
    const b = blank(w, h)
    for (let y = 15; y < 25; y++) for (let x = 15 + dx; x < 25 + dx; x++) paint(b, w, x, y, 20)
    if (edge) for (let y = 15; y < 25; y++) paint(b, w, 25 + dx, y, 235)
    return b
  }
  assert.ok(sameShareBlurred(mark(0, false), mark(0, true), w, h) >= SPARK_SAME)
  assert.ok(sameShareBlurred(mark(0, false), mark(1, false), w, h) < SPARK_SAME)
})

test('judgeLook: band absent in both is a match; a band in only one fails', () => {
  const frame = blank()
  const shot = (band) => ({
    shimmer: { 200: band ?? frame },
    beacon: {},
    spark: {},
    still: frame,
    reduced: frame,
    ink2: frame,
    background: [255, 255, 255],
    width: { shimmer: W, beacon: W, spark: W },
    height: { shimmer: H, beacon: H, spark: H }
  })
  assert.equal(judgeLook(shot(), shot()).pass, true)
  const band = blank()
  for (let y = 0; y < H; y++) paint(band, W, 3, y, 0)
  assert.equal(judgeLook(shot(), shot(band)).pass, false)
})
