-- =====================================================================
-- schema.sql  v0.4  –  Simulador de Gestión de Vuelos (SQLite). Datos 100 % ficticios.
-- Parte del schema.sql v0.1 del repositorio e integra el modelo de datos v0.4
-- (diccionario, secciones 4 a 6). Conserva los mensajes de error originales.
-- Cambios de v0.4: diccionario con formatos y longitudes, autenticación y
-- bloqueo (users, login_attempts, sessions), 5 estados de vuelo con matriz
-- de transiciones, estados terminales y motivo de retraso.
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
  node_type TEXT NOT NULL CHECK (node_type IN ('referencia','enlace','ficticio')),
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
                   CHECK (length(operation_id) BETWEEN 3 AND 20
                          AND operation_id NOT GLOB '*[^A-Za-z0-9-]*'),
  flight_number    TEXT NOT NULL
                   CHECK (length(flight_number) BETWEEN 3 AND 7
                          AND flight_number NOT GLOB '*[^A-Z0-9]*'
                          AND flight_number GLOB '*[0-9]'),
  airline_id       INTEGER NOT NULL REFERENCES airlines(id)  ON DELETE RESTRICT,
  origin_id        INTEGER NOT NULL REFERENCES airports(id)  ON DELETE RESTRICT,
  destination_id   INTEGER NOT NULL REFERENCES airports(id)  ON DELETE RESTRICT,
  aircraft_type_id INTEGER REFERENCES aircraft_types(id)     ON DELETE RESTRICT,
  departure_utc    TEXT NOT NULL CHECK (departure_utc GLOB
                     '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  arrival_utc      TEXT NOT NULL CHECK (arrival_utc GLOB
                     '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z'),
  status           TEXT NOT NULL DEFAULT 'Programado' REFERENCES flight_statuses(code),
  status_reason    TEXT CHECK (status_reason IS NULL
                     OR (length(status_reason) BETWEEN 5 AND 200 AND status_reason = trim(status_reason))),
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
  field          TEXT NOT NULL CHECK (field IN ('status','departure_utc','arrival_utc','aircraft_type')),
  previous_value TEXT NOT NULL CHECK (length(previous_value) BETWEEN 1 AND 40),
  new_value      TEXT NOT NULL CHECK (length(new_value) BETWEEN 1 AND 40),
  reason         TEXT CHECK (reason IS NULL OR length(reason) BETWEEN 5 AND 200),
  author_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  changed_at_utc TEXT NOT NULL CHECK (changed_at_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z')
);
CREATE INDEX idx_history_flight ON flight_history(flight_id, changed_at_utc);

