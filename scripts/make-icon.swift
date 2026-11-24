// Renders assets/icon.png (512x512): warm gradient tile, white chat bubble, bolt.
import AppKit

let size = 512.0
let img = NSImage(size: NSSize(width: size, height: size))
img.lockFocus()
let ctx = NSGraphicsContext.current!.cgContext

let tile = CGRect(x: 16, y: 16, width: size - 32, height: size - 32)
let tilePath = CGPath(roundedRect: tile, cornerWidth: 110, cornerHeight: 110, transform: nil)
ctx.addPath(tilePath); ctx.clip()
let colors = [NSColor(srgbRed: 0.93, green: 0.55, blue: 0.40, alpha: 1).cgColor,
              NSColor(srgbRed: 0.76, green: 0.35, blue: 0.24, alpha: 1).cgColor] as CFArray
let grad = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: colors, locations: [0, 1])!
ctx.drawLinearGradient(grad, start: CGPoint(x: 0, y: size), end: CGPoint(x: size, y: 0), options: [])
ctx.resetClip()

// Bubble
let bubble = CGRect(x: 112, y: 150, width: 288, height: 220)
let b = CGMutablePath()
b.addRoundedRect(in: bubble, cornerWidth: 70, cornerHeight: 70)
b.move(to: CGPoint(x: 165, y: 170))
b.addLine(to: CGPoint(x: 140, y: 108))
b.addLine(to: CGPoint(x: 225, y: 158))
b.closeSubpath()
ctx.setFillColor(NSColor.white.cgColor)
ctx.addPath(b); ctx.fillPath()

// Bolt
let bolt = CGMutablePath()
let pts = [(272, 345), (205, 252), (250, 252), (232, 178), (305, 278), (258, 278)]
bolt.move(to: CGPoint(x: pts[0].0, y: pts[0].1))
for p in pts.dropFirst() { bolt.addLine(to: CGPoint(x: p.0, y: p.1)) }
bolt.closeSubpath()
ctx.setFillColor(NSColor(srgbRed: 0.80, green: 0.38, blue: 0.26, alpha: 1).cgColor)
ctx.addPath(bolt); ctx.fillPath()
img.unlockFocus()

let rep = NSBitmapImageRep(data: img.tiffRepresentation!)!
let png = rep.representation(using: .png, properties: [:])!
try! png.write(to: URL(fileURLWithPath: CommandLine.arguments[1]))
