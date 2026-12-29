-- =====================================================================
-- schema.sql  v0.5  –  Simulador de Gestión de Vuelos (SQLite). Datos simulados con referencias reales: ver docs/datos-simulados.md.
-- Implementa docs/modelo_de_datos/modelo_de_datos_v0.5.md, alineado con contracts/openapi.yaml.
-- IMPORTANTE: SQLite activa las claves foráneas por conexión.
-- La aplicación debe ejecutar  PRAGMA foreign_keys = ON;  al abrir la base.
-- Fechas: texto ISO 8601 UTC  AAAA-MM-DDThh:mm:ssZ  (20 caracteres).
-- Los formatos de tipo expresión regular se validan con GLOB (aproximación).
-- =====================================================================
PRAGMA foreign_keys = ON;
PRAGMA user_version = 5;

-- ---------------------------------------------------------------------
-- 1. Usuarios, intentos de acceso y sesiones
-- ---------------------------------------------------------------------
CREATE TABLE users (
  id                   INTEGER PRIMARY KEY,
  full_name            TEXT NOT NULL
                       CHECK (length(full_name) BETWEEN 2 AND 100 AND full_name = trim(full_name)),
  username             TEXT NOT NULL UNIQUE COLLATE NOCASE
                       CHECK (length(username) BETWEEN 3 AND 30
                              AND username NOT GLOB '*[^A-Za-z0-9._-]*'),
  email                TEXT NOT NULL UNIQUE COLLATE NOCASE
                       CHECK (length(email) BETWEEN 6 AND 254
                              AND email = lower(email)
                              AND email NOT GLOB '*[ ]*'
                              AND email LIKE '_%@_%._%'),
  password_hash        TEXT NOT NULL
                       CHECK (length(password_hash) = 60
                              AND password_hash GLOB '$2[aby]$[0-9][0-9]$*'),
  role                 TEXT NOT NULL CHECK (role IN ('consulta','administrador')),
  active               INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1)),
  failed_attempts      INTEGER NOT NULL DEFAULT 0 CHECK (failed_attempts BETWEEN 0 AND 5),
  locked_until_utc     TEXT CHECK (locked_until_utc IS NULL OR locked_until_utc GLOB
                         '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  last_login_utc       TEXT CHECK (last_login_utc IS NULL OR last_login_utc GLOB
                         '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  password_changed_utc TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
                       CHECK (password_changed_utc GLOB
                         '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  created_at_utc       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
                       CHECK (created_at_utc GLOB
                         '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z')
);

CREATE TABLE login_attempts (
  id                 INTEGER PRIMARY KEY,
  username_attempted TEXT NOT NULL CHECK (length(username_attempted) BETWEEN 1 AND 64),
  user_id            INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  success            INTEGER NOT NULL CHECK (success IN (0,1)),
  reason             TEXT NOT NULL CHECK (reason IN ('ok','credenciales','desconocido','inactivo','bloqueado')),
  source_ip          TEXT CHECK (source_ip IS NULL OR length(source_ip) BETWEEN 7 AND 45),
  attempted_at_utc   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
                     CHECK (attempted_at_utc GLOB
                       '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z')
);
CREATE INDEX ix_login_attempts_user ON login_attempts(username_attempted, attempted_at_utc);
CREATE INDEX ix_login_attempts_uid  ON login_attempts(user_id);

CREATE TABLE sessions (
  id             INTEGER PRIMARY KEY,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  token_hash     TEXT NOT NULL UNIQUE
                 CHECK (length(token_hash) = 64 AND token_hash NOT GLOB '*[^0-9a-f]*'),
  created_at_utc TEXT NOT NULL CHECK (created_at_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  last_seen_utc  TEXT NOT NULL CHECK (last_seen_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  expires_at_utc TEXT NOT NULL CHECK (expires_at_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  revoked_at_utc TEXT CHECK (revoked_at_utc IS NULL OR revoked_at_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  CHECK (expires_at_utc > created_at_utc)
);
CREATE INDEX ix_sessions_user    ON sessions(user_id);
CREATE INDEX ix_sessions_expires ON sessions(expires_at_utc);

-- ---------------------------------------------------------------------
-- 2. Catálogos
-- ---------------------------------------------------------------------
CREATE TABLE airports (
  id        INTEGER PRIMARY KEY,
  code      TEXT NOT NULL UNIQUE
            CHECK (length(code) = 4 AND code GLOB '[A-Z][A-Z][A-Z][A-Z0-9]'),
  name      TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 3 AND 80 AND name = trim(name)),
  city      TEXT NOT NULL CHECK (length(trim(city)) BETWEEN 2 AND 60 AND city = trim(city)),
  timezone  TEXT NOT NULL CHECK (length(timezone) BETWEEN 3 AND 40 AND timezone GLOB '[A-Za-z]*/*'),
  node_type TEXT NOT NULL DEFAULT 'destino' CHECK (node_type IN ('referencia','enlace','destino')),
  active    INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);
-- Un solo aeródromo de referencia y uno de enlace
CREATE UNIQUE INDEX ux_airports_node_type ON airports(node_type)
  WHERE node_type IN ('referencia','enlace');

CREATE TABLE airlines (
  id     INTEGER PRIMARY KEY,
  code   TEXT NOT NULL UNIQUE CHECK (length(code) = 3 AND code GLOB '[A-Z][A-Z][A-Z]'),
  name   TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 3 AND 60 AND name = trim(name)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

CREATE TABLE aircraft_types (
  id     INTEGER PRIMARY KEY,
  model  TEXT NOT NULL UNIQUE COLLATE NOCASE
         CHECK (length(trim(model)) BETWEEN 3 AND 40 AND model = trim(model)),
  active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0,1))
);

-- ---------------------------------------------------------------------
-- 3. Estados de vuelo y matriz de transiciones (P-03 cerrado)
-- ---------------------------------------------------------------------
CREATE TABLE flight_statuses (
  code        TEXT PRIMARY KEY CHECK (length(code) BETWEEN 3 AND 20),
  is_terminal INTEGER NOT NULL DEFAULT 0 CHECK (is_terminal IN (0,1))
);

CREATE TABLE flight_status_transitions (
  from_status     TEXT NOT NULL REFERENCES flight_statuses(code),
  to_status       TEXT NOT NULL REFERENCES flight_statuses(code),
  requires_reason INTEGER NOT NULL DEFAULT 0 CHECK (requires_reason IN (0,1)),
  PRIMARY KEY (from_status, to_status),
  CHECK (from_status <> to_status)
);

INSERT INTO flight_statuses (code, is_terminal) VALUES
  ('Programado',0), ('En Horario',0), ('Retrasado',0),
  ('Cancelado',1), ('Aterrizado',1);

INSERT INTO flight_status_transitions (from_status, to_status, requires_reason) VALUES
  ('Programado','En Horario',0), ('Programado','Retrasado',1), ('Programado','Cancelado',0),
  ('En Horario','Retrasado',1),  ('En Horario','Cancelado',0), ('En Horario','Aterrizado',0),
  ('Retrasado','En Horario',0),  ('Retrasado','Cancelado',0),  ('Retrasado','Aterrizado',0);

-- ---------------------------------------------------------------------
-- 4. Vuelos
-- ---------------------------------------------------------------------
CREATE TABLE flights (
  id               INTEGER PRIMARY KEY,
  operation_id     TEXT NOT NULL UNIQUE
                   CHECK (length(operation_id) = 7 AND operation_id GLOB '[A-Z][A-Z][A-Z]-[0-9][0-9][0-9]'),
  airline_id       INTEGER NOT NULL REFERENCES airlines(id)  ON DELETE RESTRICT,
  origin_id        INTEGER NOT NULL REFERENCES airports(id)  ON DELETE RESTRICT,
  destination_id   INTEGER NOT NULL REFERENCES airports(id)  ON DELETE RESTRICT,
  aircraft_type_id INTEGER REFERENCES aircraft_types(id)     ON DELETE RESTRICT,
  departure_utc    TEXT NOT NULL CHECK (departure_utc GLOB
                     '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  arrival_utc      TEXT NOT NULL CHECK (arrival_utc GLOB
                     '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  status           TEXT NOT NULL DEFAULT 'Programado' REFERENCES flight_statuses(code),
  -- Motivo de la operación en curso: el disparador lo copia al historial y lo deja en nulo.
  status_reason    TEXT CHECK (status_reason IS NULL
                     OR (length(status_reason) BETWEEN 5 AND 200 AND status_reason = trim(status_reason))),
  -- Número de la última operación. Cada UPDATE lo aumenta en 1; agrupa sus cambios en el historial.
  revision         INTEGER NOT NULL DEFAULT 1 CHECK (revision >= 1),
  created_by       INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  updated_by       INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at_utc   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
                   CHECK (created_at_utc GLOB
                     '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  updated_at_utc   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
                   CHECK (updated_at_utc GLOB
                     '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  CHECK (origin_id <> destination_id),          -- RN-AER-02
  CHECK (arrival_utc > departure_utc)
);
CREATE INDEX idx_flights_departure ON flights(departure_utc);
CREATE INDEX idx_flights_status_departure    ON flights(status, departure_utc);
CREATE INDEX idx_flights_airline   ON flights(airline_id);
CREATE INDEX idx_flights_origin    ON flights(origin_id);
CREATE INDEX idx_flights_destination      ON flights(destination_id);

-- ---------------------------------------------------------------------
-- 5. Historial, confirmaciones, notificaciones y auditoría
-- ---------------------------------------------------------------------
CREATE TABLE flight_history (
  id             INTEGER PRIMARY KEY,
  flight_id      INTEGER NOT NULL REFERENCES flights(id) ON DELETE RESTRICT,
  revision       INTEGER NOT NULL CHECK (revision >= 1),   -- operación que hizo el cambio
  field          TEXT NOT NULL CHECK (field IN ('status','departure_utc','arrival_utc','aircraft_type')),
  previous_value TEXT CHECK (previous_value IS NULL OR length(previous_value) BETWEEN 1 AND 40),
  new_value      TEXT CHECK (new_value IS NULL OR length(new_value) BETWEEN 1 AND 40),
  reason         TEXT CHECK (reason IS NULL OR length(reason) BETWEEN 5 AND 200),
  author_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  changed_at_utc TEXT NOT NULL CHECK (changed_at_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  UNIQUE (flight_id, revision, field),
  -- Previo nulo: creación o vuelo sin modelo. Nuevo nulo: se quitó el modelo.
  CHECK (previous_value IS NOT NULL OR field = 'aircraft_type' OR (field = 'status' AND revision = 1)),
  CHECK (new_value IS NOT NULL OR field = 'aircraft_type')
);

CREATE TABLE confirmations (
  id             INTEGER PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE
                 CHECK (length(code) BETWEEN 6 AND 8 AND code GLOB 'C-[0-9][0-9][0-9][0-9]*'
                        AND substr(code,3) NOT GLOB '*[^0-9]*'),
  flight_id      INTEGER NOT NULL REFERENCES flights(id)        ON DELETE RESTRICT,
  -- Primer cambio de la operación; único porque hay una confirmación por operación.
  history_id     INTEGER NOT NULL UNIQUE REFERENCES flight_history(id) ON DELETE RESTRICT,
  change_type    TEXT NOT NULL CHECK (change_type IN
                   ('creacion','modificacion','retraso','cancelacion','cambio_estado')),
  created_by     INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at_utc TEXT NOT NULL CHECK (created_at_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z')
);

CREATE TABLE notifications (
  id              INTEGER PRIMARY KEY,
  confirmation_id INTEGER NOT NULL REFERENCES confirmations(id) ON DELETE RESTRICT,
  channel         TEXT NOT NULL CHECK (length(channel) BETWEEN 3 AND 20 AND channel = lower(channel)),
  recipient       TEXT NOT NULL CHECK (length(recipient) BETWEEN 5 AND 254),  -- destinatario ficticio
  status          TEXT NOT NULL CHECK (status IN ('simulada','fallida')),
  created_at_utc  TEXT NOT NULL CHECK (created_at_utc GLOB
                    '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z')
);

CREATE TABLE audit_log (
  id             INTEGER PRIMARY KEY,
  user_id        INTEGER REFERENCES users(id) ON DELETE RESTRICT,
  action         TEXT NOT NULL CHECK (length(action) BETWEEN 3 AND 40 AND action NOT GLOB '*[^a-z0-9_]*'),
  entity         TEXT NOT NULL CHECK (length(entity) BETWEEN 3 AND 40),
  entity_id      TEXT,
  result         TEXT NOT NULL CHECK (result IN ('exito','rechazo')),
  reason         TEXT CHECK (reason IS NULL OR length(reason) BETWEEN 3 AND 200),   -- motivo del rechazo
  detail         TEXT CHECK (detail IS NULL OR length(detail) <= 500),
  created_at_utc TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
                 CHECK (created_at_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  CHECK (reason IS NULL OR result = 'rechazo')
);
CREATE INDEX ix_audit_user    ON audit_log(user_id, created_at_utc);
CREATE INDEX idx_audit_entity  ON audit_log(entity, entity_id);

-- ---------------------------------------------------------------------
-- 6. Disparadores: alta, identificador, rutas y catálogos activos (RN-AER-01, P-06, P-08)
-- ---------------------------------------------------------------------
CREATE TRIGGER trg_flights_alta BEFORE INSERT ON flights
WHEN NEW.status <> 'Programado' OR NEW.status_reason IS NOT NULL OR NEW.revision <> 1
BEGIN SELECT RAISE(ABORT,'Un vuelo nace en estado Programado, sin motivo y con revision 1'); END;

CREATE TRIGGER trg_flights_prefijo BEFORE INSERT ON flights
WHEN substr(NEW.operation_id,1,3) <> (SELECT code FROM airlines WHERE id = NEW.airline_id)
BEGIN SELECT RAISE(ABORT,'P-06: el prefijo del identificador no coincide con la aerolinea'); END;

CREATE TRIGGER trg_flights_prefijo_upd BEFORE UPDATE OF airline_id ON flights
WHEN substr(NEW.operation_id,1,3) <> (SELECT code FROM airlines WHERE id = NEW.airline_id)
BEGIN SELECT RAISE(ABORT,'P-06: el prefijo del identificador no coincide con la aerolinea'); END;

CREATE TRIGGER trg_flights_identificador BEFORE UPDATE OF operation_id ON flights
WHEN NEW.operation_id <> OLD.operation_id
BEGIN SELECT RAISE(ABORT,'P-06: el identificador de operacion no cambia'); END;

CREATE TRIGGER trg_flights_ruta BEFORE INSERT ON flights
WHEN NOT EXISTS (SELECT 1 FROM airports
                 WHERE id IN (NEW.origin_id, NEW.destination_id) AND node_type IN ('referencia','enlace'))
BEGIN SELECT RAISE(ABORT,'P-08: la ruta debe incluir SCTB o SCLC'); END;

-- El contrato solo permite editar horarios y modelo de aeronave.
CREATE TRIGGER trg_flights_ruta_upd BEFORE UPDATE OF origin_id, destination_id ON flights
WHEN NEW.origin_id <> OLD.origin_id OR NEW.destination_id <> OLD.destination_id
BEGIN SELECT RAISE(ABORT,'GV-49: la ruta no cambia; se cancela el vuelo y se programa otro'); END;

CREATE TRIGGER trg_flights_catalogs_activos BEFORE INSERT ON flights
BEGIN
  SELECT RAISE(ABORT,'RN-AER-01: aeropuerto o aerolinea inactivo') WHERE (SELECT active FROM airlines WHERE id = NEW.airline_id) = 0;
  SELECT RAISE(ABORT,'RN-AER-01: aeropuerto o aerolinea inactivo') WHERE (SELECT active FROM airports WHERE id = NEW.origin_id) = 0;
  SELECT RAISE(ABORT,'RN-AER-01: aeropuerto o aerolinea inactivo') WHERE (SELECT active FROM airports WHERE id = NEW.destination_id) = 0;
  SELECT RAISE(ABORT,'RN-AER-01: modelo de aeronave inactivo')
   WHERE NEW.aircraft_type_id IS NOT NULL AND (SELECT active FROM aircraft_types WHERE id = NEW.aircraft_type_id) = 0;
END;

CREATE TRIGGER trg_flights_catalogs_activos_upd BEFORE UPDATE OF airline_id, origin_id, destination_id, aircraft_type_id ON flights
BEGIN
  SELECT RAISE(ABORT,'RN-AER-01: aeropuerto o aerolinea inactivo')
   WHERE NEW.airline_id <> OLD.airline_id AND (SELECT active FROM airlines WHERE id = NEW.airline_id) = 0;
  SELECT RAISE(ABORT,'RN-AER-01: aeropuerto o aerolinea inactivo')
   WHERE NEW.origin_id <> OLD.origin_id AND (SELECT active FROM airports WHERE id = NEW.origin_id) = 0;
  SELECT RAISE(ABORT,'RN-AER-01: aeropuerto o aerolinea inactivo')
   WHERE NEW.destination_id <> OLD.destination_id AND (SELECT active FROM airports WHERE id = NEW.destination_id) = 0;
  SELECT RAISE(ABORT,'RN-AER-01: modelo de aeronave inactivo')
   WHERE NEW.aircraft_type_id IS NOT NULL AND NEW.aircraft_type_id IS NOT OLD.aircraft_type_id
     AND (SELECT active FROM aircraft_types WHERE id = NEW.aircraft_type_id) = 0;
END;

-- No se desactiva un catálogo con vuelos vigentes (no terminales)
CREATE TRIGGER trg_airports_desactivar BEFORE UPDATE OF active ON airports
WHEN NEW.active = 0 AND OLD.active = 1 AND EXISTS (
  SELECT 1 FROM flights f JOIN flight_statuses s ON s.code = f.status
  WHERE s.is_terminal = 0 AND (f.origin_id = OLD.id OR f.destination_id = OLD.id))
BEGIN SELECT RAISE(ABORT,'No se puede desactivar un aeropuerto con vuelos vigentes'); END;

CREATE TRIGGER trg_airlines_desactivar BEFORE UPDATE OF active ON airlines
WHEN NEW.active = 0 AND OLD.active = 1 AND EXISTS (
  SELECT 1 FROM flights f JOIN flight_statuses s ON s.code = f.status
  WHERE s.is_terminal = 0 AND f.airline_id = OLD.id)
BEGIN SELECT RAISE(ABORT,'No se puede desactivar una aerolinea con vuelos vigentes'); END;

CREATE TRIGGER trg_aircraft_types_desactivar BEFORE UPDATE OF active ON aircraft_types
WHEN NEW.active = 0 AND OLD.active = 1 AND EXISTS (
  SELECT 1 FROM flights f JOIN flight_statuses s ON s.code = f.status
  WHERE s.is_terminal = 0 AND f.aircraft_type_id = OLD.id)
BEGIN SELECT RAISE(ABORT,'No se puede desactivar un modelo de aeronave con vuelos vigentes'); END;

-- ---------------------------------------------------------------------
-- 7. Disparadores: estados terminales y transiciones (RF-AER-08, RN-AER-07)
-- La API traduce a 409 los mensajes de RN-AER-07 y de transición no permitida, y a 400 el de Retrasado (GV-59).
-- ---------------------------------------------------------------------
CREATE TRIGGER trg_flights_terminal_lock
BEFORE UPDATE OF status, departure_utc, arrival_utc, aircraft_type_id, airline_id, origin_id, destination_id ON flights
WHEN (SELECT is_terminal FROM flight_statuses WHERE code = OLD.status) = 1
 AND (NEW.status <> OLD.status OR NEW.departure_utc <> OLD.departure_utc OR NEW.arrival_utc <> OLD.arrival_utc
      OR NEW.aircraft_type_id IS NOT OLD.aircraft_type_id OR NEW.airline_id <> OLD.airline_id
      OR NEW.origin_id <> OLD.origin_id OR NEW.destination_id <> OLD.destination_id)
BEGIN SELECT RAISE(ABORT,'RN-AER-07: vuelo en estado terminal, no admite cambios'); END;

CREATE TRIGGER trg_flights_transicion
BEFORE UPDATE OF status ON flights
WHEN NEW.status <> OLD.status
 AND NOT EXISTS (SELECT 1 FROM flight_status_transitions
                 WHERE from_status = OLD.status AND to_status = NEW.status)
BEGIN SELECT RAISE(ABORT,'RF-AER-08: transicion de estado no permitida'); END;

CREATE TRIGGER trg_flights_delay_requirements
BEFORE UPDATE OF status ON flights
WHEN NEW.status <> OLD.status
 AND (SELECT requires_reason FROM flight_status_transitions
      WHERE from_status = OLD.status AND to_status = NEW.status) = 1
 AND (NEW.status_reason IS NULL OR NEW.departure_utc <= OLD.departure_utc)
BEGIN SELECT RAISE(ABORT,'RF-AER-08: Retrasado exige motivo y una nueva salida posterior a la vigente'); END;

-- Sin cambio de estado, el motivo solo corresponde a otro retraso de un vuelo ya Retrasado (GV-47).
CREATE TRIGGER trg_flights_motivo
BEFORE UPDATE OF status_reason ON flights
WHEN NEW.status_reason IS NOT NULL AND NEW.status = OLD.status
 AND (OLD.status <> 'Retrasado' OR NEW.departure_utc <= OLD.departure_utc)
BEGIN SELECT RAISE(ABORT,'GV-47: el motivo exige un cambio de estado, u otro retraso con una nueva salida posterior a la vigente'); END;

-- RN-AER-04: cada operación aumenta la revisión en 1, e informa autor y fecha en el mismo UPDATE.
-- No se exige una fecha distinta: dos operaciones pueden ocurrir en el mismo segundo.
CREATE TRIGGER trg_flights_revision
BEFORE UPDATE ON flights
WHEN NEW.revision <> OLD.revision + (OLD.status <> NEW.status OR OLD.departure_utc <> NEW.departure_utc
      OR OLD.arrival_utc <> NEW.arrival_utc OR NEW.aircraft_type_id IS NOT OLD.aircraft_type_id)
BEGIN SELECT RAISE(ABORT,'RN-AER-04: la revision aumenta en 1 con cada cambio, y solo si algo cambia'); END;

-- RN-AER-07: sin borrado físico
CREATE TRIGGER trg_flights_no_delete BEFORE DELETE ON flights
BEGIN SELECT RAISE(ABORT,'RN-AER-07: los vuelos no se eliminan; la cancelacion cambia el estado'); END;

CREATE TRIGGER trg_history_no_update BEFORE UPDATE ON flight_history
BEGIN SELECT RAISE(ABORT,'RN-AER-04: el historial no se modifica'); END;
CREATE TRIGGER trg_history_no_delete BEFORE DELETE ON flight_history
BEGIN SELECT RAISE(ABORT,'RN-AER-07: el historial no se elimina'); END;

-- ---------------------------------------------------------------------
-- 8. Disparadores: historial automático (RF-AER-10, RN-AER-04, P-02, GV-53)
-- Cada operación escribe una fila por campo cambiado, todas con la misma revisión y motivo.
-- Las confirmaciones y notificaciones (RF-AER-09) las crea la API, una por operación.
-- ---------------------------------------------------------------------
CREATE TRIGGER trg_flights_hist_creation AFTER INSERT ON flights
BEGIN
  INSERT INTO flight_history (flight_id, revision, field, previous_value, new_value, author_id, changed_at_utc)
  VALUES (NEW.id, NEW.revision, 'status', NULL, NEW.status, NEW.created_by, NEW.created_at_utc);
END;

CREATE TRIGGER trg_flights_hist_update AFTER UPDATE OF status, departure_utc, arrival_utc, aircraft_type_id ON flights
WHEN NEW.revision <> OLD.revision
BEGIN
  INSERT INTO flight_history (flight_id, revision, field, previous_value, new_value, reason, author_id, changed_at_utc)
  SELECT NEW.id, NEW.revision, 'status', OLD.status, NEW.status, NEW.status_reason, NEW.updated_by, NEW.updated_at_utc
   WHERE NEW.status <> OLD.status;
  INSERT INTO flight_history (flight_id, revision, field, previous_value, new_value, reason, author_id, changed_at_utc)
  SELECT NEW.id, NEW.revision, 'departure_utc', OLD.departure_utc, NEW.departure_utc, NEW.status_reason, NEW.updated_by, NEW.updated_at_utc
   WHERE NEW.departure_utc <> OLD.departure_utc;
  INSERT INTO flight_history (flight_id, revision, field, previous_value, new_value, reason, author_id, changed_at_utc)
  SELECT NEW.id, NEW.revision, 'arrival_utc', OLD.arrival_utc, NEW.arrival_utc, NEW.status_reason, NEW.updated_by, NEW.updated_at_utc
   WHERE NEW.arrival_utc <> OLD.arrival_utc;
  INSERT INTO flight_history (flight_id, revision, field, previous_value, new_value, reason, author_id, changed_at_utc)
  SELECT NEW.id, NEW.revision, 'aircraft_type',
         (SELECT model FROM aircraft_types WHERE id = OLD.aircraft_type_id),
         (SELECT model FROM aircraft_types WHERE id = NEW.aircraft_type_id),
         NEW.status_reason, NEW.updated_by, NEW.updated_at_utc
   WHERE NEW.aircraft_type_id IS NOT OLD.aircraft_type_id;
  -- Así un retraso posterior no puede reutilizar un motivo antiguo.
  UPDATE flights SET status_reason = NULL WHERE id = NEW.id AND status_reason IS NOT NULL;
END;

CREATE TRIGGER trg_confirmations_operacion BEFORE INSERT ON confirmations
WHEN NOT EXISTS (
  SELECT 1 FROM flight_history h
  WHERE h.id = NEW.history_id AND h.flight_id = NEW.flight_id
    AND h.id = (SELECT min(id) FROM flight_history WHERE flight_id = h.flight_id AND revision = h.revision))
BEGIN SELECT RAISE(ABORT,'GV-53: la confirmacion debe apuntar al primer cambio del historial de la operacion'); END;
