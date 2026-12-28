#!/usr/bin/env python3
"""Verifica que el modelo SQLite haga cumplir las reglas RN-AER (propuestas).
Usa solo la biblioteca estándar de Python. Uso: python tests/db/verificar_modelo.py
Versión 0.4: agrega nodos, aeronave, estados y transiciones (matriz), motivo de retraso y restricciones de formato."""
import sqlite3, pathlib, sys, itertools

HASH = '$2b$12$' + 'a' * 53          # hash bcrypt de largo válido (60 caracteres)

base = pathlib.Path(__file__).resolve().parents[2] / 'backend' / 'db'
con = sqlite3.connect(':memory:')
con.executescript((base / 'schema.sql').read_text(encoding='utf-8'))
con.executescript((base / 'seed.sql').read_text(encoding='utf-8'))
con.execute('PRAGMA foreign_keys = ON')
results = []

INS = ("INSERT INTO flights (operation_id,flight_number,airline_id,origin_id,destination_id,"
       "departure_utc,arrival_utc,created_by,updated_by) VALUES (?,?,?,?,?,?,?,1,1)")
_n = [0]
def flight(op=None, fn='QAA900', al=1, o=1, d=2, dep='2026-12-10T10:00:00Z', arr='2026-12-10T11:00:00Z'):
    _n[0] += 1
    return (op or f'OP-X{_n[0]:03d}', fn, al, o, d, dep, arr)

def expect_fail(cid, req, desc, sql, params=(), needle=''):
    try:
        con.execute(sql, params); con.rollback()
        results.append((cid, req, desc, 'FALLA', 'la operación fue aceptada'))
    except sqlite3.Error as e:
        ok = any(n.lower() in str(e).lower() for n in needle.split('|'))
        results.append((cid, req, desc, 'OK' if ok else 'FALLA', str(e)))
        con.rollback()

def expect_ok(cid, req, desc, fn):
    try:
        detail = fn(); con.commit()
        results.append((cid, req, desc, 'OK', detail or ''))
    except Exception as e:
        con.rollback(); results.append((cid, req, desc, 'FALLA', str(e)))

# ---- casos positivos
expect_ok('DB-P1', 'RF-AER-05', 'Se registra un vuelo válido', lambda: con.execute(INS, flight(op='OP-9100')) and 'creado')
def retraso():
    con.execute("UPDATE flights SET status='Retrasado', status_reason='Condiciones meteorologicas', departure_utc='2026-12-10T10:45:00Z', arrival_utc='2026-12-10T11:45:00Z', "
                "updated_by=1, updated_at_utc='2026-11-30T12:00:00Z' WHERE operation_id='OP-9100'")
    n = con.execute("SELECT count(*) FROM flight_history h JOIN flights f ON f.id=h.flight_id WHERE f.operation_id='OP-9100'").fetchone()[0]
    assert n == 4, f'se esperaban 4 registros de historial y hay {n}'
    return '4 registros de historial (evento inicial, estado, salida y llegada)'
expect_ok('DB-P2', 'RF-AER-08, RF-AER-10, RN-AER-04', 'El retraso genera historial automático con autor y fecha', retraso)
def cancelar():
    con.execute("UPDATE flights SET status='Cancelado', updated_by=1, updated_at_utc='2026-11-30T13:00:00Z' WHERE operation_id='OP-9100'")
    f = con.execute("SELECT status FROM flights WHERE operation_id='OP-9100'").fetchone()[0]
    h = con.execute("SELECT count(*) FROM flight_history h JOIN flights f ON f.id=h.flight_id WHERE f.operation_id='OP-9100'").fetchone()[0]
    assert f == 'Cancelado' and h == 5
    return 'vuelo y historial conservados (5 registros)'