CREATE TABLE confirmations (
  id             INTEGER PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE
                 CHECK (length(code) BETWEEN 6 AND 8 AND code GLOB 'C-[0-9][0-9][0-9][0-9]*'
                        AND substr(code,3) NOT GLOB '*[^0-9]*'),
  flight_id      INTEGER NOT NULL REFERENCES flights(id)        ON DELETE RESTRICT,
  history_id     INTEGER NOT NULL REFERENCES flight_history(id) ON DELETE RESTRICT,
  change_type    TEXT NOT NULL CHECK (change_type IN ('creacion','modificacion','retraso','cancelacion')),
  created_by     INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at_utc TEXT NOT NULL CHECK (created_at_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z')
);

CREATE TABLE notifications (
  id              INTEGER PRIMARY KEY,
  confirmation_id INTEGER NOT NULL REFERENCES confirmations(id) ON DELETE RESTRICT,
  channel         TEXT NOT NULL CHECK (length(channel) BETWEEN 3 AND 20 AND channel = lower(channel)),  -- provisional (P-02)
  recipient       TEXT NOT NULL CHECK (length(recipient) BETWEEN 5 AND 254),                             -- destinatario ficticio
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
  detail         TEXT CHECK (detail IS NULL OR length(detail) <= 500),
  created_at_utc TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
                 CHECK (created_at_utc GLOB
                   '[0-9][0-9][0-9][0-9]-[0-1][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]:[0-5][0-9]Z')
);
CREATE INDEX ix_audit_user    ON audit_log(user_id, created_at_utc);
CREATE INDEX idx_audit_entity  ON audit_log(entity, entity_id);

-- ---------------------------------------------------------------------
-- 6. Disparadores: catálogos activos (RN-AER-01, supuesto)
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- 7. Disparadores: estados terminales y transiciones (RF-AER-08, RN-AER-07)
-- La API traduce a 409 los mensajes de RN-AER-07 y de transición no permitida, y a 422 el de Retrasado.
-- ---------------------------------------------------------------------
CREATE TRIGGER trg_flights_terminal_lock
BEFORE UPDATE OF status, departure_utc, arrival_utc ON flights
WHEN (SELECT is_terminal FROM flight_statuses WHERE code = OLD.status) = 1
 AND (NEW.status <> OLD.status OR NEW.departure_utc <> OLD.departure_utc OR NEW.arrival_utc <> OLD.arrival_utc)
BEGIN SELECT RAISE(ABORT,'RN-AER-07: vuelo en estado terminal, no admite cambios de estado ni de horario'); END;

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
BEGIN SELECT RAISE(ABORT,'RF-AER-08: Retrasado exige motivo y nuevo horario posterior'); END;

-- RN-AER-04: todo cambio rastreado debe informar nueva fecha (y el autor en updated_by).
CREATE TRIGGER trg_flights_autor_fecha
BEFORE UPDATE ON flights
WHEN (OLD.status <> NEW.status OR OLD.departure_utc <> NEW.departure_utc OR OLD.arrival_utc <> NEW.arrival_utc
      OR NEW.aircraft_type_id IS NOT OLD.aircraft_type_id)
 AND NEW.updated_at_utc = OLD.updated_at_utc
BEGIN SELECT RAISE(ABORT,'RN-AER-04: el cambio debe informar autor y fecha nuevos'); END;

-- RN-AER-07: sin borrado físico
CREATE TRIGGER trg_flights_no_delete BEFORE DELETE ON flights
BEGIN SELECT RAISE(ABORT,'RN-AER-07: los vuelos no se eliminan; la cancelacion cambia el estado'); END;

CREATE TRIGGER trg_history_no_update BEFORE UPDATE ON flight_history
BEGIN SELECT RAISE(ABORT,'RN-AER-04: el historial no se modifica'); END;
CREATE TRIGGER trg_history_no_delete BEFORE DELETE ON flight_history
BEGIN SELECT RAISE(ABORT,'RN-AER-07: el historial no se elimina'); END;

-- ---------------------------------------------------------------------
-- 8. Disparadores: historial automático (RF-AER-10, RN-AER-04, P-02)
-- El historial incluye el evento inicial: al crear un vuelo en estado Programado
-- se registra 'sin estado' -> 'Programado'. Las confirmaciones y notificaciones
-- (RF-AER-09) las crea la API a partir del historial, como en la v0.1.
-- Un alta con otro estado solo se admite para datos semilla o de prueba y no
-- genera el evento inicial automático.
-- ---------------------------------------------------------------------
CREATE TRIGGER trg_flights_hist_creation AFTER INSERT ON flights
WHEN NEW.status = 'Programado'
BEGIN
  INSERT INTO flight_history (flight_id, field, previous_value, new_value, reason, author_id, changed_at_utc)
  VALUES (NEW.id, 'status', 'sin estado', 'Programado', 'Alta del vuelo', NEW.created_by, NEW.created_at_utc);
END;

CREATE TRIGGER trg_flights_hist_status AFTER UPDATE OF status ON flights
WHEN OLD.status <> NEW.status
BEGIN
  INSERT INTO flight_history (flight_id, field, previous_value, new_value, reason, author_id, changed_at_utc)
  VALUES (NEW.id, 'status', OLD.status, NEW.status,
          CASE WHEN (SELECT requires_reason FROM flight_status_transitions
                     WHERE from_status = OLD.status AND to_status = NEW.status) = 1
               THEN NEW.status_reason END,
          NEW.updated_by, NEW.updated_at_utc);
END;

CREATE TRIGGER trg_flights_hist_departure AFTER UPDATE OF departure_utc ON flights
WHEN OLD.departure_utc <> NEW.departure_utc
BEGIN
  INSERT INTO flight_history (flight_id, field, previous_value, new_value, author_id, changed_at_utc)
  VALUES (NEW.id, 'departure_utc', OLD.departure_utc, NEW.departure_utc, NEW.updated_by, NEW.updated_at_utc);
END;

CREATE TRIGGER trg_flights_hist_arrival AFTER UPDATE OF arrival_utc ON flights
WHEN OLD.arrival_utc <> NEW.arrival_utc
BEGIN
  INSERT INTO flight_history (flight_id, field, previous_value, new_value, author_id, changed_at_utc)
  VALUES (NEW.id, 'arrival_utc', OLD.arrival_utc, NEW.arrival_utc, NEW.updated_by, NEW.updated_at_utc);
END;

CREATE TRIGGER trg_flights_hist_aircraft AFTER UPDATE OF aircraft_type_id ON flights
WHEN NEW.aircraft_type_id IS NOT OLD.aircraft_type_id
BEGIN
  INSERT INTO flight_history (flight_id, field, previous_value, new_value, author_id, changed_at_utc)
  VALUES (NEW.id, 'aircraft_type',
          COALESCE((SELECT model FROM aircraft_types WHERE id = OLD.aircraft_type_id), 'sin aeronave'),
          COALESCE((SELECT model FROM aircraft_types WHERE id = NEW.aircraft_type_id), 'sin aeronave'),
          NEW.updated_by, NEW.updated_at_utc);
END;
