#!/usr/bin/env python3
"""Verifica que el modelo SQLite haga cumplir las reglas RN-AER (propuestas).
Usa solo la biblioteca estándar de Python. Uso: python tests/db/verificar_modelo.py
Versión 0.5: alinea el modelo con contracts/openapi.yaml y compara la semilla con mocks/db.seed.json."""
import sqlite3, pathlib, sys, itertools, json

HASH = '$2b$12$' + 'a' * 53          # hash bcrypt de largo válido (60 caracteres)

raiz = pathlib.Path(__file__).resolve().parents[2]
base = raiz / 'backend' / 'db'
con = sqlite3.connect(':memory:')
con.executescript((base / 'schema.sql').read_text(encoding='utf-8'))
con.executescript((base / 'seed.sql').read_text(encoding='utf-8'))
con.execute('PRAGMA foreign_keys = ON')
results = []

# Catálogo aprobado: aerolínea 1 = AND; aeródromos 1 = SCTB, 2 = SCLC, 3 = SCSN, 4 = SCVM y 5 = SCF9 (inactivo).
INS = ("INSERT INTO flights (operation_id,airline_id,origin_id,destination_id,departure_utc,arrival_utc,aircraft_type_id,"
       "created_by,updated_by) VALUES (?,?,?,?,?,?,?,1,1)")
_n = itertools.count(500)
def flight(op=None, al=1, o=1, d=2, dep='2026-12-10T10:00:00Z', arr='2026-12-10T11:00:00Z', ac=None):
    return (op or f'AND-{next(_n)}', al, o, d, dep, arr, ac)

def operar(op, fecha='2026-12-09T12:00:00Z', **campos):
    """Aplica una operación como lo hará la API: cambios, autor, fecha y revisión siguiente en un solo UPDATE."""
    sets = ''.join(f'{c}=?, ' for c in campos)
    con.execute(f"UPDATE flights SET {sets}revision=revision+1, updated_by=1, updated_at_utc=? WHERE operation_id=?",
                (*campos.values(), fecha, op))
def historial(op):
    """Filas del historial: (revisión, campo, valor previo, valor nuevo, motivo)."""
    return con.execute("SELECT h.revision,field,previous_value,new_value,reason FROM flight_history h "
                       "JOIN flights f ON f.id=h.flight_id WHERE f.operation_id=? ORDER BY h.id", (op,)).fetchall()
RETRASO = dict(status='Retrasado', status_reason='Niebla en pista', departure_utc='2026-12-10T10:45:00Z', arrival_utc='2026-12-10T11:45:00Z')
OTRO_HORARIO = dict(departure_utc='2026-12-10T11:30:00Z', arrival_utc='2026-12-10T12:30:00Z')
RUTAS = {'Programado': [], 'En Horario': ['En Horario'], 'Retrasado': ['Retrasado'], 'Cancelado': ['Cancelado'],
         'Aterrizado': ['En Horario','Aterrizado']}
def vuelo_en(estado, op=None):
    """Crea un vuelo y lo lleva al estado pedido con transiciones válidas."""
    datos = flight(op=op); con.execute(INS, datos)
    for e in RUTAS[estado]: operar(datos[0], **(RETRASO if e == 'Retrasado' else {'status': e}))
    return datos[0]

def expect_fail(cid, req, desc, sql, params=(), needle=''):
    try:
        con.execute(sql, params); con.rollback()
        results.append((cid, req, desc, 'FALLA', 'la operación fue aceptada'))
    except sqlite3.Error as e:
        ok = any(n.lower() in str(e).lower() for n in needle.split('|'))
        results.append((cid, req, desc, 'OK' if ok else 'FALLA', str(e)))
        con.rollback()

def expect_rechazo(cid, req, desc, fn, needle=''):
    """Como expect_fail, para operaciones de más de una sentencia: fn prepara el caso y devuelve la que debe fallar."""
    try:
        accion = fn()
    except Exception as e:
        con.rollback(); results.append((cid, req, desc, 'FALLA', f'preparación: {e}')); return
    try:
        accion(); con.rollback(); results.append((cid, req, desc, 'FALLA', 'la operación fue aceptada'))
    except sqlite3.Error as e:
        con.rollback(); results.append((cid, req, desc, 'OK' if needle.lower() in str(e).lower() else 'FALLA', str(e)))

