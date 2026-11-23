import { loadRuntime } from "./runtime.ts";
import { useEffect, useState } from "react";
import { refreshCatalog } from "./catalog-client.ts";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles/index.css";

const root = document.getElementById("root");
if (!root)
  throw new Error("Le point de montage de l’application est introuvable.");
function CatalogBootstrap() {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  async function load() {
    setFailed(false);
    try {
      await Promise.all([refreshCatalog(), loadRuntime()]);
      setReady(true);
    } catch {
      setFailed(true);
    }
  }
  useEffect(() => {
    void load();
  }, []);
  return ready ? (
    <App />
  ) : (
    <main className="page-pad" style={{ paddingTop: 60 }}>
      <p role={failed ? "alert" : "status"}>
        {failed
          ? "Le catalogue est momentanément indisponible."
          : "Chargement…"}
      </p>
      {failed && (
        <button className="text-link" onClick={() => void load()}>
          Réessayer
        </button>
      )}
    </main>
  );
}
createRoot(root).render(<CatalogBootstrap />);
