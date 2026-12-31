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
import { type Filtros, type NombreFiltro, NOMBRES_FILTRO } from "@/features/vuelos/filtros";
import { ESTADOS } from "@/features/vuelos/vuelo";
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
  const fallidos = [aerodromos, aerolineas].filter((c) => c.error);

  const propiedades = (nombre: NombreFiltro) => ({
    rotulo: NOMBRES_FILTRO[nombre],
    valor: filtros[nombre],
    invalido: conError.includes(nombre),
    alCambiar: (valor: string | undefined) => alCambiar(nombre, valor),
  });

  return (
    <>
      <div className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-4">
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
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-destructive">
          No pudimos cargar las opciones de aeródromo o aerolínea.
          <Button size="sm" variant="outline" onClick={() => fallidos.forEach((c) => c.recargar())}>
            Volver a cargar opciones
          </Button>
        </p>
      ) : null}
    </>
  );
}

interface PropiedadesFiltro {
  rotulo: string;
  valor: string | undefined;
  invalido: boolean;
  alCambiar: (valor: string | undefined) => void;
}

/** El campo solo admite fechas que existen; con otro texto, el navegador avisa por consola. */
const fechaExistente = (texto = "") => {
  const fecha = new Date(`${texto}T00:00:00Z`);
  return !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto ? texto : "";
};

/**
 * El navegador es dueño del texto: si React repusiera el valor de la dirección, que cambia un
 * instante después, borraría la fecha que se está escribiendo.
 */
function CampoFecha({ rotulo, valor, invalido, alCambiar }: PropiedadesFiltro) {
  const id = useId();
  const [quitadas, setQuitadas] = useState(0);
  const entrada = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const campo = entrada.current;
    if (campo && campo !== document.activeElement) campo.value = fechaExistente(valor);
  }, [valor]);

  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{rotulo}</Label>
      <div className="flex items-center gap-1">
        <Input
          key={quitadas}
          ref={entrada}
          id={id}
          type="date"
          className={cn("w-40 bg-card md:w-36", invalido && "border-destructive")}
          defaultValue={fechaExistente(valor)}
          aria-invalid={invalido}
          onChange={(e) => alCambiar(e.target.value || undefined)}
        />
        <Button
          size="icon"
          variant="ghost"
          aria-label="Quitar la fecha"
          onClick={() => {
            setQuitadas((n) => n + 1);
            alCambiar(undefined);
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
  invalido,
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
          aria-invalid={invalido}
          className={cn("max-w-full bg-card", className, invalido && "border-destructive")}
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