def expect_ok(cid, req, desc, fn):
    try:
        detail = fn(); con.commit()
        results.append((cid, req, desc, 'OK', detail or ''))
    except Exception as e:
        con.rollback(); results.append((cid, req, desc, 'FALLA', str(e)))

# ---- la semilla coincide con la del mock (R-11). Va primero: los demás casos agregan datos.
def semilla_igual_al_mock():
    mock = json.loads((raiz / 'mocks' / 'db.seed.json').read_text(encoding='utf-8'))
    def filas(sql):
        c = con.execute(sql); n = [d[0] for d in c.description]
        return [{k: bool(v) if k == 'active' else v for k, v in zip(n, f)} for f in c]
    eventos = {}
    for f in filas("""SELECT f.operation_id, c.change_type action, u.username author, h.changed_at_utc, h.reason, c.code confirmation_code,
                             h.field, h.previous_value, h.new_value
                      FROM flight_history h JOIN flights f ON f.id=h.flight_id JOIN users u ON u.id=h.author_id
                      LEFT JOIN flight_history p ON p.flight_id=h.flight_id AND p.revision=h.revision
                      JOIN confirmations c ON c.history_id=p.id ORDER BY c.code, h.id"""):
        cambio = {k: f.pop(k) for k in ('field','previous_value','new_value')}
        eventos.setdefault(f['confirmation_code'], {**f, 'changes': []})['changes'].append(cambio)
    base_datos = {
        'aerodromos': filas("SELECT code,name,city,timezone,active FROM airports ORDER BY id"),
        'aerolineas': filas("SELECT code,name,active FROM airlines ORDER BY id"),
        'modelos-aeronave': filas("SELECT id,model,active FROM aircraft_types ORDER BY id"),
        'usuarios': filas("SELECT id,full_name,username,email,role FROM users ORDER BY id"),
        'vuelos': filas("""SELECT operation_id, al.code airline_code, o.code origin_code, d.code destination_code, aircraft_type_id,
                                  departure_utc, arrival_utc, status, updated_at_utc
                           FROM flights f JOIN airlines al ON al.id=airline_id JOIN airports o ON o.id=origin_id
                           JOIN airports d ON d.id=destination_id ORDER BY f.id"""),
        'historial': list(eventos.values()),
    }
    distintas = [k for k in mock if mock[k] != base_datos.get(k)]
    assert not distintas, 'difieren: ' + ', '.join(distintas)
    n = con.execute("SELECT count(*) FROM notifications").fetchone()[0]
    assert n == len(mock['historial']), f'{n} notificaciones para {len(mock["historial"])} operaciones'
    return 'catálogos, usuarios, vuelos e historial iguales'
expect_ok('DB-41', 'P-08, P-09, P-11, R-11', 'La semilla coincide con mocks/db.seed.json', semilla_igual_al_mock)

# ---- casos positivos
expect_ok('DB-P1', 'RF-AER-05', 'Se registra un vuelo válido', lambda: con.execute(INS, flight(op='AND-900')) and 'creado')
def retraso():
    operar('AND-900', **RETRASO)
    h = historial('AND-900')
    assert [(f[0], f[1]) for f in h] == [(1,'status'),(2,'status'),(2,'departure_utc'),(2,'arrival_utc')], h
    return '4 registros: el alta y un retraso con tres cambios'
expect_ok('DB-P2', 'RF-AER-08, RF-AER-10, RN-AER-04', 'El retraso genera historial automático con autor y fecha', retraso)
def cancelar():
    operar('AND-900', status='Cancelado')
    f = con.execute("SELECT status FROM flights WHERE operation_id='AND-900'").fetchone()[0]
    assert f == 'Cancelado' and len(historial('AND-900')) == 5
    return 'vuelo e historial conservados (5 registros)'
expect_ok('DB-P3', 'RN-AER-07', 'La cancelación conserva el registro y su historial', cancelar)
expect_ok('DB-P4', 'Supuesto catálogos', 'Se desactiva un aeropuerto sin vuelos vigentes',
          lambda: (con.execute("INSERT INTO airports (code,name,city,timezone,node_type) VALUES ('SCF7','Aeropuerto Prueba','Prueba','America/Santiago','destino')"),
                   con.execute("UPDATE airports SET active=0 WHERE code='SCF7'")) and 'desactivado')

