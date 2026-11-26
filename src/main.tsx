import { installRoundDots } from "./round-dots";
import { loadRuntime } from "./runtime.ts";
import { useEffect, useState } from "react";
import { refreshCatalog } from "./catalog-client.ts";
import { createRoot } from "react-dom/client";
import App from "./App";
import { PageLoading } from "./components/PageLoading";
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
      await Promise.all([
        refreshCatalog(),
        loadRuntime(),
        // Fetch the initial checkout module alongside the catalogue/runtime,
        // rather than starting another network wait after mounting the shell.
        window.location.pathname === "/commande"
          ? import("./pages/Checkout")
          : Promise.resolve(),
      ]);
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
  ) : !failed ? (
    <PageLoading fullscreen />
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
const disposeRoundDots = installRoundDots(document.body);
import.meta.hot?.dispose(disposeRoundDots);
createRoot(root).render(<CatalogBootstrap />);
