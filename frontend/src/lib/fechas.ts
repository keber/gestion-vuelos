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