# ---- casos negativos
expect_fail('DB-01','RN-AER-02','Origen igual a destino',INS,flight(o=1,d=1),'CHECK')
expect_fail('DB-02','RN-AER-03 / RF-AER-06','Identificador de operación duplicado',INS,flight(op='AND-101'),'UNIQUE')
expect_fail('DB-03','RN-AER-01','Aerolínea inexistente',INS,flight(al=999),'FOREIGN KEY')
expect_fail('DB-04','RN-AER-01','Destino inexistente',INS,flight(d=999),'FOREIGN KEY')
expect_fail('DB-05','RF-AER-05','Origen vacío (campo obligatorio)',INS,flight(o=None),'NOT NULL')
expect_fail('DB-06','Supuesto programación','Llegada anterior a la salida',INS,flight(dep='2026-12-10T12:00:00Z',arr='2026-12-10T10:00:00Z'),'CHECK')
expect_fail('DB-07','RN-AER-06','Horario que no está en UTC',INS,flight(dep='2026-12-10 10:00',arr='2026-12-10 11:00'),'CHECK')
expect_fail('DB-08','RN-AER-01 (supuesto)','Aeropuerto inactivo como destino',INS,flight(d=5),'inactivo')
con.execute("INSERT INTO airlines (id,code,name,active) VALUES (90,'ZZI','Aerolínea inactiva',0)"); con.commit()
expect_fail('DB-09','RN-AER-01 (supuesto)','Aerolínea inactiva',INS,flight(op='ZZI-001',al=90),'inactivo')
expect_fail('DB-10','RF-AER-08','Transición no permitida: Cancelado a Programado',
            "UPDATE flights SET status='Programado', revision=revision+1, updated_by=1, updated_at_utc='2026-12-01T00:00:00Z' WHERE operation_id='AND-109'",(),'transicion|estado terminal')
expect_fail('DB-11','RN-AER-04','Cambio de estado sin avanzar la revisión',
            "UPDATE flights SET status='En Horario' WHERE operation_id='ACW-412'",(),'revision')
expect_fail('DB-12','RN-AER-07','Eliminar un vuelo',"DELETE FROM flights WHERE operation_id='AND-109'",(),'no se eliminan')
expect_fail('DB-13','RN-AER-04','Modificar un registro de historial',"UPDATE flight_history SET new_value='X' WHERE id=1",(),'no se modifica')
expect_fail('DB-14','RN-AER-07','Eliminar un registro de historial',"DELETE FROM flight_history WHERE id=1",(),'no se elimina')
expect_fail('DB-15','RN-AER-05','Usuario con rol inválido',
            "INSERT INTO users (full_name,username,email,password_hash,role) VALUES ('Persona de Prueba','x.rol','x@simulador.test',?,'superusuario')",(HASH,),'CHECK')
expect_fail('DB-16','RF-AER-01','Usuario con nombre vacío',
            "INSERT INTO users (full_name,username,email,password_hash,role) VALUES ('Persona de Prueba','  ','y@simulador.test',?,'consulta')",(HASH,),'CHECK')
expect_fail('DB-17','RF-AER-01','Usuario duplicado',
            "INSERT INTO users (full_name,username,email,password_hash,role) VALUES ('Persona de Prueba','admin.qa','z@simulador.test',?,'consulta')",(HASH,),'UNIQUE')
expect_fail('DB-18','Supuesto catálogos','Desactivar aeropuerto con vuelos vigentes',"UPDATE airports SET active=0 WHERE code='SCTB'",(),'vuelos vigentes')
expect_fail('DB-19','RF-AER-09','Confirmación sin historial asociado',
            "INSERT INTO confirmations (code,flight_id,history_id,change_type,created_by,created_at_utc) VALUES ('C-9999',1,999,'retraso',1,'2026-12-01T00:00:00Z')",(),'FOREIGN KEY|historial')


