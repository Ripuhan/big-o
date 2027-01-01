import Cocoa
import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var statusOverlay: NSTextField!
    private let projectDir = "/Users/ripuhan/Desktop/DSA"
    private let defaultURL = "https://big-o-dsa.vercel.app"
    private let urlDefaultsKey = "BigOServerURL_v2"

    private var serverURLString: String {
        get { UserDefaults.standard.string(forKey: urlDefaultsKey) ?? defaultURL }
        set { UserDefaults.standard.set(newValue, forKey: urlDefaultsKey) }
    }

    private var activeHost: String? {
        URL(string: serverURLString)?.host
    }

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.appearance = NSAppearance(named: .darkAqua)
        buildMenu()
        buildWindow()
        bootAndLoad()
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag {
            window.makeKeyAndOrderFront(nil)
        }
        return true
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        return false
    }

    private func buildMenu() {
        let mainMenu = NSMenu()

        // App menu
        let appItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About big-O", action: #selector(showAbout), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Set Server URL…", action: #selector(promptServerURL), keyEquivalent: ",")
        appMenu.addItem(withTitle: "Open Server Log", action: #selector(openServerLog), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide big-O", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthers = appMenu.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthers.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Quit big-O", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appItem.submenu = appMenu
        mainMenu.addItem(appItem)

        // Edit menu (essential for copy/paste/undo inside WKWebView inputs)
        let editItem = NSMenuItem()
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editItem.submenu = editMenu
        mainMenu.addItem(editItem)

        // View menu
        let viewItem = NSMenuItem()
        let viewMenu = NSMenu(title: "View")
        viewMenu.addItem(withTitle: "Reload", action: #selector(reloadPage), keyEquivalent: "r")
        viewMenu.addItem(withTitle: "Open in Default Browser", action: #selector(openInBrowser), keyEquivalent: "o")
        viewMenu.addItem(.separator())
        viewMenu.addItem(withTitle: "Actual Size", action: #selector(zoomReset), keyEquivalent: "0")
        viewMenu.addItem(withTitle: "Zoom In", action: #selector(zoomIn), keyEquivalent: "=")
        viewMenu.addItem(withTitle: "Zoom Out", action: #selector(zoomOut), keyEquivalent: "-")
        viewMenu.addItem(.separator())
        let fs = viewMenu.addItem(withTitle: "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fs.keyEquivalentModifierMask = [.command, .control]
        viewItem.submenu = viewMenu
        mainMenu.addItem(viewItem)

        // Window menu
        let winItem = NSMenuItem()
        let winMenu = NSMenu(title: "Window")
        winMenu.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        winMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        winMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        winItem.submenu = winMenu
        mainMenu.addItem(winItem)

        NSApp.mainMenu = mainMenu
        NSApp.windowsMenu = winMenu
    }

    private func buildWindow() {
        let contentRect = NSRect(x: 0, y: 0, width: 1280, height: 840)
        window = NSWindow(
            contentRect: contentRect,
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "big-O"
        window.titlebarAppearsTransparent = false
        window.collectionBehavior = [.fullScreenPrimary]
        window.backgroundColor = NSColor(calibratedRed: 0.043, green: 0.055, blue: 0.078, alpha: 1.0)
        window.minSize = NSSize(width: 820, height: 560)
        window.setFrameAutosaveName("BigOMainWindow")
        if !window.setFrameUsingName("BigOMainWindow") {
            window.center()
        }

        let config = WKWebViewConfiguration()
        config.allowsAirPlayForMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.defaultWebpagePreferences.allowsContentJavaScript = true
        config.preferences.setValue(true, forKey: "fullScreenEnabled")
        if #available(macOS 12.3, *) {
            config.preferences.isElementFullscreenEnabled = true
        }
        config.websiteDataStore = .default()

        let container = NSView(frame: window.contentView!.bounds)
        container.autoresizingMask = [.width, .height]

        webView = WKWebView(frame: container.bounds, configuration: config)
        webView.autoresizingMask = [.width, .height]
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.setValue(false, forKey: "drawsBackground")
        webView.allowsBackForwardNavigationGestures = true

        statusOverlay = NSTextField(labelWithString: "Starting big-O…")
        statusOverlay.font = NSFont.monospacedSystemFont(ofSize: 13, weight: .medium)
        statusOverlay.textColor = NSColor(calibratedWhite: 0.72, alpha: 1.0)
        statusOverlay.alignment = .center
        statusOverlay.translatesAutoresizingMaskIntoConstraints = false

        container.addSubview(webView)
        container.addSubview(statusOverlay)
        NSLayoutConstraint.activate([
            statusOverlay.centerXAnchor.constraint(equalTo: container.centerXAnchor),
            statusOverlay.centerYAnchor.constraint(equalTo: container.centerYAnchor)
        ])

        window.contentView = container
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func bootAndLoad() {
        let targetStr = serverURLString
        guard let targetURL = URL(string: targetStr) else {
            statusOverlay.stringValue = "Invalid URL: \(targetStr)"
            return
        }

        let isLocal = targetURL.host == "localhost" || targetURL.host == "127.0.0.1"
        if !isLocal {
            loadURL(targetURL)
            return
        }

        statusOverlay.stringValue = "Connecting to big-O…"
        statusOverlay.isHidden = false

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            let healthURL = targetURL.appendingPathComponent("api/health")
            if self.isHealthy(healthURL) {
                DispatchQueue.main.async { self.loadURL(targetURL) }
                return
            }

            DispatchQueue.main.async {
                self.statusOverlay.stringValue = "Starting local server…"
            }
            self.startLocalServerIfNeeded()

            for _ in 0..<40 {
                if self.isHealthy(healthURL) {
                    DispatchQueue.main.async { self.loadURL(targetURL) }
                    return
                }
                Thread.sleep(forTimeInterval: 0.15)
            }

            DispatchQueue.main.async {
                self.statusOverlay.stringValue = "Could not reach \(targetStr). Check Server Log (big-O → Open Server Log)."
            }
        }
    }

    private func isHealthy(_ url: URL) -> Bool {
        var req = URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 1.5)
        req.httpMethod = "GET"
        let sem = DispatchSemaphore(value: 0)
        var ok = false
        URLSession.shared.dataTask(with: req) { _, resp, _ in
            if let http = resp as? HTTPURLResponse, http.statusCode == 200 {
                ok = true
            }
            sem.signal()
        }.resume()
        _ = sem.wait(timeout: .now() + 2.0)
        return ok
    }

    private func startLocalServerIfNeeded() {
        let env = ProcessInfo.processInfo.environment
        let extraPaths = "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
        let fullPath = extraPaths + (env["PATH"].map { ":\($0)" } ?? "")

        var nodePath = "/opt/homebrew/bin/node"
        if !FileManager.default.isExecutableFile(atPath: nodePath) {
            nodePath = "/usr/local/bin/node"
        }
        guard FileManager.default.isExecutableFile(atPath: nodePath) else { return }

        let logPath = (NSHomeDirectory() as NSString).appendingPathComponent("Library/Logs/big-O.log")
        FileManager.default.createFile(atPath: logPath, contents: nil, attributes: nil)
        let logHandle = FileHandle(forWritingAtPath: logPath)
        logHandle?.seekToEndOfFile()

        let proc = Process()
        proc.executableURL = URL(fileURLWithPath: nodePath)
        proc.arguments = ["\(projectDir)/server/index.mjs"]
        proc.currentDirectoryURL = URL(fileURLWithPath: projectDir)
        proc.environment = ["PATH": fullPath, "PORT": "3001", "NODE_ENV": "production"]
        if let lh = logHandle {
            proc.standardOutput = lh
            proc.standardError = lh
        }
        try? proc.run()
    }

    private func loadURL(_ url: URL) {
        let req = URLRequest(url: url, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 30)
        webView.load(req)
    }

    // MARK: - WKNavigationDelegate

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        statusOverlay.isHidden = true
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        statusOverlay.isHidden = false
        statusOverlay.stringValue = "Failed to load: \(error.localizedDescription)"
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        // Keep embedded iframes (like YouTube lectures) inside WKWebView
        guard let targetFrame = navigationAction.targetFrame, targetFrame.isMainFrame else {
            decisionHandler(.allow)
            return
        }

        if let url = navigationAction.request.url {
            if url.path == "/api/export" {
                decisionHandler(.download)
                return
            }
            if navigationAction.navigationType == .linkActivated,
               let host = url.host,
               host != activeHost {
                NSWorkspace.shared.open(url)
                decisionHandler(.cancel)
                return
            }
        }
        decisionHandler(.allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    // MARK: - WKUIDelegate

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.canChooseFiles = true
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { resp in
            completionHandler(resp == .OK ? panel.urls : nil)
        }
    }

    // MARK: - WKDownloadDelegate

    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = suggestedFilename
        panel.beginSheetModal(for: window) { resp in
            completionHandler(resp == .OK ? panel.url : nil)
        }
    }

    // MARK: - Menu Actions

    @objc private func reloadPage() {
        webView.reload()
    }

    @objc private func openInBrowser() {
        if let url = webView.url ?? URL(string: serverURLString) {
            NSWorkspace.shared.open(url)
        }
    }

    @objc private func zoomReset() {
        webView.pageZoom = 1.0
    }

    @objc private func zoomIn() {
        webView.pageZoom = min(2.0, webView.pageZoom + 0.1)
    }

    @objc private func zoomOut() {
        webView.pageZoom = max(0.6, webView.pageZoom - 0.1)
    }

    @objc private func openServerLog() {
        let logURL = URL(fileURLWithPath: (NSHomeDirectory() as NSString).appendingPathComponent("Library/Logs/big-O.log"))
        NSWorkspace.shared.open(logURL)
    }

    @objc private func showAbout() {
        let alert = NSAlert()
        alert.messageText = "big-O"
        alert.informativeText = "Native macOS app for Apna College C++ DSA (144 lectures, 539 verified LeetCode & Codeforces problems).\n\nConnected to:\n\(serverURLString)"
        alert.alertStyle = .informational
        alert.runModal()
    }

    @objc private func promptServerURL() {
        let alert = NSAlert()
        alert.messageText = "Set big-O Server URL"
        alert.informativeText = "Defaults to https://big-o-dsa.vercel.app so your Mac and phone share live progress. Use http://localhost:3001 for offline local mode."
        let input = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
        input.stringValue = serverURLString
        alert.accessoryView = input
        alert.addButton(withTitle: "Save & Reload")
        alert.addButton(withTitle: "Reset Local")
        alert.addButton(withTitle: "Cancel")

        let resp = alert.runModal()
        if resp == .alertFirstButtonReturn {
            let trimmed = input.stringValue.trimmingCharacters(in: .whitespacesAndNewlines).trimmingCharacters(in: CharacterSet(charactersIn: "/"))
            if let url = URL(string: trimmed), ["http", "https"].contains(url.scheme ?? "") {
                serverURLString = trimmed
                bootAndLoad()
            }
        } else if resp == .alertSecondButtonReturn {
            serverURLString = defaultURL
            bootAndLoad()
        }
    }
}

let app = NSApplication.shared
app.setActivationPolicy(.regular)
let delegate = AppDelegate()
app.delegate = delegate
app.run()
