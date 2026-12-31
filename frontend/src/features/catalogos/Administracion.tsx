import { Navigate } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { toast } from "sonner";

import { Codigo, Ficticio } from "@/components/piezas";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AERODROMOS,
  AEROLINEAS,
  AERONAVES,
  CODIGO_DESTINO_PENDIENTE,
  DESTINOS,
} from "@/features/catalogos/catalogos";
import { useSim } from "@/app/store";
import { useSesion } from "@/features/acceso/sesion";
import { NuevoUsuario } from "@/features/usuarios/NuevoUsuario";

export function Administracion() {
  const sim = useSim();
  const { rol } = useSesion();
  if (rol !== "Administrador") return <Navigate to="/vuelos" />;

  const cambios = sim.vuelos.reduce((n, v) => n + v.historial.length, 0);
  const exportar = (que: string) =>
    toast(`Exportación simulada de ${que}: no se generó ningún archivo`);

  return (
    <section>
      <h1 className="text-2xl font-bold tracking-tight">Administración</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Gestión de catálogos y exportación de evidencias. Solo para el perfil Administrador.
      </p>

      <Tabs defaultValue="aeronaves" className="mt-5">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="aeronaves">Aeronaves</TabsTrigger>
          <TabsTrigger value="aerolineas">Aerolíneas</TabsTrigger>
          <TabsTrigger value="aerodromos">Aeródromos</TabsTrigger>
          <TabsTrigger value="usuarios">Usuarios</TabsTrigger>
          <TabsTrigger value="evidencias">Evidencias</TabsTrigger>
        </TabsList>

        <TabsContent value="aeronaves">
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Modelo</TableHead>
                  <TableHead>Nota</TableHead>
                  <TableHead className="text-right">Activa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {AERONAVES.map((a) => (
                  <TableRow key={a.modelo}>
                    <TableCell className="font-medium">{a.modelo}</TableCell>
                    <TableCell className="text-muted-foreground">{a.nota ?? ""}</TableCell>
                    <TableCell className="text-right">
                      <Switch
                        aria-label={`Activa: ${a.modelo}`}
                        checked={sim.aeronavesActivas[a.modelo] ?? false}
                        onCheckedChange={(c) => sim.alternarAeronave(a.modelo, c)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Las aeronaves inactivas no se ofrecen al crear o editar un vuelo.
          </p>
        </TabsContent>

        <TabsContent value="aerolineas">
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Nombre</TableHead>
                  <TableHead className="text-right">Activa</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {AEROLINEAS.map((a) => (
                  <TableRow key={a.codigo}>
                    <TableCell>
                      <Codigo className="font-semibold">{a.codigo}</Codigo>
                    </TableCell>
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-2">
                        {a.nombre} <Ficticio />
                      </span>
                    </TableCell>
                    <TableCell className="text-right">
                      <Switch
                        aria-label={`Activa: ${a.nombre}`}
                        checked={sim.aerolineasActivas[a.codigo] ?? false}
                        onCheckedChange={(c) => sim.alternarAerolinea(a.codigo, c)}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="aerodromos">
          <div className="overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Código</TableHead>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Papel en el simulador</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {AERODROMOS.map((a) => (
                  <TableRow key={a.codigo}>
                    <TableCell>
                      <Codigo className="font-semibold">{a.codigo}</Codigo>
                    </TableCell>
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-2">
                        {a.nombre} <Ficticio />
                      </span>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{a.papel}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            Todo vuelo sale de o llega a uno de estos dos aeródromos.
          </p>
          <h2 className="mt-6 font-semibold">Destinos</h2>
          <div className="mt-3 overflow-x-auto rounded-lg border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Aeródromo</TableHead>
                  <TableHead>Ubicación</TableHead>
                  <TableHead>Código</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {DESTINOS.map((d) => (
                  <TableRow key={d.nombre}>
                    <TableCell className="font-medium">{d.nombre}</TableCell>
                    <TableCell>{d.lugar}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {CODIGO_DESTINO_PENDIENTE}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        {/* Sigue montada al cambiar de pestaña, para no perder lo escrito ni un error que llegue después. */}
        <TabsContent value="usuarios" forceMount className="data-[state=inactive]:hidden">
          <NuevoUsuario />
        </TabsContent>

        <TabsContent value="evidencias">
          <div className="rounded-lg border bg-card p-4">
            <h2 className="font-semibold">Exportación de evidencias</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              {sim.vuelos.length} vuelos y {cambios} cambios de estado registrados en esta sesión de
              prueba.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button onClick={() => exportar("vuelos")}>
                <Download className="size-4" aria-hidden />
                Exportar listado de vuelos
              </Button>
              <Button variant="secondary" onClick={() => exportar("historial")}>
                <Download className="size-4" aria-hidden />
                Exportar historial de cambios
              </Button>
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              Maqueta: la exportación solo se representa; el formato del archivo está pendiente de
              definir.
            </p>
          </div>
        </TabsContent>
      </Tabs>
    </section>
  );
}