# ---- v0.4: nodos y aeronave (DB-21 a DB-26) y casos positivos de aeronave
AP = "INSERT INTO airports (code,name,city,timezone,node_type) VALUES (?,?,?,?,?)"
expect_fail('DB-21','Alcance de nodos','Código de aeródromo que no cumple el formato OACI (5 caracteres)',AP,('SCF12','Otro','Ciudad','America/Santiago','destino'),'CHECK')
expect_fail('DB-22','Alcance de nodos','Segundo aeródromo principal de referencia',AP,('SCXX','Otro','Ciudad','America/Santiago','referencia'),'UNIQUE')
expect_fail('DB-23','Alcance de nodos','Tipo de nodo inválido',AP,('SCF8','Otro','Ciudad','America/Santiago','militar'),'CHECK')
expect_fail('DB-24','Aeronave','Modelo de aeronave inexistente',INS,flight(ac=999),'FOREIGN KEY')
con.execute("INSERT INTO aircraft_types (model,active) VALUES ('Modelo Inactivo',0)"); con.commit()
mid_inact = con.execute("SELECT id FROM aircraft_types WHERE model='Modelo Inactivo'").fetchone()[0]
expect_fail('DB-25','Aeronave','Modelo de aeronave inactivo',INS,flight(ac=mid_inact),'inactivo')
expect_fail('DB-26','Aeronave','Modelo de aeronave duplicado',"INSERT INTO aircraft_types (model) VALUES ('cessna 208b')",(),'UNIQUE')
def sin_aeronave():
    con.execute(INS, flight(op='AND-901'))
    assert con.execute("SELECT aircraft_type_id FROM flights WHERE operation_id='AND-901'").fetchone()[0] is None
    return 'aeronave nula aceptada'
expect_ok('DB-P6','Aeronave (P-11)','Se acepta un vuelo sin aeronave (campo opcional)',sin_aeronave)
def cambio_aeronave():
    for modelo in (1, 3, None): operar('AND-901', aircraft_type_id=modelo)
    h = [f[1:4] for f in historial('AND-901')][1:]
    assert h == [('aircraft_type',None,'Cessna 208B'),('aircraft_type','Cessna 208B','Pilatus PC-12'),('aircraft_type','Pilatus PC-12',None)], h
    return 'historial con el nombre del modelo; nulo si no hay modelo'
expect_ok('DB-P5','RF-AER-07, RF-AER-10','El cambio de aeronave genera historial con el nombre del modelo',cambio_aeronave)

# ---- v0.4: estados, transiciones y motivo (DB-27 a DB-35)
ESTADOS = ['Programado','En Horario','Retrasado','Cancelado','Aterrizado']
VALIDAS = {('Programado','En Horario'),('Programado','Retrasado'),('Programado','Cancelado'),
           ('En Horario','Retrasado'),('En Horario','Cancelado'),('En Horario','Aterrizado'),
           ('Retrasado','En Horario'),('Retrasado','Cancelado'),('Retrasado','Aterrizado')}
def transicion(a, b):
    op = vuelo_en(a)
    try:
        operar(op, status=b, **(dict(status_reason='Congestión en pista', **OTRO_HORARIO) if b == 'Retrasado' else {}))
        return True
    except sqlite3.Error:
        return False
    finally:
        con.rollback()
fallas_ok, fallas_ko = [], []
for a, b in itertools.permutations(ESTADOS, 2):
    r = transicion(a, b)
    if (a, b) in VALIDAS and not r: fallas_ok.append(f'{a}->{b}')
    if (a, b) not in VALIDAS and r: fallas_ko.append(f'{a}->{b}')
results.append(('DB-27','RF-AER-08','Cada una de las 9 transiciones válidas se acepta','OK' if not fallas_ok else 'FALLA', ', '.join(fallas_ok) or '9 de 9 aceptadas'))
results.append(('DB-28','RF-AER-08','Cada una de las 11 transiciones inválidas se rechaza (409)','OK' if not fallas_ko else 'FALLA', ', '.join(fallas_ko) or '11 de 11 rechazadas'))
def intento(estado, **campos):
    def preparar():
        op = vuelo_en(estado)
        return lambda: operar(op, **campos)
    return preparar
expect_rechazo('DB-29','CA-03','Pasar a Retrasado sin motivo',intento('Programado', status='Retrasado', **OTRO_HORARIO),'motivo')
expect_rechazo('DB-30','CA-03','Pasar a Retrasado con salida igual o anterior a la vigente',
               intento('Programado', status='Retrasado', status_reason='Niebla en pista'),'nueva salida')
