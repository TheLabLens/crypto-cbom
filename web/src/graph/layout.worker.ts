/// <reference lib="webworker" />
// Runs layoutRings off the main thread and streams its frames back to GraphCanvas.
import { layoutRings, type LayoutInput } from './layout'
const post = (positions: Float32Array, done: boolean, progress: number) =>
  (self as unknown as Worker).postMessage({ positions, done, progress }, [positions.buffer])
self.onmessage = (e: MessageEvent<LayoutInput>) => {
  const positions = layoutRings(e.data, (frame, progress) => post(frame, false, progress))
  post(positions, true, 1)
}
