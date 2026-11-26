export function PageLoading({
  label = "Chargement…",
  fullscreen = false,
}: {
  label?: string;
  fullscreen?: boolean;
}) {
  return (
    <div
      className={`page-loading${fullscreen ? " page-loading-fullscreen" : ""}`}
      role="status"
      aria-label={label}
      aria-busy="true"
    />
  );
}