for cid, est in (('DB-31','Cancelado'),('DB-32','Aterrizado')):
    expect_rechazo(cid,'RN-AER-07, reglas operacionales',f'Cambiar el horario de un vuelo {est}',intento(est, **OTRO_HORARIO),'estado terminal')
def motivo_historial():
    h = historial(vuelo_en('Retrasado'))[1:]
    assert len(h) == 3 and {f[4] for f in h} == {'Niebla en pista'}, h
    return 'motivo guardado en los tres cambios del retraso'
expect_ok('DB-33','RF-AER-10','Un retraso válido guarda el motivo en flight_history.reason',motivo_historial)
def cancelado_conserva():
    f = con.execute("SELECT status FROM flights WHERE operation_id='AND-109'").fetchone()[0]
    assert f == 'Cancelado' and len(historial('AND-109')) == 2
    return 'registro e historial conservados'
expect_ok('DB-34','RN-AER-07','Un vuelo Cancelado conserva su registro y su historial',cancelado_conserva)
def estado_inicial():
    con.execute(INS, flight(op='AND-902'))
    assert con.execute("SELECT status FROM flights WHERE operation_id='AND-902'").fetchone()[0] == 'Programado'
    return 'estado por defecto Programado'
expect_ok('DB-35','Estado inicial','Un alta sin indicar estado queda en Programado',estado_inicial)
def historial_inicial():
    op = vuelo_en('Programado')
    h = con.execute("SELECT h.revision,field,previous_value,new_value,reason,author_id=created_by,changed_at_utc=created_at_utc "
                    "FROM flight_history h JOIN flights f ON f.id=h.flight_id WHERE f.operation_id=?", (op,)).fetchall()
    assert h == [(1,'status',None,'Programado',None,1,1)], h
    return 'evento inicial con valor previo nulo y autor y fecha del alta'
expect_ok('DB-40','P-02, GV-53, RF-AER-10','El alta registra el evento inicial Programado en el historial',historial_inicial)

# ---- v0.5: alineación con el contrato (DB-42 a DB-65)
for n, op in enumerate(('and-950','AND-95','AND-9500','AND950','AN1-950',' AND-950')):
    expect_fail(f'DB-42{"abcdef"[n]}','P-06, GV-35',f'Identificador con formato inválido: "{op}"',INS,flight(op=op),'CHECK|prefijo')
expect_fail('DB-43','P-06, GV-35','El prefijo no coincide con la aerolínea',INS,flight(op='PSU-950',al=1),'prefijo')
expect_fail('DB-44','P-06','Cambiar el identificador de un vuelo',"UPDATE flights SET operation_id='AND-951' WHERE operation_id='AND-101'",(),'no cambia')
expect_fail('DB-45','P-08, GV-29','Ruta SCSN a SCVM, sin SCTB ni SCLC',INS,flight(o=3,d=4),'SCTB o SCLC')
def rutas_validas():
    pares = [(a, b) for a, b in itertools.permutations(range(1, 5), 2) if {a, b} != {3, 4}]
    for a, b in pares: con.execute(INS, flight(o=a, d=b))
    return f'{len(pares)} rutas aceptadas'
expect_ok('DB-46','P-08, GV-29','Las 10 rutas aprobadas se aceptan',rutas_validas)
def segundo_retraso():
    op = vuelo_en('Retrasado')
    operar(op, status='Retrasado', status_reason='Congestión en pista', **OTRO_HORARIO)
    h = [f for f in historial(op) if f[0] == 3]
    assert [f[1] for f in h] == ['departure_utc','arrival_utc'] and {f[4] for f in h} == {'Congestión en pista'}, h
    return 'segundo retraso en el historial con su propio motivo'
expect_ok('DB-47','GV-47','Un segundo retraso guarda su motivo y sus horarios',segundo_retraso)
expect_rechazo('DB-48','GV-47','Segundo retraso con salida anterior a la vigente',
               intento('Retrasado', status_reason='Congestión en pista', departure_utc='2026-12-10T10:30:00Z'),'nueva salida')
def retraso_reusa_motivo():
    op = vuelo_en('Retrasado'); operar(op, status='En Horario')
    return lambda: operar(op, status='Retrasado', **OTRO_HORARIO)
