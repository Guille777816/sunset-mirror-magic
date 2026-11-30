import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/motos")({
  beforeLoad: () => {
    throw redirect({
      to: "/",
      search: { categoria: "motos" },
    });
  },
  loader: () => null,
  component: () => null,
});
