-- Esquema de la base de datos de TERC.
-- Pegar en Supabase > SQL Editor y ejecutar una vez.

create extension if not exists "pgcrypto";

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  brand text not null,
  category text not null,
  grade text not null check (grade in ('A', 'B', 'C')),
  price integer not null check (price >= 0),          -- CLP
  cost integer,                                         -- costo del proveedor, CLP (privado)
  stock integer not null default 0 check (stock >= 0),
  battery_health integer check (battery_health between 0 and 100),
  warranty_months integer not null default 12,
  description text not null default '',
  image_url text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'shipped', 'delivered', 'cancelled')),
  customer jsonb not null,
  items jsonb not null,
  shipping_zone text not null,
  shipping_cost integer not null,
  subtotal integer not null,
  total integer not null,
  payment_id text,
  tracking_code text,
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

-- Seguridad: el público solo puede LEER productos activos, sin ver el costo.
alter table products enable row level security;
alter table orders enable row level security;

drop policy if exists "Catalogo publico" on products;
create policy "Catalogo publico" on products for select using (active = true);

revoke select on products from anon, authenticated;
grant select (id, slug, name, brand, category, grade, price, stock, battery_health,
              warranty_months, description, image_url, active, created_at)
  on products to anon, authenticated;
-- Los pedidos no tienen política pública: solo el servidor (service role) los ve.

