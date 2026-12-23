"use client";

// Last-resort boundary: it replaces the root layout, so it must render its
// own <html>/<body> and cannot rely on globals.css or shared components.
export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="es">
      <body style={{
        margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center",
        background: "#F5FAFF", color: "#121D24", fontFamily: "system-ui, sans-serif",
        padding: "1.5rem", textAlign: "center",
      }}>
        <main>
          <h1 role="alert" style={{ fontSize: "2rem", margin: "0 0 0.75rem" }}>Algo ha salido mal</h1>
          <p style={{ margin: "0 auto 1.5rem", maxWidth: "42ch", lineHeight: 1.6 }}>
            No hemos podido cargar Liberty en ruta. Inténtalo de nuevo en unos momentos.
          </p>
          <button type="button" onClick={reset} style={{
            minHeight: "44px", padding: "0 1.5rem", border: 0, borderRadius: "999px",
            background: "#005284", color: "#FFFFFF", fontSize: "1rem", cursor: "pointer",
          }}>
            Volver a intentarlo
          </button>
        </main>
      </body>
    </html>
  );
}
