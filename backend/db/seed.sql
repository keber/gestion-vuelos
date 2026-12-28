-- Datos semilla ficticios v0.4. Ejecutar después de schema.sql v0.4.
-- Contraseñas de prueba (cumplen la política AUT-01; el hash es bcrypt costo 12):
--   admin.qa / Adm1n-Simulador-26    consulta.uno / Consulta-Uno-26x    consulta.dos / Consulta-Dos-26x
-- Cambios respecto de la v0.1: hashes bcrypt; aeródromos con código OACI de 4 caracteres y tipo de nodo;
-- sin estados ni transiciones (ahora los carga schema.sql); motivo en los retrasos (vuelos 4 y 8).
PRAGMA foreign_keys = ON;

INSERT INTO users (id,username,email,password_hash,role,active) VALUES (1,'admin.qa','admin.qa@simulador.test','$2b$12$AD68fa8fToArx3HK94WtRuuqmhFJGCIzs1mvPpQRrMWSFBRdD8Xay','administrador',1);
INSERT INTO users (id,username,email,password_hash,role,active) VALUES (2,'consulta.uno','consulta.uno@simulador.test','$2b$12$vu46Ya/lq.mdZpcGuLOTdeg.1a3Tp/m2GmMZs3dPhjFBkcqJEXT1.','consulta',1);
INSERT INTO users (id,username,email,password_hash,role,active) VALUES (3,'consulta.dos','consulta.dos@simulador.test','$2b$12$baaOYHWjsMAT4SFKPlZVOeG9xwDGF3WGTrZ.i32VqgyHhLROq9ipe','consulta',1);
-- Solo SCTB y SCLC son reales (identidad); todo lo demás es ficticio. SCF6 es un aeródromo inactivo para pruebas.
INSERT INTO airports (id,code,name,city,timezone,node_type,active) VALUES (1,'SCTB','Eulogio Sánchez – Tobalaba','Santiago','America/Santiago','referencia',1);
INSERT INTO airports (id,code,name,city,timezone,node_type,active) VALUES (2,'SCLC','Municipal de Vitacura','Santiago','America/Santiago','enlace',1);
INSERT INTO airports (id,code,name,city,timezone,node_type,active) VALUES (3,'SCF1','Aeropuerto Lago Azul','Lago Azul','America/Santiago','ficticio',1);
INSERT INTO airports (id,code,name,city,timezone,node_type,active) VALUES (4,'SCF2','Aeropuerto Valle Largo','Valle Largo','America/Lima','ficticio',1);
INSERT INTO airports (id,code,name,city,timezone,node_type,active) VALUES (5,'SCF3','Aeropuerto Monte Zafiro','Monte Zafiro','America/Argentina/Buenos_Aires','ficticio',1);
INSERT INTO airports (id,code,name,city,timezone,node_type,active) VALUES (6,'SCF4','Aeropuerto Arco Costero','Arco Costero','America/Bogota','ficticio',1);
INSERT INTO airports (id,code,name,city,timezone,node_type,active) VALUES (7,'SCF5','Aeropuerto Terra Nova','Terra Nova','America/Sao_Paulo','ficticio',1);
INSERT INTO airports (id,code,name,city,timezone,node_type,active) VALUES (8,'SCF6','Aeropuerto Salina (inactivo)','Salina','America/Santiago','ficticio',0);
-- Catálogo de modelos de aeronave (aviación general; sin matrículas).
INSERT INTO aircraft_types (id,model,active) VALUES (1,'Cessna 208B',1);
INSERT INTO aircraft_types (id,model,active) VALUES (2,'Beechcraft King Air',1);
INSERT INTO aircraft_types (id,model,active) VALUES (3,'Pilatus PC-12',1);
INSERT INTO aircraft_types (id,model,active) VALUES (4,'Piper PA-34',1);
INSERT INTO aircraft_types (id,model,active) VALUES (5,'Cessna 172S',1);
INSERT INTO aircraft_types (id,model,active) VALUES (6,'Cirrus SR22',1);
INSERT INTO airlines (id,code,name,active) VALUES (1,'QAA','Andes Air Sim',1);
INSERT INTO airlines (id,code,name,active) VALUES (2,'QAB','Pacífico Test',1);
INSERT INTO airlines (id,code,name,active) VALUES (3,'QAC','Lago Jet',1);
INSERT INTO airlines (id,code,name,active) VALUES (4,'QAD','Cóndor QA (inactiva)',0);

-- Los estados y las 9 transiciones válidas (matriz de la sección 5) los carga schema.sql.

INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (1,'OP-0001','QAA101',1,1,2,'2026-12-01T12:30:00Z','2026-12-01T14:00:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (2,'OP-0002','QAA102',1,2,1,'2026-12-01T18:00:00Z','2026-12-01T19:30:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (3,'OP-0003','QAB103',2,1,3,'2026-12-02T09:15:00Z','2026-12-02T10:45:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,status_reason,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (4,'OP-0004','QAB104',2,3,4,'2026-12-02T13:00:00Z','2026-12-02T16:30:00Z','Retrasado','Condiciones meteorológicas en el origen',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (5,'OP-0005','QAC105',3,4,5,'2026-12-03T07:40:00Z','2026-12-03T11:10:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (6,'OP-0006','QAC106',3,5,6,'2026-12-03T15:20:00Z','2026-12-03T20:00:00Z','Cancelado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (7,'OP-0007','QAA107',1,6,7,'2026-12-04T10:00:00Z','2026-12-04T15:30:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,status_reason,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (8,'OP-0008','QAB108',2,7,1,'2026-12-04T22:10:00Z','2026-12-05T03:40:00Z','Retrasado','Congestión en la pista de salida',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (9,'OP-0009','QAC109',3,2,3,'2026-12-05T06:30:00Z','2026-12-05T07:50:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (10,'OP-0010','QAA110',1,3,2,'2026-12-05T17:45:00Z','2026-12-05T19:05:00Z','Cancelado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (11,'OP-0011','QAB111',2,4,6,'2026-12-06T12:00:00Z','2026-12-06T14:20:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (12,'OP-0012','QAC112',3,6,4,'2026-12-06T21:00:00Z','2026-12-06T23:20:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (13,'OP-0013','QAA113',1,5,1,'2026-12-07T08:05:00Z','2026-12-07T11:35:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');
INSERT INTO flights (id,operation_id,flight_number,airline_id,origin_id,destination_id,departure_utc,arrival_utc,status,created_by,created_at_utc,updated_by,updated_at_utc) VALUES (14,'OP-0014','QAB114',2,1,7,'2026-12-07T14:30:00Z','2026-12-07T20:15:00Z','Programado',1,'2026-11-20T15:00:00Z',1,'2026-11-20T15:00:00Z');

-- Historial. Los vuelos creados en Programado registran su evento inicial con un disparador (ids 1 a 10).
-- Los vuelos 4, 6, 8 y 10 se cargan ya con su estado final, por eso su evento inicial y su cambio de estado se escriben a mano.
INSERT INTO flight_history (id,flight_id,field,previous_value,new_value,reason,author_id,changed_at_utc) VALUES (11,4,'status','sin estado','Programado','Alta del vuelo',1,'2026-11-20T15:00:00Z');
INSERT INTO flight_history (id,flight_id,field,previous_value,new_value,reason,author_id,changed_at_utc) VALUES (12,6,'status','sin estado','Programado','Alta del vuelo',1,'2026-11-20T15:00:00Z');
INSERT INTO flight_history (id,flight_id,field,previous_value,new_value,reason,author_id,changed_at_utc) VALUES (13,8,'status','sin estado','Programado','Alta del vuelo',1,'2026-11-20T15:00:00Z');
INSERT INTO flight_history (id,flight_id,field,previous_value,new_value,reason,author_id,changed_at_utc) VALUES (14,10,'status','sin estado','Programado','Alta del vuelo',1,'2026-11-20T15:00:00Z');
INSERT INTO flight_history (id,flight_id,field,previous_value,new_value,reason,author_id,changed_at_utc) VALUES (15,4,'status','Programado','Retrasado','Condiciones meteorológicas en el origen',1,'2026-11-25T13:00:00Z');
INSERT INTO flight_history (id,flight_id,field,previous_value,new_value,author_id,changed_at_utc) VALUES (16,6,'status','Programado','Cancelado',1,'2026-11-26T09:30:00Z');
INSERT INTO flight_history (id,flight_id,field,previous_value,new_value,reason,author_id,changed_at_utc) VALUES (17,8,'status','Programado','Retrasado','Congestión en la pista de salida',1,'2026-11-27T16:45:00Z');
INSERT INTO flight_history (id,flight_id,field,previous_value,new_value,author_id,changed_at_utc) VALUES (18,10,'status','Programado','Cancelado',1,'2026-11-28T11:10:00Z');

-- Confirmaciones y notificaciones simuladas (canal provisional, pendiente P-02)
INSERT INTO confirmations (id,code,flight_id,history_id,change_type,created_by,created_at_utc) VALUES (1,'C-0001',4,15,'retraso',1,'2026-11-25T13:00:00Z');
INSERT INTO notifications (id,confirmation_id,channel,recipient,status,created_at_utc) VALUES (1,1,'bitacora','operaciones@simulador.test','simulada','2026-11-25T13:00:00Z');
INSERT INTO confirmations (id,code,flight_id,history_id,change_type,created_by,created_at_utc) VALUES (2,'C-0002',6,16,'cancelacion',1,'2026-11-26T09:30:00Z');
INSERT INTO notifications (id,confirmation_id,channel,recipient,status,created_at_utc) VALUES (2,2,'bitacora','operaciones@simulador.test','simulada','2026-11-26T09:30:00Z');
INSERT INTO confirmations (id,code,flight_id,history_id,change_type,created_by,created_at_utc) VALUES (3,'C-0003',8,17,'retraso',1,'2026-11-27T16:45:00Z');
INSERT INTO notifications (id,confirmation_id,channel,recipient,status,created_at_utc) VALUES (3,3,'bitacora','operaciones@simulador.test','simulada','2026-11-27T16:45:00Z');
INSERT INTO confirmations (id,code,flight_id,history_id,change_type,created_by,created_at_utc) VALUES (4,'C-0004',10,18,'cancelacion',1,'2026-11-28T11:10:00Z');
INSERT INTO notifications (id,confirmation_id,channel,recipient,status,created_at_utc) VALUES (4,4,'bitacora','operaciones@simulador.test','simulada','2026-11-28T11:10:00Z');