expect_ok('DB-P3', 'RN-AER-07', 'La cancelación conserva el registro y su historial', cancelar)
expect_ok('DB-P4', 'Supuesto catálogos', 'Se desactiva un aeropuerto sin vuelos vigentes',
          lambda: (con.execute("INSERT INTO airports (code,name,city,timezone,node_type) VALUES ('SCF7','Aeropuerto Prueba','Prueba','America/Santiago','ficticio')"),
                   con.execute("UPDATE airports SET active=0 WHERE code='SCF7'")) and 'desactivado')

# ---- casos negativos
expect_fail('DB-01','RN-AER-02','Origen igual a destino',INS,flight(o=1,d=1),'CHECK')
expect_fail('DB-02','RN-AER-03 / RF-AER-06','Identificador de operación duplicado',INS,flight(op='OP-0001'),'UNIQUE')
expect_fail('DB-03','RN-AER-01','Aerolínea inexistente',INS,flight(al=999),'FOREIGN KEY')
expect_fail('DB-04','RN-AER-01','Destino inexistente',INS,flight(d=999),'FOREIGN KEY')
expect_fail('DB-05','RF-AER-05','Origen vacío (campo obligatorio)',INS,flight(o=None),'NOT NULL')
expect_fail('DB-06','Supuesto programación','Llegada anterior a la salida',INS,flight(dep='2026-12-10T12:00:00Z',arr='2026-12-10T10:00:00Z'),'CHECK')
expect_fail('DB-07','RN-AER-06','Horario que no está en UTC',INS,flight(dep='2026-12-10 10:00',arr='2026-12-10 11:00'),'CHECK')
expect_fail('DB-08','RN-AER-01 (supuesto)','Aeropuerto inactivo como destino',INS,flight(d=8),'inactivo')
expect_fail('DB-09','RN-AER-01 (supuesto)','Aerolínea inactiva',INS,flight(al=4),'inactivo')
expect_fail('DB-10','RF-AER-08','Transición no permitida: Cancelado a Programado',
            "UPDATE flights SET status='Programado', updated_by=1, updated_at_utc='2026-12-01T00:00:00Z' WHERE operation_id='OP-0006'",(),'transicion|estado terminal')
expect_fail('DB-11','RN-AER-04','Cambio de estado sin nuevo autor y fecha',
            "UPDATE flights SET status='En Horario' WHERE operation_id='OP-0001'",(),'autor y fecha')
expect_fail('DB-12','RN-AER-07','Eliminar un vuelo',"DELETE FROM flights WHERE operation_id='OP-0006'",(),'no se eliminan')
expect_fail('DB-13','RN-AER-04','Modificar un registro de historial',"UPDATE flight_history SET new_value='X' WHERE id=1",(),'no se modifica')
expect_fail('DB-14','RN-AER-07','Eliminar un registro de historial',"DELETE FROM flight_history WHERE id=1",(),'no se elimina')
expect_fail('DB-15','RN-AER-05','Usuario con rol inválido',
            "INSERT INTO users (username,email,password_hash,role) VALUES ('x.rol','x@simulador.test',?,'superusuario')",(HASH,),'CHECK')
expect_fail('DB-16','RF-AER-01','Usuario con nombre vacío',
            "INSERT INTO users (username,email,password_hash,role) VALUES ('  ','y@simulador.test',?,'consulta')",(HASH,),'CHECK')
expect_fail('DB-17','RF-AER-01','Usuario duplicado',
            "INSERT INTO users (username,email,password_hash,role) VALUES ('admin.qa','z@simulador.test',?,'consulta')",(HASH,),'UNIQUE')
expect_fail('DB-18','Supuesto catálogos','Desactivar aeropuerto con vuelos vigentes',"UPDATE airports SET active=0 WHERE code='SCTB'",(),'vuelos vigentes')
expect_fail('DB-19','RF-AER-09','Confirmación sin historial asociado',
            "INSERT INTO confirmations (code,flight_id,history_id,change_type,created_by,created_at_utc) VALUES ('C-9999',1,999,'retraso',1,'2026-12-01T00:00:00Z')",(),'FOREIGN KEY')


