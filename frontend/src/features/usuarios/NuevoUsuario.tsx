import { useId, useState } from "react";
import { toast } from "sonner";

import { CampoTexto } from "@/components/CampoTexto";
import { Button } from "@/components/ui/button";
import { useSesion } from "@/features/acceso/sesion";
import {
  CAMPOS_USUARIO,
  type CampoUsuario,
  crearUsuario,
  type DatosUsuario,
  validarNuevoUsuario,
} from "@/features/usuarios/usuarios";
import { ErrorApi } from "@/lib/api";
import { erroresDeFormulario, type ErroresFormulario } from "@/lib/errores";
import { useFocoTrasEnvio } from "@/lib/foco";
import { leerSesion } from "@/lib/sesion-guardada";

const VACIO: DatosUsuario = { full_name: "", username: "", email: "", password: "", role: null };
const SIN_ERRORES: ErroresFormulario<CampoUsuario> = { campos: {}, general: null };
const ROLES = [
  { valor: "consulta", texto: "Consulta" },
  { valor: "administrador", texto: "Administrador" },
] as const;

/** Formulario para crear un usuario (solo Administrador). */
export function NuevoUsuario() {
  const { reintentar: comprobarSesion } = useSesion();
  const [datos, setDatos] = useState(VACIO);
  const [errores, setErrores] = useState(SIN_ERRORES);
  const [enviando, setEnviando] = useState(false);
  const formulario = useFocoTrasEnvio(errores, enviando);
  const idRol = useId();

  const cambiar = (cambio: Partial<DatosUsuario>) => setDatos((d) => ({ ...d, ...cambio }));

  const crear = async () => {
    if (enviando) return;
    const campos = validarNuevoUsuario(datos);
    setErrores({ campos, general: null });
    if (Object.keys(campos).length > 0) return;

    // Si al llegar la respuesta la sesión se cerró o es otra, el resultado ya no le corresponde.
    const token = leerSesion()?.token;
    const mismaSesion = () => leerSesion()?.token === token;
    setEnviando(true);
    try {
      const { username, role } = await crearUsuario(datos);
      if (!mismaSesion()) return;
      setDatos(VACIO);
      const rol = ROLES.find((r) => r.valor === role)?.texto;
      toast(`Usuario ${username} creado con rol ${rol}`);
    } catch (error) {
      if (!mismaSesion()) return;
      if (error instanceof ErrorApi && error.estado === 401) comprobarSesion();
      else setErrores(erroresDeFormulario(error, CAMPOS_USUARIO));
    } finally {
      setEnviando(false);
    }
  };

  return (
    <form
      ref={formulario}
      className="max-w-2xl rounded-lg border bg-card p-4"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void crear();
      }}
    >
      <h2 className="font-semibold">Crear usuario</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Usa solo datos ficticios. Todos los campos son obligatorios.
      </p>
      <fieldset disabled={enviando} className="min-w-0">
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <CampoTexto
            rotulo="Nombre"
            autoComplete="off"
            valor={datos.full_name}
            alCambiar={(full_name) => cambiar({ full_name })}
            error={errores.campos.full_name}
          />
          <CampoTexto
            rotulo="Usuario"
            autoComplete="off"
            valor={datos.username}
            alCambiar={(username) => cambiar({ username })}
            ayuda="De 3 a 30 letras sin tilde, dígitos, puntos, guiones o guiones bajos."
            error={errores.campos.username}
          />
          <CampoTexto
            rotulo="Correo electrónico"
            type="email"
            autoComplete="off"
            valor={datos.email}
            alCambiar={(email) => cambiar({ email })}
            error={errores.campos.email}
          />
          <CampoTexto
            rotulo="Contraseña"
            type="password"
            autoComplete="new-password"
            valor={datos.password}
            alCambiar={(password) => cambiar({ password })}
            ayuda="De 10 a 64 caracteres, con mayúsculas, minúsculas y dígitos, sin contener el usuario."
            error={errores.campos.password}
          />
          <div
            role="radiogroup"
            aria-labelledby={idRol}
            aria-describedby={errores.campos.role ? `${idRol}-error` : undefined}
            aria-invalid={errores.campos.role ? true : undefined}
            className="grid gap-1.5 text-sm sm:col-span-2"
          >
            <span id={idRol} className="font-medium leading-none">
              Rol
            </span>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {ROLES.map((r) => (
                <label key={r.valor} className="flex cursor-pointer items-center gap-2 py-1">
                  <input
                    type="radio"
                    name={idRol}
                    className="size-4 accent-primary"
                    checked={datos.role === r.valor}
                    onChange={() => cambiar({ role: r.valor })}
                  />
                  {r.texto}
                </label>
              ))}
            </div>
            {errores.campos.role ? (
              <p id={`${idRol}-error`} role="alert" className="text-destructive">
                {errores.campos.role}
              </p>
            ) : null}
          </div>
        </div>
        {errores.general ? (
          <p role="alert" className="mt-4 text-sm text-destructive">
            {errores.general}
          </p>
        ) : null}
        <Button type="submit" className="mt-5">
          Crear usuario
        </Button>
      </fieldset>
    </form>
  );
}
