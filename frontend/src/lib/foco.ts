import { useEffect, useRef } from "react";

/**
 * Entrega la `ref` del formulario. Cuando un envío termina o no pasa la validación, lleva el foco
 * al primer campo inválido o, si no hay, al botón de envío. Los campos se deshabilitan mientras se
 * envía, y con eso el navegador les quita el foco.
 */
export function useFocoTrasEnvio(errores: unknown, enviando: boolean) {
  const formulario = useRef<HTMLFormElement>(null);
  const inicial = useRef(errores);

  useEffect(() => {
    const form = formulario.current;
    if (!form || enviando || errores === inicial.current) return;
    // Si la persona ya pasó a otra parte de la página, no se le quita el foco.
    const activo = document.activeElement;
    if (activo && activo !== document.body && !form.contains(activo)) return;
    const destino =
      form.querySelector<HTMLElement>('input[aria-invalid="true"], [aria-invalid="true"] input') ??
      form.querySelector<HTMLElement>('button[type="submit"]');
    destino?.focus();
  }, [errores, enviando]);

  return formulario;
}
