// Local stand-in for Floot's client runtime: builds the router from pages/*
// using Floot's file conventions and wraps every page in its pageLayout chain.
//   pages/_index.tsx        -> /
//   pages/admin.doors.tsx   -> /admin/doors
//   pages/admin.doors.pageLayout.tsx -> default export: [Layout, ...] (outer first)
import React, { Suspense, lazy, type ComponentType, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { GlobalContextProviders } from "../components/_globalContextProviders";
import "../base.css";

type Layout = ComponentType<{ children: ReactNode }>;

const pageModules = import.meta.glob<{ default: ComponentType }>([
  "../pages/*.tsx",
  "!../pages/*.pageLayout.tsx",
]);
const layoutModules = import.meta.glob<{ default: Layout[] }>("../pages/*.pageLayout.tsx", {
  eager: true,
});

const baseName = (file: string) => file.replace(/^.*\/pages\//, "").replace(/\.tsx$/, "");

const toPath = (name: string) =>
  name === "_index"
    ? "/"
    : "/" +
      name
        .split(".")
        .map((seg) => (seg.startsWith("$") ? ":" + seg.slice(1) : seg))
        .join("/");

const routes = Object.entries(pageModules).map(([file, load]) => {
  const name = baseName(file);
  const Page = lazy(load);
  const layouts = layoutModules[`../pages/${name}.pageLayout.tsx`]?.default ?? [];
  const element = layouts.reduceRight<ReactNode>(
    (inner, L) => <L>{inner}</L>,
    <Page />,
  );
  return { path: toPath(name), element };
});

createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <GlobalContextProviders>
        <Suspense fallback={null}>
          <Routes>
            {routes.map((r) => (
              <Route key={r.path} path={r.path} element={r.element} />
            ))}
          </Routes>
        </Suspense>
      </GlobalContextProviders>
    </BrowserRouter>
  </React.StrictMode>,
);