# ---- v0.4: nodos y aeronave (DB-21 a DB-26) y casos positivos de aeronave
AP = "INSERT INTO airports (code,name,city,timezone,node_type) VALUES (?,?,?,?,?)"
expect_fail('DB-21','Alcance de nodos','Código de aeródromo que no cumple el formato OACI (5 caracteres)',AP,('SCF12','Otro','Ciudad','America/Santiago','ficticio'),'CHECK')
expect_fail('DB-22','Alcance de nodos','Segundo aeródromo principal de referencia',AP,('SCXX','Otro','Ciudad','America/Santiago','referencia'),'UNIQUE')
expect_fail('DB-23','Alcance de nodos','Tipo de nodo inválido',AP,('SCF8','Otro','Ciudad','America/Santiago','militar'),'CHECK')
INSA = ("INSERT INTO flights (operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,"
        "aircraft_type_id,created_by,updated_by) VALUES (?,?,?,?,?,?,?,?,1,1)")
def fa(model_id, op):
    return (op,'QAA901',1,1,2,'2026-12-11T10:00:00Z','2026-12-11T11:00:00Z',model_id)
expect_fail('DB-24','Aeronave','Modelo de aeronave inexistente',INSA,fa(999,'OP-A001'),'FOREIGN KEY')
con.execute("INSERT INTO aircraft_types (model,active) VALUES ('Modelo Inactivo',0)"); con.commit()
mid_inact = con.execute("SELECT id FROM aircraft_types WHERE model='Modelo Inactivo'").fetchone()[0]
expect_fail('DB-25','Aeronave','Modelo de aeronave inactivo',INSA,fa(mid_inact,'OP-A002'),'inactivo')
expect_fail('DB-26','Aeronave','Modelo de aeronave duplicado',"INSERT INTO aircraft_types (model) VALUES ('cessna 208b')",(),'UNIQUE')
def sin_aeronave():
    con.execute(INS, flight(op='OP-A100'))
    assert con.execute("SELECT aircraft_type_id FROM flights WHERE operation_id='OP-A100'").fetchone()[0] is None
    return 'aeronave nula aceptada'
expect_ok('DB-P6','Aeronave (P-11)','Se acepta un vuelo sin aeronave (campo opcional)',sin_aeronave)
def cambio_aeronave():
    con.execute("UPDATE flights SET aircraft_type_id=1, updated_by=1, updated_at_utc='2026-11-30T14:00:00Z' WHERE operation_id='OP-A100'")
    con.execute("UPDATE flights SET aircraft_type_id=3, updated_by=1, updated_at_utc='2026-11-30T15:00:00Z' WHERE operation_id='OP-A100'")
    h = con.execute("SELECT previous_value,new_value FROM flight_history h JOIN flights f ON f.id=h.flight_id "
                    "WHERE f.operation_id='OP-A100' AND field='aircraft_type' ORDER BY h.id").fetchall()
    assert h == [('sin aeronave','Cessna 208B'),('Cessna 208B','Pilatus PC-12')], h
    return 'historial con el nombre del modelo'
expect_ok('DB-P5','RF-AER-07, RF-AER-10','El cambio de aeronave genera historial con el nombre del modelo',cambio_aeronave)

# ---- v0.4: estados, transiciones y motivo (DB-27 a DB-35)
ESTADOS = ['Programado','En Horario','Retrasado','Cancelado','Aterrizado']
VALIDAS = {('Programado','En Horario'),('Programado','Retrasado'),('Programado','Cancelado'),
           ('En Horario','Retrasado'),('En Horario','Cancelado'),('En Horario','Aterrizado'),
           ('Retrasado','En Horario'),('Retrasado','Cancelado'),('Retrasado','Aterrizado')}
