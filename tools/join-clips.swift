// Dev-only (not deployed): joins the AI clips into about-video/journey.mp4 with a dissolve at each joint.
// Build and run (macOS, no ffmpeg needed):
//   swiftc -O -o /tmp/join tools/join-clips.swift
//   (output size defaults to 1280x720; override with W=1920 H=1080 in the environment)
//   /tmp/join about-video/journey.mp4 3500000 12 "../Video clips/Clip1.mp4" "../Video clips/Clip2.mp4" "../Video clips/Clip3.mp4"
import AVFoundation
import CoreImage
import CoreVideo
// usage: join <out.mp4> <bitrate> <overlapFrames> <clip1> <clip2> ...
let a = CommandLine.arguments
let out = URL(fileURLWithPath: a[1]); let bitrate = Int(a[2])!; let N = Int(a[3])!
let clips = Array(a[4...])
let env = ProcessInfo.processInfo.environment
let W = Int(env["W"] ?? "1280")!, H = Int(env["H"] ?? "720")!, FPS: Int32 = 24
try? FileManager.default.removeItem(at: out)
let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: W, AVVideoHeightKey: H,
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: bitrate, AVVideoMaxKeyFrameIntervalKey: 6,
    AVVideoAllowFrameReorderingKey: false,
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel] as [String: Any]])
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA, kCVPixelBufferWidthKey as String: W, kCVPixelBufferHeightKey as String: H])
writer.add(input); writer.shouldOptimizeForNetworkUse = true
writer.startWriting(); writer.startSession(atSourceTime: .zero)
let ctx = CIContext()
func newBuf() -> CVPixelBuffer {
  var b: CVPixelBuffer?
  CVPixelBufferCreate(nil, W, H, kCVPixelFormatType_32BGRA, [kCVPixelBufferIOSurfacePropertiesKey as String: [:]] as CFDictionary, &b)
  return b!
}
func copy(_ s: CVPixelBuffer) -> CVPixelBuffer { let d = newBuf(); ctx.render(CIImage(cvPixelBuffer: s), to: d); return d }
func blend(_ x: CVPixelBuffer, _ y: CVPixelBuffer, _ t: Double) -> CVPixelBuffer {
  let f = CIFilter(name: "CIDissolveTransition")!
  f.setValue(CIImage(cvPixelBuffer: x), forKey: kCIInputImageKey)
  f.setValue(CIImage(cvPixelBuffer: y), forKey: kCIInputTargetImageKey)
  f.setValue(t, forKey: kCIInputTimeKey)
  let d = newBuf(); ctx.render(f.outputImage!, to: d); return d
}
var idx = 0
func write(_ b: CVPixelBuffer) {
  while !input.isReadyForMoreMediaData { usleep(2000) }
  adaptor.append(b, withPresentationTime: CMTime(value: CMTimeValue(idx), timescale: FPS)); idx += 1
}
var fifo: [CVPixelBuffer] = []
for (k, path) in clips.enumerated() {
  let asset = AVURLAsset(url: URL(fileURLWithPath: path))
  let track = asset.tracks(withMediaType: .video)[0]
  let reader = try AVAssetReader(asset: asset)
  let ro = AVAssetReaderTrackOutput(track: track, outputSettings: [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA])
  reader.add(ro); reader.startReading()
  let tail = fifo; fifo = []
  var i = 0
  while let s = ro.copyNextSampleBuffer(), let px = CMSampleBufferGetImageBuffer(s) {
    var f = copy(px)
    if k > 0 && i < N && i < tail.count { f = blend(tail[i], f, Double(i + 1) / Double(N + 1)) }
    fifo.append(f); if fifo.count > N { write(fifo.removeFirst()) }
    i += 1
  }
  print(path, "frames", i)
}
for f in fifo { write(f) }
input.markAsFinished()
let sem = DispatchSemaphore(value: 0)
writer.finishWriting { sem.signal() }; sem.wait()
print("wrote", idx, "frames", Double(idx) / Double(FPS), "s", writer.status.rawValue, writer.error as Any)
