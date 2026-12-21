import AppKit
import Foundation

// Write a Finder alias with its own icon and verify its destination before installation.
let application = URL(fileURLWithPath: CommandLine.arguments[1])
let shortcut = URL(fileURLWithPath: CommandLine.arguments[2])
if CommandLine.arguments.contains("--verify") {
    let values = try shortcut.resourceValues(forKeys: [.isAliasFileKey])
    guard values.isAliasFile == true,
          try URL(resolvingAliasFileAt: shortcut).standardizedFileURL == application.standardizedFileURL else {
        fatalError("The desktop path is not an alias to the installed application")
    }
    print("Verified installed application alias")
    exit(0)
}
let bookmark = try application.bookmarkData(options: .suitableForBookmarkFile,
                                          includingResourceValuesForKeys: nil, relativeTo: nil)
try URL.writeBookmarkData(bookmark, to: shortcut)
guard let icon = NSImage(contentsOf: application.appendingPathComponent("Contents/Resources/prism.icns")),
      NSWorkspace.shared.setIcon(icon, forFile: shortcut.path, options: []) else {
    fatalError("Cannot assign the Prism desktop icon")
}
let resolved = try URL(resolvingAliasFileAt: shortcut)
guard resolved.standardizedFileURL == application.standardizedFileURL else {
    fatalError("The Prism desktop alias resolves to a different application")
}
print("Verified Finder alias and desktop icon")