INSS = ("INSERT INTO flights (operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,"
        "status,created_by,updated_by) VALUES (?,?,1,1,2,'2026-12-12T10:00:00Z','2026-12-12T11:00:00Z',?,1,1)")
def transicion(a, b, i):
    con.execute(INSS, (f'OP-T{i:03d}','QAA902',a))
    try:
        con.execute("UPDATE flights SET status=?, status_reason='Condiciones meteorologicas', departure_utc='2026-12-12T11:00:00Z', "
                    "arrival_utc='2026-12-12T12:00:00Z', updated_by=1, updated_at_utc='2026-11-30T16:00:00Z' WHERE operation_id=?",
                    (b, f'OP-T{i:03d}'))
        return True
    except sqlite3.Error:
        return False
    finally:
        con.rollback()
fallas_ok, fallas_ko = [], []
for i, (a, b) in enumerate(itertools.permutations(ESTADOS, 2)):
    r = transicion(a, b, i)
    if (a, b) in VALIDAS and not r: fallas_ok.append(f'{a}->{b}')
    if (a, b) not in VALIDAS and r: fallas_ko.append(f'{a}->{b}')
results.append(('DB-27','RF-AER-08','Cada una de las 9 transiciones válidas se acepta','OK' if not fallas_ok else 'FALLA', ', '.join(fallas_ok) or '9 de 9 aceptadas'))
results.append(('DB-28','RF-AER-08','Cada una de las 11 transiciones inválidas se rechaza (409)','OK' if not fallas_ko else 'FALLA', ', '.join(fallas_ko) or '11 de 11 rechazadas'))
def prog(op):
    con.execute(INSS, (op,'QAA903','Programado')); con.commit()
prog('OP-D029'); prog('OP-D030')
expect_fail('DB-29','CA-03','Pasar a Retrasado sin motivo',
            "UPDATE flights SET status='Retrasado', departure_utc='2026-12-12T11:00:00Z', arrival_utc='2026-12-12T12:00:00Z', updated_by=1, updated_at_utc='2026-11-30T16:00:00Z' WHERE operation_id='OP-D029'",(),'motivo')
expect_fail('DB-30','CA-03','Pasar a Retrasado con salida igual o anterior a la vigente',
            "UPDATE flights SET status='Retrasado', status_reason='Niebla en pista', updated_by=1, updated_at_utc='2026-11-30T16:00:00Z' WHERE operation_id='OP-D030'",(),'nuevo horario')
for cid, est in (('DB-31','Cancelado'),('DB-32','Aterrizado')):
    op = f'OP-{cid}'
    con.execute(INSS, (op,'QAA904',est)); con.commit()
    expect_fail(cid,'RN-AER-07, reglas operacionales',f'Cambiar el horario de un vuelo {est}',
                "UPDATE flights SET departure_utc='2026-12-13T10:00:00Z', arrival_utc='2026-12-13T11:00:00Z', updated_by=1, updated_at_utc='2026-11-30T17:00:00Z' WHERE operation_id=?",(op,),'estado terminal')
def motivo_historial():
    con.execute(INSS, ('OP-D033','QAA905','Programado'))
    con.execute("UPDATE flights SET status='Retrasado', status_reason='Niebla en pista', departure_utc='2026-12-12T11:00:00Z', arrival_utc='2026-12-12T12:00:00Z', updated_by=1, updated_at_utc='2026-11-30T18:00:00Z' WHERE operation_id='OP-D033'")
    r = con.execute("SELECT reason FROM flight_history h JOIN flights f ON f.id=h.flight_id WHERE f.operation_id='OP-D033' AND field='status' AND new_value='Retrasado'").fetchone()[0]
    assert r == 'Niebla en pista', r
    return 'motivo guardado en el historial'
