import ExpoModulesCore
import PassKit

// Apple's own "Add to Apple Wallet" button. Apple asks apps to use it (or the
// official badge artwork) rather than a custom button. It draws and localizes itself.
public class AddPassButtonModule: Module {
  public func definition() -> ModuleDefinition {
    Name("AddPassButton")

    View(AddPassButtonView.self) {
      Events("onAddPass")
    }
  }
}

class AddPassButtonView: ExpoView {
  let onAddPass = EventDispatcher()
  private let button = PKAddPassButton(addPassButtonStyle: .blackOutline) // Apple's badge look: black with a thin light edge

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    button.addTarget(self, action: #selector(tapped), for: .touchUpInside)
    addSubview(button)
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    button.frame = bounds
  }

  @objc private func tapped() {
    onAddPass()
  }
}
