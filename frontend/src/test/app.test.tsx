import { createMemoryHistory, createRouter, RouterProvider } from "@tanstack/react-router";
import { fireEvent, render, screen } from "@testing-library/react";

import { routeTree } from "@/routeTree.gen";

const abrir = (ruta = "/") =>
  render(
    <RouterProvider
      router={createRouter({
        routeTree,
        history: createMemoryHistory({ initialEntries: [ruta] }),
      })}
    />,
  );

async function ingresar(usuario: string, clave: string) {
  fireEvent.change(await screen.findByLabelText("Usuario"), { target: { value: usuario } });
  fireEvent.change(screen.getByLabelText("Contraseña"), { target: { value: clave } });
  fireEvent.click(screen.getByRole("button", { name: "Iniciar sesión" }));
}

test("sin sesión, una ruta interna lleva al inicio de sesión", async () => {
  abrir("/vuelos");
  expect(await screen.findByLabelText("Usuario")).toBeInTheDocument();
});

test("el administrador ingresa y puede crear vuelos", async () => {
  abrir();
  await ingresar("admin.demo", "Demo1234");
  expect(await screen.findByRole("heading", { name: "Panel de vuelos" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Nuevo vuelo" })).toBeInTheDocument();
});

test("el perfil Consulta ingresa sin acciones de edición", async () => {
  abrir();
  await ingresar("consulta.demo", "Demo1234");
  expect(await screen.findByRole("heading", { name: "Panel de vuelos" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Nuevo vuelo" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Administración" })).not.toBeInTheDocument();
});

test("una clave incorrecta no abre la sesión", async () => {
  abrir();
  await ingresar("admin.demo", "incorrecta");
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Panel de vuelos" })).not.toBeInTheDocument();
});