-- Marca un pedido como pagado y descuenta stock una sola vez.
create or replace function mark_order_paid(p_order_id uuid, p_payment_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  line jsonb;
begin
  update orders
     set status = 'paid', payment_id = p_payment_id, paid_at = now()
   where id = p_order_id and status in ('pending', 'failed');

  if not found then
    return; -- ya estaba pagado: no descontar dos veces
  end if;

  for line in select * from jsonb_array_elements((select items from orders where id = p_order_id))
  loop
    update products
       set stock = greatest(stock - (line->>'quantity')::int, 0)
     where id = (line->>'product_id')::uuid;
  end loop;
end;
$$;

revoke execute on function mark_order_paid(uuid, text) from public, anon, authenticated;

-- Carpeta pública para las fotos de productos (las sube el panel de administración).
insert into storage.buckets (id, name, public)
values ('productos', 'productos', true)
on conflict (id) do nothing;

-- Finanzas y campañas del panel de administración.
-- Ejecutar una vez en Supabase > SQL Editor (no borra nada si se repite).

create table if not exists campaigns (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  channel text not null default 'otro'
    check (channel in ('meta', 'google', 'mercadolibre', 'tiktok', 'otro')),
  code text unique not null,
  monthly_budget integer check (monthly_budget >= 0),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists movements (
  id uuid primary key default gen_random_uuid(),
  date date not null default current_date,
  kind text not null check (kind in ('ingreso', 'egreso')),
  category text not null,
  amount integer not null check (amount > 0),
  description text not null default '',
  campaign_id uuid references campaigns (id) on delete set null,
  created_at timestamptz not null default now()
);

-- De qué anuncio llegó cada pedido.
alter table orders add column if not exists utm jsonb;

-- Solo el servidor (service role) lee y escribe estas tablas.
alter table campaigns enable row level security;
alter table movements enable row level security;

-- Facturas y boletas en los movimientos de caja.
-- Ejecutar una vez en Supabase > SQL Editor (no borra nada si se repite).

alter table movements add column if not exists doc_type text
  check (doc_type in ('factura', 'boleta', 'otro'));
alter table movements add column if not exists doc_number text;
alter table movements add column if not exists supplier text;
alter table movements add column if not exists supplier_rut text;
alter table movements add column if not exists vat integer check (vat >= 0);
alter table movements add column if not exists attachment text;

-- Fotos y PDF de los documentos. Privado: solo el panel los abre con un enlace temporal.
insert into storage.buckets (id, name, public)
values ('documentos', 'documentos', false)
on conflict (id) do nothing;

-- IVA: notas de crédito, ventas fuera de la web y tasa de PPM.
alter table movements drop constraint if exists movements_doc_type_check;
alter table movements add constraint movements_doc_type_check
  check (doc_type in ('factura', 'boleta', 'otro', 'nota_credito'));
alter table movements add column if not exists product_id uuid references products(id) on delete set null;
alter table movements add column if not exists unit_cost integer check (unit_cost >= 0);

create table if not exists settings (
  key text primary key,
  value text not null,
  updated_at timestamptz not null default now()
);
alter table settings enable row level security;

-- Precio de un equipo nuevo equivalente, para mostrar cuánto ahorra el cliente.
alter table products add column if not exists list_price integer check (list_price >= 0);
-- La tienda pública lee el catálogo columna por columna (el costo queda oculto).
grant select (list_price) on products to anon, authenticated;

-- Precio anterior de TERC cuando un equipo está en oferta.
alter table products add column if not exists compare_price integer check (compare_price >= 0);
grant select (compare_price) on products to anon, authenticated;

-- Productos "a pedido": no son stock propio, se compran al proveedor cuando alguien los paga.
-- Ejecutar una vez en Supabase > SQL Editor (no borra nada si se repite).
alter table products add column if not exists on_demand boolean not null default false;
alter table products add column if not exists supplier text;
alter table products add column if not exists supplier_sku text;

-- Un código del proveedor corresponde a un solo producto, para actualizar la lista cada día.
create unique index if not exists products_supplier_sku_key on products (supplier, supplier_sku);

-- La tienda necesita saber si es a pedido; el proveedor y su código quedan privados.
grant select (on_demand) on products to anon, authenticated;

-- Fotos extra de cada producto (la principal sigue en image_url).
-- Ejecutar una vez en Supabase > SQL Editor (no borra nada si se repite).
alter table products add column if not exists images text[] not null default '{}';
grant select (images) on products to anon, authenticated;
-- Interruptor para cerrar las compras mientras TERC no puede atender pedidos.
-- Ejecutar una vez en Supabase > SQL Editor (no borra nada si se repite).
-- Solo el ajuste "store_open" es público; el resto de los ajustes sigue privado.
drop policy if exists "Estado de la tienda" on settings;
create policy "Estado de la tienda" on settings for select using (key = 'store_open');
grant select (key, value) on settings to anon, authenticated;

-- Último día de una oferta (hora de Chile). Al pasar, la tienda vuelve sola al precio de antes.
-- Ejecutar una vez en Supabase > SQL Editor (no borra nada si se repite).
alter table products add column if not exists offer_ends_at date;
grant select (offer_ends_at) on products to anon, authenticated;

-- Solicitudes de "Empresas y cotizaciones" (compras por volumen, arriendo, otros pedidos).
-- Ejecutar una vez en Supabase > SQL Editor (no borra nada si se repite).
-- Privada: sin políticas, solo la tienda (con la llave de servicio) guarda y el panel lee.
create table if not exists quotes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(name) between 2 and 120),
  company text check (char_length(company) <= 120),
  email text not null check (char_length(email) <= 160),
  phone text check (char_length(phone) <= 40),
  kind text not null check (kind in ('volumen', 'arriendo', 'otro')),
  quantity integer check (quantity between 1 and 100000),
  message text not null check (char_length(message) between 5 and 2000),
  status text not null default 'nueva' check (status in ('nueva', 'respondida', 'cerrada'))
);
alter table quotes enable row level security;

-- Correos automáticos de los pedidos.
-- Ejecutar una vez en Supabase > SQL Editor (no borra nada si se repite).
-- Guarda cuándo se envió cada correo, para no mandarlo dos veces
-- (Mercado Pago a veces avisa más de una vez el mismo pago).

alter table orders add column if not exists paid_email_at timestamptz;
alter table orders add column if not exists shipped_email_at timestamptz;
alter table orders add column if not exists delivered_email_at timestamptz;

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
