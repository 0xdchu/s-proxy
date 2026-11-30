// In-app confirmation. The built-in browser confirm popup shows no dialog in the macOS WKWebView of Tauri and
// returns false at once, so destructive actions silently did nothing. The native <dialog> element
// with showModal() works in WKWebView and WebView2, and gives us focus trapping and Esc for free.

export interface ConfirmOptions {
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
}

export function confirmInApp(opts: ConfirmOptions): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const dlg = document.createElement("dialog");
    dlg.className = "dlg";
    dlg.setAttribute("aria-labelledby", "dlg-title");
    dlg.setAttribute("aria-describedby", "dlg-body");

    const panel = document.createElement("div");
    panel.className = "dlg-panel";

    const title = document.createElement("h3");
    title.className = "dlg-title";
    title.id = "dlg-title";
    title.textContent = opts.title;

    // textContent keeps the text inert; `white-space: pre-line` in CSS preserves the line breaks.
    const body = document.createElement("p");
    body.className = "dlg-body";
    body.id = "dlg-body";
    body.textContent = opts.body;

    const actions = document.createElement("div");
    actions.className = "dlg-actions";

    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn btn-secondary dlg-btn";
    cancelBtn.textContent = opts.cancelLabel;

    const confirmBtn = document.createElement("button");
    confirmBtn.type = "button";
    confirmBtn.className = `btn dlg-btn ${opts.danger ? "dlg-btn-danger" : "btn-primary"}`;
    confirmBtn.textContent = opts.confirmLabel;

    actions.append(cancelBtn, confirmBtn);
    panel.append(title, body, actions);
    dlg.append(panel);

    let settled = false;
    const finish = (result: boolean): void => {
      if (settled) return;
      settled = true;
      if (dlg.open) dlg.close();
      dlg.remove();
      if (opener && opener.isConnected) opener.focus();
      resolve(result);
    };

    cancelBtn.addEventListener("click", () => finish(false));
    confirmBtn.addEventListener("click", () => finish(true));
    // Esc fires "cancel" on the dialog.
    dlg.addEventListener("cancel", (ev) => {
      ev.preventDefault();
      finish(false);
    });
    // A click on the backdrop lands on the <dialog> itself, not on the panel.
    dlg.addEventListener("click", (ev) => {
      if (ev.target === dlg) finish(false);
    });

    document.body.append(dlg);
    dlg.showModal();
    // Destructive confirm must never be one Enter away: Cancel takes the initial focus.
    cancelBtn.focus();
  });
}
