const partes = (instante: Date, zona: string) => {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: zona,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(instante)
      .map((x) => [x.type, x.value]),
  );
  return { fecha: `${p["day"]}/${p["month"]}/${p["year"]}`, hora: `${p["hour"]}:${p["minute"]}` };
};

/** Un horario en UTC: "26/11/2026 14:30 UTC". */
export const horarioUtc = (isoUtc: string) => {
  const { fecha, hora } = partes(new Date(isoUtc), "UTC");
  return `${fecha} ${hora} UTC`;
};

/**
 * Un horario UTC en UTC y en la hora local de un aeródromo (RN-AER-06), sin usar la zona del
 * equipo. La fecha local solo aparece cuando difiere de la fecha UTC. Lanza `RangeError` si el
 * navegador no conoce la zona: para mostrarla en pantalla, usa `horaLocal`.
 */
export const horarioUtcYLocal = (isoUtc: string, zona: string, codigo: string) => {
  const instante = new Date(isoUtc);
  const enUtc = partes(instante, "UTC");
  const enZona = partes(instante, zona);
  const utc = horarioUtc(isoUtc);
  const dia = enZona.fecha === enUtc.fecha ? "" : `${enZona.fecha} `;
  const local = `${dia}${enZona.hora} hora local (${codigo})`;
  return { utc, local, texto: `${utc} · ${local}` };
};

/** La hora local de un aeródromo, o `null` si el navegador no conoce una zona que la API sí acepta. */
export const horaLocal = (isoUtc: string, zona: string, codigo: string): string | null => {
  try {
    return horarioUtcYLocal(isoUtc, zona, codigo).local;
  } catch (error) {
    if (error instanceof RangeError) return null;
    throw error;
  }
};
