-- Datos semilla ficticios v0.5. Ejecutar después de schema.sql v0.5.
-- Son los mismos de mocks/db.seed.json: catálogo aprobado en GV-29 y vuelos de GV-21.
-- tests/db/verificar_modelo.py comprueba que ambos archivos coincidan.
-- Contraseñas de prueba (cumplen la política AUT-01; el hash es bcrypt costo 12):
--   admin.qa / Adm1n-Simulador-26    consulta.uno / Consulta-Uno-26x    consulta.dos / Consulta-Dos-26x
PRAGMA foreign_keys = ON;

INSERT INTO users (id, full_name, username, email, password_hash, role) VALUES
  (1, 'Administrador QA', 'admin.qa', 'admin.qa@simulador.test', '$2b$12$AD68fa8fToArx3HK94WtRuuqmhFJGCIzs1mvPpQRrMWSFBRdD8Xay', 'administrador'),
  (2, 'Consulta Uno', 'consulta.uno', 'consulta.uno@simulador.test', '$2b$12$vu46Ya/lq.mdZpcGuLOTdeg.1a3Tp/m2GmMZs3dPhjFBkcqJEXT1.', 'consulta'),
  (3, 'Consulta Dos', 'consulta.dos', 'consulta.dos@simulador.test', '$2b$12$baaOYHWjsMAT4SFKPlZVOeG9xwDGF3WGTrZ.i32VqgyHhLROq9ipe', 'consulta');

-- Los códigos y nombres de los aeródromos son reales, salvo SCF9: sintético e inactivo para pruebas negativas.
INSERT INTO airports (id, code, name, city, timezone, node_type, active) VALUES
  (1, 'SCTB', 'Eulogio Sánchez (Tobalaba)', 'Santiago', 'America/Santiago', 'referencia', 1),
  (2, 'SCLC', 'Municipal de Vitacura', 'Santiago', 'America/Santiago', 'enlace', 1),
  (3, 'SCSN', 'Santo Domingo', 'Santo Domingo', 'America/Santiago', 'destino', 1),
  (4, 'SCVM', 'Viña del Mar (Rodelillo)', 'Viña del Mar', 'America/Santiago', 'destino', 1),
  (5, 'SCF9', 'Aeródromo sintético inactivo', 'Prueba QA', 'America/Santiago', 'destino', 0);

INSERT INTO airlines (id, code, name, active) VALUES
  (1, 'AND', 'Andes Air', 1),
  (2, 'PSU', 'Pacífico Sur', 1),
  (3, 'CEX', 'Cordillera Express', 1),
  (4, 'ACW', 'Aconcagua Wings', 1);

-- Modelos de aeronave, sin matrículas. Antonov An-2 queda inactivo para pruebas negativas.
INSERT INTO aircraft_types (id, model, active) VALUES
  (1, 'Cessna 208B', 1),
  (2, 'Beechcraft King Air', 1),
  (3, 'Pilatus PC-12', 1),
  (4, 'Piper PA-34', 1),
  (5, 'Cessna 172S', 1),
  (6, 'Cirrus SR22', 1),
  (7, 'Antonov An-2', 0);

