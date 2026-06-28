import * as vscode from "vscode";

export function activate(context: vscode.ExtensionContext) {
  context.subscriptions.push(FbxEditorProvider.register(context));
}

export function deactivate() {}

/**
 * A read-only custom editor that renders .fbx files in a three.js powered webview.
 */
class FbxEditorProvider implements vscode.CustomReadonlyEditorProvider {
  public static readonly viewType = "fbxViewer.preview";

  public static register(context: vscode.ExtensionContext): vscode.Disposable {
    const provider = new FbxEditorProvider(context);
    return vscode.window.registerCustomEditorProvider(
      FbxEditorProvider.viewType,
      provider,
      {
        webviewOptions: { retainContextWhenHidden: true },
        supportsMultipleEditorsPerDocument: false,
      }
    );
  }

  constructor(private readonly context: vscode.ExtensionContext) {}

  openCustomDocument(uri: vscode.Uri): vscode.CustomDocument {
    return { uri, dispose: () => {} };
  }

  async resolveCustomEditor(
    document: vscode.CustomDocument,
    webviewPanel: vscode.WebviewPanel
  ): Promise<void> {
    const fileDir = vscode.Uri.joinPath(document.uri, "..");

    webviewPanel.webview.options = {
      enableScripts: true,
      localResourceRoots: [
        vscode.Uri.joinPath(this.context.extensionUri, "dist"),
        fileDir,
      ],
    };

    const fileUri = webviewPanel.webview.asWebviewUri(document.uri);
    const ext = document.uri.path.split(".").pop()?.toLowerCase() ?? "";
    webviewPanel.webview.html = this.getHtml(webviewPanel.webview, fileUri, ext);
  }

  private getHtml(
    webview: vscode.Webview,
    fileUri: vscode.Uri,
    ext: string
  ): string {
    const scriptUri = webview.asWebviewUri(
      vscode.Uri.joinPath(this.context.extensionUri, "dist", "webview.js")
    );
    const nonce = getNonce();

    const csp = [
      `default-src 'none'`,
      `img-src ${webview.cspSource} blob: data:`,
      `style-src ${webview.cspSource} 'unsafe-inline'`,
      `script-src 'nonce-${nonce}'`,
      `connect-src ${webview.cspSource} blob: data:`,
      `worker-src blob:`,
    ].join("; ");

    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta http-equiv="Content-Security-Policy" content="${csp}" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>FBX Viewer</title>
  <style>
    html, body { margin: 0; padding: 0; height: 100%; overflow: hidden; }
    #canvas-container { position: absolute; inset: 0; }
    #info {
      position: absolute; top: 8px; left: 8px; z-index: 10;
      font-family: var(--vscode-font-family, sans-serif);
      font-size: 12px; color: var(--vscode-foreground, #ccc);
      background: rgba(0,0,0,0.35); padding: 4px 8px; border-radius: 4px;
      pointer-events: none; white-space: pre-line;
    }
    #overlay {
      position: absolute; inset: 0; display: flex;
      align-items: center; justify-content: center;
      font-family: var(--vscode-font-family, sans-serif);
      color: var(--vscode-foreground, #ccc); font-size: 14px;
      text-align: center; padding: 16px; box-sizing: border-box;
    }
    .error { color: var(--vscode-errorForeground, #f48771); }
  </style>
</head>
<body>
  <div id="canvas-container"></div>
  <div id="info"></div>
  <div id="overlay">Loading FBX…</div>
  <script nonce="${nonce}">
    window.__FBX_URI__ = ${JSON.stringify(fileUri.toString())};
    window.__MODEL_EXT__ = ${JSON.stringify(ext)};
  </script>
  <script nonce="${nonce}" type="module" src="${scriptUri}"></script>
</body>
</html>`;
  }
}

function getNonce(): string {
  let text = "";
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  for (let i = 0; i < 32; i++) {
    text += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return text;
}
