import { useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import "../style/DoubleJeu.css";
import "../style/Regie.css";

function Box({ title, message, confirmLabel, cancelLabel, danger, onClose }) {
  const ref = useRef(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="rg-dialog dj-page" aria-labelledby="cf-title" aria-describedby="cf-msg"
      onClose={() => onClose(ref.current.returnValue === "ok")}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close("cancel")}>
      <form method="dialog" className="rg-sheet rg-confirm">
        <h2 id="cf-title">{title}</h2>
        <p id="cf-msg">{message}</p>
        <div className="rg-actions rg-confirm-actions">
          <button value="cancel" className="dj-mini" autoFocus>{cancelLabel}</button>
          <button value="ok" className={"dj-cta" + (danger ? " rg-danger" : "")}>{confirmLabel}</button>
        </div>
      </form>
    </dialog>
  );
}

// Remplace window.confirm : renvoie une promesse (true si l'utilisateur confirme).
export function confirmDialog(message, { title = "Confirmer", confirmLabel = "Confirmer", cancelLabel = "Annuler", danger = true } = {}) {
  return new Promise((resolve) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    const close = (ok) => { root.unmount(); host.remove(); resolve(ok); };
    root.render(<Box {...{ title, message, confirmLabel, cancelLabel, danger }} onClose={close} />);
  });
}