-- Vuelos con sus horarios originales. El historial lo escriben los disparadores.
INSERT INTO flights (id, operation_id, airline_id, origin_id, destination_id, aircraft_type_id, departure_utc, arrival_utc, created_by, updated_by, created_at_utc, updated_at_utc) VALUES
  (1, 'AND-101', 1, 2, 1, 1, '2026-11-26T12:00:00Z', '2026-11-26T12:25:00Z', 1, 1, '2026-11-25T12:00:00Z', '2026-11-25T12:00:00Z'),
  (2, 'PSU-204', 2, 1, 3, 2, '2026-11-26T14:30:00Z', '2026-11-26T15:10:00Z', 1, 1, '2026-11-25T12:05:00Z', '2026-11-25T12:05:00Z'),
  (3, 'CEX-308', 3, 4, 1, 3, '2026-11-26T15:35:00Z', '2026-11-26T16:15:00Z', 1, 1, '2026-11-25T12:10:00Z', '2026-11-25T12:10:00Z'),
  (4, 'ACW-412', 4, 1, 2, 4, '2026-11-26T18:15:00Z', '2026-11-26T18:35:00Z', 1, 1, '2026-11-25T12:15:00Z', '2026-11-25T12:15:00Z'),
  (5, 'AND-109', 1, 3, 1, 5, '2026-11-26T19:45:00Z', '2026-11-26T20:25:00Z', 1, 1, '2026-11-25T12:20:00Z', '2026-11-25T12:20:00Z'),
  (6, 'PSU-215', 2, 1, 4, 3, '2026-11-27T13:00:00Z', '2026-11-27T13:40:00Z', 1, 1, '2026-11-25T12:25:00Z', '2026-11-25T12:25:00Z'),
  (7, 'CEX-319', 3, 2, 1, 6, '2026-11-27T15:20:00Z', '2026-11-27T15:40:00Z', 1, 1, '2026-11-25T12:30:00Z', '2026-11-25T12:30:00Z');

-- Operaciones posteriores, en orden cronológico.
UPDATE flights SET status = 'Cancelado', status_reason = 'Mantenimiento preventivo aeronave',
  revision = revision + 1, updated_by = 1, updated_at_utc = '2026-11-26T10:15:04Z' WHERE operation_id = 'AND-109';
UPDATE flights SET status = 'Retrasado', departure_utc = '2026-11-26T16:00:00Z', arrival_utc = '2026-11-26T16:40:00Z', status_reason = 'Restricción visibilidad matinal en SCVM',
  revision = revision + 1, updated_by = 1, updated_at_utc = '2026-11-26T11:40:12Z' WHERE operation_id = 'CEX-308';
UPDATE flights SET status = 'En Horario',
  revision = revision + 1, updated_by = 1, updated_at_utc = '2026-11-26T11:45:00Z' WHERE operation_id = 'AND-101';
UPDATE flights SET status = 'Aterrizado',
  revision = revision + 1, updated_by = 1, updated_at_utc = '2026-11-26T12:25:00Z' WHERE operation_id = 'AND-101';
UPDATE flights SET status = 'En Horario',
  revision = revision + 1, updated_by = 1, updated_at_utc = '2026-11-26T13:45:00Z' WHERE operation_id = 'PSU-204';

-- Una confirmación y una notificación simulada por operación. history_id es el primer cambio de cada una.
INSERT INTO confirmations (id, code, flight_id, history_id, change_type, created_by, created_at_utc) VALUES
  (1, 'C-0001', 1, 1, 'creacion', 1, '2026-11-25T12:00:00Z'),
  (2, 'C-0002', 2, 2, 'creacion', 1, '2026-11-25T12:05:00Z'),
  (3, 'C-0003', 3, 3, 'creacion', 1, '2026-11-25T12:10:00Z'),
  (4, 'C-0004', 4, 4, 'creacion', 1, '2026-11-25T12:15:00Z'),
  (5, 'C-0005', 5, 5, 'creacion', 1, '2026-11-25T12:20:00Z'),
  (6, 'C-0006', 6, 6, 'creacion', 1, '2026-11-25T12:25:00Z'),
  (7, 'C-0007', 7, 7, 'creacion', 1, '2026-11-25T12:30:00Z'),
  (8, 'C-0008', 5, 8, 'cancelacion', 1, '2026-11-26T10:15:04Z'),
  (9, 'C-0009', 3, 9, 'retraso', 1, '2026-11-26T11:40:12Z'),
  (10, 'C-0010', 1, 12, 'cambio_estado', 1, '2026-11-26T11:45:00Z'),
  (11, 'C-0011', 1, 13, 'cambio_estado', 1, '2026-11-26T12:25:00Z'),
  (12, 'C-0012', 2, 14, 'cambio_estado', 1, '2026-11-26T13:45:00Z');

INSERT INTO notifications (id, confirmation_id, channel, recipient, status, created_at_utc)
SELECT id, id, 'bitacora', 'operaciones@simulador.test', 'simulada', created_at_utc FROM confirmations ORDER BY id;
