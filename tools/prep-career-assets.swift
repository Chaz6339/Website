// Dev-only (not deployed): builds the Career page logos from ../Career/Frames/logos.
// (The stick figure is drawn by tools/make-figure.py.)
// Logos become opaque 200px squares on white, so CSS can clip them all to the same round
// badge in light and dark themes.
// Build and run (macOS, no extra tools):
//   swiftc -O -o /tmp/prep tools/prep-career-assets.swift && /tmp/prep ../Career/Frames .
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let src = CommandLine.arguments[1], dst = CommandLine.arguments[2]
let fm = FileManager.default
try fm.createDirectory(atPath: "\(dst)/career-logos", withIntermediateDirectories: true)

func load(_ p: String) -> CGImage {
  CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(URL(fileURLWithPath: p) as CFURL, nil)!, 0, nil)!
}
func save(_ img: CGImage, _ p: String) {
  let o = CGImageDestinationCreateWithURL(URL(fileURLWithPath: p) as CFURL, UTType.png.identifier as CFString, 1, nil)!
  CGImageDestinationAddImage(o, img, nil)
  precondition(CGImageDestinationFinalize(o), "write failed: \(p)")
}
/// Draws `img` into a w x h canvas, optionally on a solid colour.
func render(_ img: CGImage, size: (Int, Int), fit: CGRect? = nil, fill: CGColor? = nil) -> CGImage {
  let c = CGContext(data: nil, width: size.0, height: size.1, bitsPerComponent: 8, bytesPerRow: 0,
                    space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
  c.interpolationQuality = .high
  if let f = fill { c.setFillColor(f); c.fill(CGRect(x: 0, y: 0, width: size.0, height: size.1)) }
  c.draw(img, in: fit ?? CGRect(x: 0, y: 0, width: size.0, height: size.1))
  return c.makeImage()!
}

// Logos, identified by sight. `scale` < 1 shrinks artwork that reaches its edges, so the round
// badge doesn't cut it.
let white = CGColor(red: 1, green: 1, blue: 1, alpha: 1)
let logos: [(file: String, name: String, scale: CGFloat)] = [
  ("channels4_profile.jpg", "yendis", 0.86),
  ("c7dGRhrq_400x400.jpg", "ymca", 1),
  ("348s.jpg", "lps", 1),
  ("Pasted 2026-12-12 at 1.44.27 PM.png", "odc", 0.9),
  ("Pasted 2026-12-11 at 4.34.30 PM.png", "i-mark", 1),
]
for logo in logos {
  let img = load("\(src)/logos/\(logo.file)")
  let w = 200 * logo.scale * min(1, CGFloat(img.width) / CGFloat(img.height))
  let h = 200 * logo.scale * min(1, CGFloat(img.height) / CGFloat(img.width))
  let fit = CGRect(x: (200 - w) / 2, y: (200 - h) / 2, width: w, height: h)
  save(render(img, size: (200, 200), fit: fit, fill: white), "\(dst)/career-logos/\(logo.name).png")
}
