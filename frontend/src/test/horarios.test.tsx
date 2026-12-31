import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, useState } from "react";

import { CampoHorarioUtc, errorDeHorario } from "@/components/CampoHorarioUtc";
import { horaLocal, horarioUtcYLocal } from "@/lib/fechas";

const zonaOriginal = process.env["TZ"];
afterAll(() => {
  if (zonaOriginal === undefined) delete process.env["TZ"];
  else process.env["TZ"] = zonaOriginal;
});

function Campo({
  inicial = "",
  zona,
  codigo,
  alCambiar,
}: {
  inicial?: string;
  zona?: string;
  codigo?: string;
  alCambiar?: (v: string) => void;
}) {
  const [valor, setValor] = useState(inicial);
  return (
    <CampoHorarioUtc
      rotulo="Salida (UTC)"
      valor={valor}
      zona={zona}
      codigo={codigo}
      alCambiar={(v) => {
        setValor(v);
        alCambiar?.(v);
      }}
    />
  );
}

const entrada = () => screen.getByLabelText<HTMLInputElement>("Salida (UTC)");
const escribir = (value: string) => fireEvent.change(entrada(), { target: { value } });

/** jsdom no calcula badInput: se simula lo que informa el navegador con el campo a medias. */
const dejarAMedias = (input: HTMLInputElement) =>
  Object.defineProperty(input, "validity", { configurable: true, value: { badInput: true } });

// CP-024: se cambia la zona del equipo y todo debe dar lo mismo.
describe.each([
  ["Europe/Madrid", -60],
  ["America/Santiago", 180],
])("con el equipo en %s", (equipo, desfaseEnero) => {
  beforeAll(() => {
    process.env["TZ"] = equipo;
  });

  test("la zona del equipo cambió de verdad", () => {
    expect(new Date(Date.UTC(2027, 0, 15)).getTimezoneOffset()).toBe(desfaseEnero);
  });

  test.each([
    ["verano", "2027-03-15T18:00:00Z", "15/03/2027 18:00 UTC", "15:00"],
    ["cambio de día", "2027-03-16T01:30:00Z", "16/03/2027 01:30 UTC", "15/03/2027 22:30"],
    ["invierno", "2027-07-12T19:00:00Z", "12/07/2027 19:00 UTC", "15:00"],
    ["medianoche local", "2027-07-12T04:00:00Z", "12/07/2027 04:00 UTC", "00:00"],
  ])("America/Santiago, %s", (_, iso, utc, local) => {
    expect(horarioUtcYLocal(iso, "America/Santiago", "SCTB")).toEqual({
      utc,
      local: `${local} hora local (SCTB)`,
      texto: `${utc} · ${local} hora local (SCTB)`,
    });
  });

  test.each([
    ["2027-03-15T15:00:00Z", "America/Santiago", "SCTB", "12:00"],
    ["2027-03-15T20:30:00Z", "Pacific/Easter", "SCF8", "15:30"],
    ["2027-07-12T18:00:00Z", "Pacific/Easter", "SCF8", "12:00"],
    ["2027-07-12T23:00:00Z", "America/Santiago", "SCTB", "19:00"],
  ])("CP-025: %s en %s", (iso, zona, codigo, local) => {
    expect(horarioUtcYLocal(iso, zona, codigo).local).toBe(`${local} hora local (${codigo})`);
  });

  test("el campo lee y entrega UTC, y muestra al lado la hora local", () => {
    const alCambiar = vi.fn();
    render(
      <Campo
        inicial="2027-03-15T18:00:00Z"
        zona="America/Santiago"
        codigo="SCLC"
        alCambiar={alCambiar}
      />,
    );
    expect(entrada()).toHaveValue("2027-03-15T18:00");
    expect(screen.getByText("15:00 hora local (SCLC)")).toBeVisible();
    escribir("2027-03-16T01:30");
    expect(alCambiar).toHaveBeenLastCalledWith("2027-03-16T01:30:00Z");
    expect(entrada()).toHaveAccessibleDescription("15/03/2027 22:30 hora local (SCLC)");
  });
});

test("sin aeródromo elegido no se muestra la hora local", () => {
  render(<Campo inicial="2027-03-15T18:00:00Z" />);
  expect(screen.queryByText(/hora local/)).not.toBeInTheDocument();
  expect(entrada()).not.toHaveAttribute("aria-describedby");
  expect(entrada()).not.toHaveAttribute("aria-invalid");
});

test("con una zona que el navegador no conoce no hay hora local, y el campo sigue disponible", () => {
  expect(horaLocal("2027-03-15T18:00:00Z", "Luna/Tranquilidad", "SCTB")).toBeNull();
  render(<Campo inicial="2027-03-15T18:00:00Z" zona="Luna/Tranquilidad" codigo="SCTB" />);
  expect(entrada()).toHaveValue("2027-03-15T18:00");
  expect(screen.queryByText(/hora local/)).not.toBeInTheDocument();
});

test("al vaciar el campo entrega un texto vacío y quita la hora local", () => {
  const alCambiar = vi.fn();
  render(
    <Campo
      inicial="2027-03-15T18:00:00Z"
      zona="America/Santiago"
      codigo="SCTB"
      alCambiar={alCambiar}
    />,
  );
  escribir("");
  expect(alCambiar).toHaveBeenLastCalledWith("");
  expect(screen.queryByText(/hora local/)).not.toBeInTheDocument();
});

test("el mensaje de error queda asociado al campo", () => {
  render(
    <CampoHorarioUtc rotulo="Salida (UTC)" valor="" error="Es obligatorio" alCambiar={() => {}} />,
  );
  expect(entrada()).toHaveAttribute("aria-invalid", "true");
  expect(entrada()).toHaveAccessibleDescription("Es obligatorio");
  expect(screen.getByRole("alert")).toHaveTextContent("Es obligatorio");
});

test("distingue el campo vacío del que está a medio llenar", () => {
  const ref = createRef<HTMLInputElement>();
  render(<CampoHorarioUtc ref={ref} rotulo="Salida (UTC)" valor="" alCambiar={() => {}} />);
  expect(errorDeHorario(ref.current!)).toBe("Es obligatorio");
  dejarAMedias(ref.current!);
  expect(errorDeHorario(ref.current!)).toBe("Indica una fecha y hora válidas");
});

test("un horario completo no tiene error", () => {
  render(<Campo inicial="2027-03-15T18:00:00Z" />);
  expect(errorDeHorario(entrada())).toBeUndefined();
});

test("un año de más de cuatro cifras no se entrega como horario", () => {
  const alCambiar = vi.fn();
  render(<Campo alCambiar={alCambiar} />);
  escribir("20277-03-15T13:00");
  expect(alCambiar).toHaveBeenLastCalledWith("");
});

test("un año a medio reescribir se conserva, pero es inválido y no muestra la hora local", () => {
  const alCambiar = vi.fn();
  render(<Campo zona="America/Santiago" codigo="SCTB" alCambiar={alCambiar} />);
  escribir("0202-03-15T18:00");
  expect(entrada()).toHaveValue("0202-03-15T18:00");
  expect(errorDeHorario(entrada())).toBe("Indica una fecha y hora válidas");
  expect(screen.queryByText(/hora local/)).not.toBeInTheDocument();
});
