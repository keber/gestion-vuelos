export const mismoDia = (iso: string, d: Date) => {
  const x = new Date(iso);
  return (
    x.getFullYear() === d.getFullYear() &&
    x.getMonth() === d.getMonth() &&
    x.getDate() === d.getDate()
  );
};
const dos = (n: number) => String(n).padStart(2, "0");
export const hora = (iso: string) => {
  const d = new Date(iso);
  return `${dos(d.getHours())}:${dos(d.getMinutes())}`;
};
export const fechaCorta = (iso: string) => {
  const d = new Date(iso);
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/** Hora en reloj de 12 horas: "07:30 AM", "03:50 PM". */
export const hora12 = (iso: string) => {
  const d = new Date(iso);
  const h = d.getHours();
  return `${dos(h % 12 === 0 ? 12 : h % 12)}:${dos(d.getMinutes())} ${h < 12 ? "AM" : "PM"}`;
};
export const diaMes = (iso: string) => {
  const d = new Date(iso);
  return `${dos(d.getDate())}/${dos(d.getMonth() + 1)}`;
};
/** Formato de fecha y hora que pidió el usuario: Día/Mes - Hora AM/PM. */
export const fechaHoraCorta = (iso: string) => `${diaMes(iso)} - ${hora12(iso)}`;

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

/**
 * Un horario UTC en UTC y en la hora local de un aeródromo (RN-AER-06), sin usar la zona del
 * equipo. La fecha local solo aparece cuando difiere de la fecha UTC.
 */
export const horarioUtcYLocal = (isoUtc: string, zona: string, codigo: string) => {
  const instante = new Date(isoUtc);
  const enUtc = partes(instante, "UTC");
  const enZona = partes(instante, zona);
  const utc = `${enUtc.fecha} ${enUtc.hora} UTC`;
  const dia = enZona.fecha === enUtc.fecha ? "" : `${enZona.fecha} `;
  const local = `${dia}${enZona.hora} hora local (${codigo})`;
  return { utc, local, texto: `${utc} · ${local}` };
};
