import { render } from "preact";
import { lazy, Suspense } from "preact/compat";
import "./styles.css";
import Home from "./site/Home";
import Privacy from "./site/Privacy";

const Admin = lazy(() => import("./admin/Admin"));

function App() {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  if (path === "/admin" || path.startsWith("/admin/")) {
    return (
      <Suspense fallback={<p class="p-10 text-center">A carregar…</p>}>
        <Admin />
      </Suspense>
    );
  }
  if (path === "/politica-de-privacidade") return <Privacy />;
  if (path === "/") return <Home />;
  return (
    <div class="min-h-screen flex flex-col items-center justify-center gap-6 p-10 text-center">
      <img src="/logo.webp" alt="Core Beauty" class="h-16" />
      <h1 class="text-3xl font-light">Página não encontrada</h1>
      <a href="/" class="btn-primary px-6 py-3">Voltar ao início</a>
    </div>
  );
}

render(<App />, document.getElementById("root")!);
