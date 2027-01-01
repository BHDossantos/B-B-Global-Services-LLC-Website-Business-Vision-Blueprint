import Foundation
import SwiftUI

@main
struct BBGlobalApp: App {
    var body: some Scene {
        WindowGroup { RecoveryChecklist() }
    }
}

struct RecoveryChecklist: View {
    private let items = [
        "Name the customer workflow you need to protect",
        "Choose who decides when to roll back",
        "Write one check that proves the workflow recovered"
    ]
    @State private var choices: Set<Int> = []

    var body: some View {
        NavigationStack {
            List {
                Section("Release recovery checklist") {
                    Text("Use this checklist offline. It does not send anything to B&B.")
                    Text("\(choices.count) of \(items.count) ready")
                        .font(.headline)
                    ForEach(items.indices, id: \.self) { i in
                        Toggle(items[i], isOn: Binding(
                            get: { choices.contains(i) },
                            set: { selected in
                                if selected { choices.insert(i) } else { choices.remove(i) }
                            }
                        ))
                        .frame(minHeight: 44)
                    }
                }
                Section("Continue on the web") {
                    Link("Open the online Technology Health Check",
                        destination: URL(string: "https://bnbglobal.net/assessment")!)
                    Link("Contact B&B Global", destination: URL(string: "https://bnbglobal.net/contact")!)
                }
            }
            .navigationTitle("B&B Global Services")
        }
    }
}
