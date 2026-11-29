import SwiftUI
import WebKit
import AVFoundation

@main
struct LelMusicApp: App {
    @StateObject private var model = PlayerModel()

    init() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
        try? AVAudioSession.sharedInstance().setActive(true)
    }
    var body: some Scene {
        WindowGroup {
            ZStack(alignment: .bottom) {
                WebView(model: model)
                    .ignoresSafeArea(.container, edges: .bottom)
                if !model.playerOpen {
                    GlassBar(model: model)
                }
            }
                .background(Color.black)
                .preferredColorScheme(.dark)
        }
    }
}

struct WebView: UIViewRepresentable {
    let model: PlayerModel

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(model, name: "lel")
        config.applicationNameForUserAgent = "Version/17.0 Mobile/15E148 Safari/604.1"

        if let url = Bundle.main.url(forResource: "inject", withExtension: "js"),
           let js = try? String(contentsOf: url, encoding: .utf8) {
            config.userContentController.addUserScript(
                WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }

        let web = WKWebView(frame: .zero, configuration: config)
        web.allowsBackForwardNavigationGestures = true
        web.uiDelegate = context.coordinator
        model.web = web
        web.isOpaque = false
        web.backgroundColor = .black

        let home = URLRequest(url: URL(string: "https://music.youtube.com")!)
        // Network-level blocking; load the page once the rules are ready.
        let patterns = ["doubleclick\\.net", "googlesyndication\\.com", "googleadservices\\.com",
                        "youtube\\.com/pagead/", "youtube\\.com/api/stats/ads", "youtube\\.com/ptracking"]
        let rules = patterns.map { ["trigger": ["url-filter": $0], "action": ["type": "block"]] }
        let json = String(data: try! JSONSerialization.data(withJSONObject: rules), encoding: .utf8)!
        WKContentRuleListStore.default().compileContentRuleList(
            forIdentifier: "ads", encodedContentRuleList: json) { list, error in
            if let list = list { web.configuration.userContentController.add(list) }
            if let error = error { print("Rule list failed: \(error)") }
            web.load(home)
        }
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKUIDelegate {
        // Open target=_blank links in the same view.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if action.targetFrame == nil { webView.load(action.request) }
            return nil
        }
    }
}