expect_rechazo('DB-49','CA-03, GV-47','Volver a Retrasado sin un motivo nuevo',retraso_reusa_motivo,'motivo')
def motivo_opcional():
    op = vuelo_en('Programado'); operar(op, status='Cancelado', status_reason='Mantenimiento preventivo')
    assert historial(op)[-1] == (2,'status','Programado','Cancelado','Mantenimiento preventivo')
    return 'motivo de la cancelación guardado'
expect_ok('DB-50','GV-53','El motivo opcional de una cancelación queda en el historial',motivo_opcional)
expect_rechazo('DB-51','GV-47','Cambiar la aeronave de un vuelo Cancelado',intento('Cancelado', aircraft_type_id=2),'estado terminal')
expect_rechazo('DB-52','GV-53','Motivo en una modificación que no es retraso ni cambio de estado',
               intento('Programado', aircraft_type_id=2, status_reason='Cambio de equipo'),'motivo')
def misma_fecha():
    op = vuelo_en('Programado')
    for modelo in (1, 2): operar(op, fecha='2026-12-09T12:00:00Z', aircraft_type_id=modelo)
    assert [f[0] for f in historial(op)] == [1, 2, 3]
    return 'dos operaciones en el mismo segundo quedan separadas'
expect_ok('DB-53','GV-53','Dos operaciones en el mismo segundo son eventos distintos',misma_fecha)
expect_rechazo('DB-54','GV-53','Avanzar la revisión sin cambiar nada',intento('Programado'),'revision')
expect_fail('DB-55','RN-AER-01','Desactivar un modelo con vuelos vigentes',"UPDATE aircraft_types SET active=0 WHERE id=4",(),'vuelos vigentes')
CONF = "INSERT INTO confirmations (code,flight_id,history_id,change_type,created_by,created_at_utc) VALUES (?,?,?,?,1,'2026-12-09T12:00:00Z')"
def confirmar(op, estado, tipo, fila=0):
    vuelo_en(estado, op)
    ids = [f[0] for f in con.execute("SELECT id FROM flight_history WHERE flight_id=(SELECT id FROM flights WHERE operation_id=?) "
                                     "AND revision=(SELECT max(revision) FROM flights WHERE operation_id=?) ORDER BY id", (op, op))]
    fid = con.execute("SELECT id FROM flights WHERE operation_id=?", (op,)).fetchone()[0]
    return lambda codigo='C-9001', vuelo=fid: con.execute(CONF, (codigo, vuelo, ids[fila], tipo))
def tipos():
    for n, (e, tipo) in enumerate((('Programado','creacion'),('Retrasado','retraso'),('Cancelado','cancelacion'),('En Horario','cambio_estado'),('Aterrizado','cambio_estado'))):
        confirmar(f'AND-96{n}', e, tipo)(f'C-900{n}')
    return 'creacion, retraso, cancelacion y cambio_estado'
expect_ok('DB-56','GV-53, P-13','Cada operación admite su confirmación, también En Horario y Aterrizado',tipos)
def confirmar_dos_veces():
    c = confirmar('AND-970','Retrasado','retraso'); c('C-9101')
    return lambda: c('C-9102')
expect_rechazo('DB-57a','GV-53','Dos confirmaciones de una misma operación',confirmar_dos_veces,'UNIQUE')
expect_rechazo('DB-57b','GV-53','Una confirmación por campo en lugar de una por operación',lambda: confirmar('AND-971','Retrasado','retraso',fila=1),'historial')
def confirmar_otro_vuelo():
    c = confirmar('AND-972','Cancelado','cancelacion')
    return lambda: c(vuelo=1)
expect_rechazo('DB-57c','GV-53','Confirmación con el historial de otro vuelo',confirmar_otro_vuelo,'historial')
AUD = "INSERT INTO audit_log (user_id,action,entity,result,reason) VALUES (1,'login_fail','sessions',?,?)"
expect_ok('DB-58a','GV-53','La auditoría guarda resultado y motivo del rechazo',lambda: con.execute(AUD,('rechazo','Credenciales inválidas')) and 'rechazo registrado')
expect_fail('DB-58b','GV-53','Auditoría sin resultado',AUD,(None,None),'NOT NULL')
expect_fail('DB-58c','GV-53','Auditoría de éxito con motivo de rechazo',AUD,('exito','Credenciales inválidas'),'CHECK')
expect_fail('DB-59','GV-23','Usuario sin nombre completo',
            "INSERT INTO users (username,email,password_hash,role) VALUES ('sin.nombre','n@simulador.test',?,'consulta')",(HASH,),'NOT NULL')
