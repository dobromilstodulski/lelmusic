import SwiftUI
import WebKit

final class PlayerModel: NSObject, ObservableObject, WKScriptMessageHandler {
    weak var web: WKWebView?
    @Published var selected = 0
    @Published var playerOpen = false
    @Published var title = ""
    @Published var artist = ""
    @Published var artwork: URL?
    @Published var playing = false

    func run(_ script: String) { web?.evaluateJavaScript(script) }

    func open(_ index: Int) {
        selected = index
        web?.evaluateJavaScript("window.lelTab && window.lelTab(\(index))")
    }

    func userContentController(_ controller: WKUserContentController,
                               didReceive message: WKScriptMessage) {
        guard let state = message.body as? [String: Any] else { return }
        playerOpen = state["open"] as? Bool ?? false
        title = state["title"] as? String ?? ""
        artist = state["artist"] as? String ?? ""
        artwork = URL(string: state["artwork"] as? String ?? "")
        playing = state["playing"] as? Bool ?? false
    }
}

struct GlassBar: View {
    @ObservedObject var model: PlayerModel
    private let tabs = [("Home", "house.fill"), ("Explore", "safari.fill"), ("Library", "music.note.list")]

    var body: some View {
        let row = HStack(spacing: 4) {
            ForEach(tabs.indices, id: \.self) { i in
                Button { model.open(i) } label: {
                    VStack(spacing: 3) {
                        Image(systemName: tabs[i].1).font(.system(size: 19, weight: .semibold))
                        Text(tabs[i].0).font(.caption2.weight(.medium))
                    }
                    .frame(maxWidth: .infinity, minHeight: 52)
                    .background(Capsule().fill(Color.white.opacity(model.selected == i ? 0.16 : 0)))
                    .contentShape(Capsule())
                }
                .buttonStyle(.plain)
            }
        }
        .padding(5)
        .foregroundStyle(.white)

        VStack(spacing: 8) {
            if !model.title.isEmpty { glass(miniPlayer) }
            glass(row)
        }
            .padding(.horizontal, 16)
            .animation(.spring(response: 0.3), value: model.selected)
    }

    private var miniPlayer: some View {
        HStack(spacing: 4) {
            Button { model.run("window.lelExpand()") } label: {
                HStack(spacing: 10) {
                    AsyncImage(url: model.artwork) { $0.resizable().scaledToFill() }
                        placeholder: { Color.white.opacity(0.1) }
                        .frame(width: 40, height: 40)
                        .clipShape(RoundedRectangle(cornerRadius: 10))
                    VStack(alignment: .leading, spacing: 2) {
                        Text(model.title).font(.subheadline.weight(.semibold))
                        Text(model.artist).font(.caption).opacity(0.7)
                    }
                    .lineLimit(1)
                    Spacer(minLength: 0)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            control("backward.fill", "Previous") { model.run("window.lelPrevious()") }
            control(model.playing ? "pause.fill" : "play.fill", model.playing ? "Pause" : "Play") {
                model.run("window.lelToggle()")
            }
            control("forward.fill", "Next") { model.run("window.lelNext()") }
        }
        .padding(8)
        .foregroundStyle(.white)
    }

    private func control(_ icon: String, _ label: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Image(systemName: icon).font(.system(size: 18)).frame(width: 38, height: 40)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }

    // Real Liquid Glass on iOS 26, a blur on older versions.
    @ViewBuilder private func glass<V: View>(_ view: V) -> some View {
        #if compiler(>=6.2)
        if #available(iOS 26.0, *) {
            view.glassEffect(.regular.interactive(), in: RoundedRectangle(cornerRadius: 30))
        } else {
            view.background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 30))
        }
        #else
        view.background(.ultraThinMaterial, in: RoundedRectangle(cornerRadius: 30))
        #endif
    }
}
