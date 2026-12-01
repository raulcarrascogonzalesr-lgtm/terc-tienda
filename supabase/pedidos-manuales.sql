-- Pedidos manuales: ventas hechas por fuera de la web (WhatsApp, Marketplace, Mercado Libre,
-- en persona…) que se anotan a mano en el panel, en Pedidos > "Nuevo pedido manual".
-- Ejecutar una vez en Supabase > SQL Editor (no borra nada si se repite).

-- Por dónde llegó la venta. Vacío = compra hecha en terc.cl.
alter table orders add column if not exists channel text;

-- La plata de la venta en la Caja: el movimiento "Venta fuera de la web" que la respalda
-- (con su boleta o factura). Un pedido con este dato NO se suma otra vez en la Caja,
-- en "¿Gané o perdí?" ni en el IVA: se cuenta una sola vez, por el movimiento.
alter table orders add column if not exists movement_id uuid references movements (id) on delete set null;

-- true = al anotarlo se eligió no mandarle correos automáticos al cliente.
alter table orders add column if not exists emails_off boolean not null default false;

-- El ProBook 445 G8 vendido por WhatsApp el 28-11-2026 ya se había pasado a pedido a mano: se marca su canal.
update orders set channel = 'whatsapp' where id::text like 'a129363e%' and channel is null;