expect_fail('DB-60','Estado inicial','Alta con un estado distinto de Programado',
            "INSERT INTO flights (operation_id,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,updated_by) "
            "VALUES ('AND-980',1,1,2,'2026-12-10T10:00:00Z','2026-12-10T11:00:00Z','Cancelado',1,1)",(),'Programado')
expect_fail('DB-61','P-06','Cambiar la aerolínea sin que coincida el prefijo',"UPDATE flights SET airline_id=2 WHERE operation_id='ACW-412'",(),'prefijo')
expect_fail('DB-62','GV-49','Cambiar el destino por otro permitido, de SCTB-SCVM a SCTB-SCSN',"UPDATE flights SET destination_id=3 WHERE operation_id='PSU-215'",(),'la ruta no cambia')
expect_fail('DB-63','RN-AER-01','Cambiar a un modelo de aeronave inactivo',
            "UPDATE flights SET aircraft_type_id=7, revision=revision+1 WHERE operation_id='ACW-412'",(),'inactivo')
expect_fail('DB-64','RN-AER-01','Desactivar una aerolínea con vuelos vigentes',"UPDATE airlines SET active=0 WHERE code='ACW'",(),'vuelos vigentes')
expect_fail('DB-65','GV-49','Cambiar el origen por otro permitido, de SCTB-SCVM a SCLC-SCVM',"UPDATE flights SET origin_id=2 WHERE operation_id='PSU-215'",(),'la ruta no cambia')
expect_fail('DB-36','Diccionario de datos','Usuario de 2 caracteres',
            "INSERT INTO users (full_name,username,email,password_hash,role) VALUES ('Persona de Prueba','ab','w@simulador.test',?,'consulta')",(HASH,),'CHECK')
expect_fail('DB-37','AUT-02','failed_attempts fuera del rango 0 a 5',"UPDATE users SET failed_attempts=6 WHERE id=2",(),'CHECK')
SES = ("INSERT INTO sessions (user_id,token_hash,created_at_utc,last_seen_utc,expires_at_utc) "
       "VALUES (1,?,'2026-12-01T10:00:00Z','2026-12-01T10:00:00Z','2026-12-01T18:00:00Z')")
expect_ok('DB-38a','AUT-03','Se crea una sesión con el hash del token',lambda: con.execute(SES,('a'*64,)) and 'sesión creada')
expect_fail('DB-38','AUT-03','token_hash duplicado',SES,('a'*64,),'UNIQUE')
expect_fail('DB-39','AUT-01','Hash de contraseña que no es bcrypt (SHA-256)',
            "INSERT INTO users (full_name,username,email,password_hash,role) VALUES ('Persona de Prueba','sha.user','s@simulador.test',?,'consulta')",('a'*64,),'CHECK')

# ---- rendimiento: la consulta debe usar un índice (RF-AER-03, umbral de 3 s)
plan = ' '.join(r[3] for r in con.execute(
    "EXPLAIN QUERY PLAN SELECT * FROM flights WHERE status='Retrasado' AND departure_utc BETWEEN '2026-12-01T00:00:00Z' AND '2026-12-31T23:59:59Z'"))
results.append(('DB-20','RF-AER-03 / umbral 3 s','La consulta por estado y fecha usa índice','OK' if 'USING INDEX' in plan or 'USING COVERING INDEX' in plan else 'FALLA',plan))

ancho = max(len(r[0]) for r in results)
for r in results: print(f'{r[0]:<{ancho}}  {r[3]:<5} {r[2]}  [{r[1]}]' + (f'\n{"":<{ancho}}        {r[4]}' if r[3] != 'OK' else ''))
fallas = [r for r in results if r[3] != 'OK']
print(f'\n{len(results)-len(fallas)} de {len(results)} verificaciones correctas')
sys.exit(1 if fallas else 0)
