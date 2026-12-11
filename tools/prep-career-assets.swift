// Dev-only (not deployed): builds the Career page art from the source frames in ../Career/Frames.
// Frames (1024x1024, transparent) are cropped to one shared box so every frame keeps the same
// anchor (image centre = figure centre, feet at ~97% of the height), then halved for 2x displays.
// Logos become opaque squares (the transparent Bucknell B is centred on white), so CSS can
// clip all three to the same round badge in light and dark themes.
// Build and run (macOS, no extra tools):
//   swiftc -O -o /tmp/prep tools/prep-career-assets.swift && /tmp/prep ../Career/Frames .
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let src = CommandLine.arguments[1], dst = CommandLine.arguments[2]
let fm = FileManager.default
try fm.createDirectory(atPath: "\(dst)/career-frames", withIntermediateDirectories: true)
try fm.createDirectory(atPath: "\(dst)/career-logos", withIntermediateDirectories: true)

func load(_ p: String) -> CGImage {
  CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(URL(fileURLWithPath: p) as CFURL, nil)!, 0, nil)!
}
func save(_ img: CGImage, _ p: String) {
  let o = CGImageDestinationCreateWithURL(URL(fileURLWithPath: p) as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(o, img, nil)
  precondition(CGImageDestinationFinalize(o), "write failed: \(p)")
}
/// Draws `img` (optionally cropped, in top-left pixel coords) into a w x h canvas, optionally on a solid colour.
func render(_ img: CGImage, crop: CGRect? = nil, size: (Int, Int), fit: CGRect? = nil, fill: CGColor? = nil) -> CGImage {
  let c = CGContext(data: nil, width: size.0, height: size.1, bitsPerComponent: 8, bytesPerRow: 0,
                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  c.interpolationQuality = .high
  if let f = fill { c.setFillColor(f); c.fill(CGRect(x: 0, y: 0, width: size.0, height: size.1)) }
  let part = crop.map { img.cropping(to: $0)! } ?? img
  c.draw(part, in: fit ?? CGRect(x: 0, y: 0, width: size.0, height: size.1))
  return c.makeImage()!
}

// Shared crop box (x 200-824, y 130-900) covers every pose; output 312x385.
let box = CGRect(x: 200, y: 130, width: 624, height: 770)
for dir in ["Walk", "Walk->arrive", "Fall", "Fall->land", "land->show"] {
  for f in try fm.contentsOfDirectory(atPath: "\(src)/\(dir)").filter({ $0.hasSuffix(".png") }).sorted() {
    save(render(load("\(src)/\(dir)/\(f)"), crop: box, size: (312, 385)), "\(dst)/career-frames/\(f)")
  }
}

// Logos, identified by sight (file name = paste time): .00 AiD, .30 red-dot i, .46 Bucknell B.
let white = CGColor(red: 1, green: 1, blue: 1, alpha: 1)
let logos = [("4.34.00 PM", "aid"), ("4.34.30 PM", "i-mark"), ("4.34.46 PM", "bucknell")]
for (stamp, name) in logos {
  let img = load("\(src)/logos/Pasted 2026-12-11 at \(stamp).png")
  if img.width == img.height {
    save(render(img, size: (200, 200)), "\(dst)/career-logos/\(name).png")
  } else {
    // Centre the wide transparent B on a white square, with room so the round clip never cuts it.
    let side = CGFloat(max(img.width, img.height))
    let fit = CGRect(x: (side - CGFloat(img.width)) / 2, y: (side - CGFloat(img.height)) / 2,
                     width: CGFloat(img.width), height: CGFloat(img.height))
    let sq = render(img, size: (Int(side), Int(side)), fit: fit, fill: white)
    save(render(sq, size: (200, 200)), "\(dst)/career-logos/\(name).png")
  }
}