expect_ok('DB-33','RF-AER-10','Un retraso válido guarda el motivo en flight_history.reason',motivo_historial)
def cancelado_conserva():
    f = con.execute("SELECT status FROM flights WHERE operation_id='OP-0006'").fetchone()[0]
    h = con.execute("SELECT count(*) FROM flight_history WHERE flight_id=(SELECT id FROM flights WHERE operation_id='OP-0006')").fetchone()[0]
    assert f == 'Cancelado' and h >= 1
    return 'registro e historial conservados'
expect_ok('DB-34','RN-AER-07','Un vuelo Cancelado conserva su registro y su historial',cancelado_conserva)
def estado_inicial():
    con.execute(INS, flight(op='OP-D035'))
    assert con.execute("SELECT status FROM flights WHERE operation_id='OP-D035'").fetchone()[0] == 'Programado'
    return 'estado por defecto Programado'
expect_ok('DB-35','Estado inicial','Un alta sin indicar estado queda en Programado',estado_inicial)
def historial_inicial():
    con.execute(INS, flight(op='OP-D040'))
    h = con.execute("SELECT field,previous_value,new_value,reason,author_id,changed_at_utc FROM flight_history h JOIN flights f ON f.id=h.flight_id "
                    "WHERE f.operation_id='OP-D040'").fetchall()
    c = con.execute("SELECT created_by,created_at_utc FROM flights WHERE operation_id='OP-D040'").fetchone()
    assert len(h) == 1 and h[0][:4] == ('status','sin estado','Programado','Alta del vuelo'), h
    assert (h[0][4], h[0][5]) == c, 'autor y fecha del evento inicial deben ser los del alta'
    return 'evento inicial Programado con autor y fecha del alta'
expect_ok('DB-40','P-02, RF-AER-10','El alta registra el evento inicial Programado en el historial',historial_inicial)
expect_fail('DB-36','Diccionario de datos','Usuario de 2 caracteres',
            "INSERT INTO users (username,email,password_hash,role) VALUES ('ab','w@simulador.test',?,'consulta')",(HASH,),'CHECK')
expect_fail('DB-37','AUT-02','failed_attempts fuera del rango 0 a 5',"UPDATE users SET failed_attempts=6 WHERE id=2",(),'CHECK')
SES = ("INSERT INTO sessions (user_id,token_hash,created_at_utc,last_seen_utc,expires_at_utc) "
       "VALUES (1,?,'2026-12-01T10:00:00Z','2026-12-01T10:00:00Z','2026-12-01T18:00:00Z')")
expect_ok('DB-38a','AUT-03','Se crea una sesión con el hash del token',lambda: con.execute(SES,('a'*64,)) and 'sesión creada')
expect_fail('DB-38','AUT-03','token_hash duplicado',SES,('a'*64,),'UNIQUE')
expect_fail('DB-39','AUT-01','Hash de contraseña que no es bcrypt (SHA-256)',
            "INSERT INTO users (username,email,password_hash,role) VALUES ('sha.user','s@simulador.test',?,'consulta')",('a'*64,),'CHECK')

# ---- rendimiento: la consulta debe usar un índice (RF-AER-03, umbral de 3 s)
plan = ' '.join(r[3] for r in con.execute(
    "EXPLAIN QUERY PLAN SELECT * FROM flights WHERE status='Retrasado' AND departure_utc BETWEEN '2026-12-01T00:00:00Z' AND '2026-12-31T23:59:59Z'"))
results.append(('DB-20','RF-AER-03 / umbral 3 s','La consulta por estado y fecha usa índice','OK' if 'USING INDEX' in plan or 'USING COVERING INDEX' in plan else 'FALLA',plan))

ancho = max(len(r[0]) for r in results)
for r in results: print(f'{r[0]:<{ancho}}  {r[3]:<5} {r[2]}  [{r[1]}]')
fallas = [r for r in results if r[3] != 'OK']
print(f'\n{len(results)-len(fallas)} de {len(results)} verificaciones correctas')
sys.exit(1 if fallas else 0)
