import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAerodromos, useAerolineas } from "@/features/catalogos/useCatalogo";
import {
  type Filtros,
  idErrorFiltro,
  type NombreFiltro,
  NOMBRES_FILTRO,
} from "@/features/vuelos/filtros";
import { ESTADOS } from "@/features/vuelos/vuelo";
import { mensajeDeError } from "@/lib/errores";
import { cn } from "@/lib/utils";

interface Opcion {
  valor: string;
  texto: string;
}

const opcion = (
  { code, name, active }: { code: string; name: string; active: boolean },
  inactivo: string,
): Opcion => ({ valor: code, texto: `${code} · ${name}${active ? "" : ` (${inactivo})`}` });
const DE_ESTADO: Opcion[] = ESTADOS.map((e) => ({ valor: e, texto: e }));

/** Filtros de la consulta. Los de catálogo incluyen registros inactivos: también se consultan. */
export function BarraFiltros({
  filtros,
  exigeAerodromo,
  conError,
  alCambiar,
  alLimpiar,
}: {
  filtros: Filtros;
  /** Quita la opción «Todos» del aeródromo. */
  exigeAerodromo: boolean;
  /** Filtros que la API rechazó. */
  conError: string[];
  alCambiar: (nombre: NombreFiltro, valor: string | undefined) => void;
  alLimpiar: () => void;
}) {
  const aerodromos = useAerodromos();
  const aerolineas = useAerolineas();
  const [limpiezas, setLimpiezas] = useState(0);
  const barra = useRef<HTMLDivElement>(null);
  const fallidos = [aerodromos, aerolineas].filter((c) => c.error);

  const propiedades = (nombre: NombreFiltro) => ({
    rotulo: NOMBRES_FILTRO[nombre],
    valor: filtros[nombre],
    idError: conError.includes(nombre) ? idErrorFiltro(nombre) : undefined,
    alCambiar: (valor: string | undefined) => alCambiar(nombre, valor),
  });

  return (
    <>
      <div
        ref={barra}
        role="group"
        aria-label="Filtros"
        tabIndex={-1}
        className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-4 outline-hidden"
      >
        <CampoFecha key={limpiezas} {...propiedades("date")} />
        <Lista
          {...propiedades("airport")}
          todos={exigeAerodromo ? null : "Todos"}
          opciones={aerodromos.datos?.map((a) => opcion(a, "inactivo")) ?? []}
          className="w-70"
        />
        <Lista
          {...propiedades("airline")}
          todos="Todas"
          opciones={aerolineas.datos?.map((a) => opcion(a, "inactiva")) ?? []}
          className="w-52"
        />
        <Lista {...propiedades("status")} todos="Todos" opciones={DE_ESTADO} className="w-32" />
        <Button
          variant="ghost"
          onClick={() => {
            // Volver a montar la fecha borra también una escrita a medias.
            setLimpiezas((n) => n + 1);
            alLimpiar();
          }}
        >
          Limpiar filtros
        </Button>
      </div>
      {fallidos.length > 0 ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-destructive">
          <p role="alert">
            No pudimos cargar las opciones de aeródromo o aerolínea:{" "}
            {[...new Set(fallidos.map((c) => mensajeDeError(c.error)))].join(" ")}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              fallidos.forEach((c) => c.recargar());
              // El botón desaparece al cargar.
              barra.current?.focus();
            }}
          >
            Volver a cargar opciones
          </Button>
        </div>
      ) : null}
    </>
  );
}

interface PropiedadesFiltro {
  rotulo: string;
  valor: string | undefined;
  /** `id` del mensaje de error, si la API rechazó el filtro. */
  idError: string | undefined;
  alCambiar: (valor: string | undefined) => void;
}

/** El campo solo admite fechas que existen; con otro texto, el navegador avisa por consola. */
const fechaExistente = (texto = "") => {
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto ? texto : "";
};

/** Mientras se escribe 2026, el navegador entrega los años 0002, 0020 y 0202. */
const anioCompleto = (fecha: string) => fecha >= "1000";

/**
 * El navegador es dueño del texto: si React repusiera el valor de la dirección, que cambia un
 * instante después, borraría la fecha que se está escribiendo.
 */
function CampoFecha({ rotulo, valor, idError, alCambiar }: PropiedadesFiltro) {
  const id = useId();
  const [quitadas, setQuitadas] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);
  /** Lo último que pidió este campo. Si la dirección trae otra cosa, el cambio vino de afuera. */
  const pedido = useRef(valor);

  useEffect(() => {
    if (valor === pedido.current) return;
    pedido.current = valor;
    if (entrada.current) entrada.current.value = fechaExistente(valor);
  }, [valor]);

  const pedir = (fecha: string | undefined) => {
    pedido.current = fecha;
    alCambiar(fecha);
  };

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <div className="flex items-center gap-1">
        <Input
          key={quitadas}
          ref={entrada}
          id={id}
          type="date"
          className={cn("w-40 bg-card md:w-36", idError && "border-destructive")}
          defaultValue={fechaExistente(pedido.current)}
          aria-invalid={Boolean(idError)}
          aria-describedby={idError}
          max="9999-12-31"
          onChange={({ target: { value } }) => {
            if (!value || anioCompleto(value)) pedir(value || undefined);
          }}
          onBlur={({ target: { value } }) => {
            // Un año que quedó a medias también se aplica: lo que se ve es lo que se filtra.
            if (value && value !== pedido.current) pedir(value);
          }}
        />
        <Button
          size="icon"
          variant="ghost"
          aria-label="Quitar la fecha"
          onClick={() => {
            setQuitadas((n) => n + 1);
            pedir(undefined);
          }}
        >
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}

/** Radix no admite una opción con valor vacío. */
const TODOS = "__todos__";

function Lista({
  rotulo,
  valor,
  idError,
  alCambiar,
  todos,
  opciones,
  className,
}: PropiedadesFiltro & {
  /** Texto de la opción que quita el filtro, o `null` si el filtro es obligatorio. */
  todos: string | null;
  opciones: Opcion[];
  className: string;
}) {
  // Un valor de la dirección que no está en la lista se muestra tal como llegó.
  const ajeno = valor && !opciones.some((o) => o.valor === valor) ? valor : null;
  return (
    <div className="grid max-w-full gap-1.5">
      <Label>{rotulo}</Label>
      <Select value={valor ?? TODOS} onValueChange={(v) => alCambiar(v === TODOS ? undefined : v)}>
        <SelectTrigger
          aria-label={rotulo}
          aria-invalid={Boolean(idError)}
          aria-describedby={idError}
          className={cn("max-w-full bg-card", className, idError && "border-destructive")}
        >
          <SelectValue placeholder="Sin valor" />
        </SelectTrigger>
        <SelectContent>
          {todos ? <SelectItem value={TODOS}>{todos}</SelectItem> : null}
          {ajeno ? <SelectItem value={ajeno}>{ajeno}</SelectItem> : null}
          {opciones.map((o) => (
            <SelectItem key={o.valor} value={o.valor}>
              {o.texto}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
