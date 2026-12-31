import type { DatabaseSync } from "node:sqlite";

export interface EventoAuditoria {
  user_id: number | null;
  action: string;
  entity: string;
  entity_id: string | null;
  result: "exito" | "rechazo";
  reason?: string | null;
  detail?: string | null;
  created_at_utc?: string;
}

export function registrarAuditoria(db: DatabaseSync, evento: EventoAuditoria): void {
  const fecha = evento.created_at_utc ?? new Date().toISOString().replace(/\.\d{3}Z$/, "Z");

  db.prepare(
    `
    INSERT INTO audit_log (
      user_id,
      action,
      entity,
      entity_id,
      result,
      reason,
      detail,
      created_at_utc
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `,
  ).run(
    evento.user_id,
    evento.action,
    evento.entity,
    evento.entity_id,
    evento.result,
    evento.reason ?? null,
    evento.detail ?? null,
    fecha,
  );
}
