-- Agrega columnas opcionales de identificación de producto (SKU interno, GTIN/EAN-13 y MPN)
-- para compatibilidad nativa con Google Merchant Center (Google Shopping) y gestión de inventario.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS sku text,
  ADD COLUMN IF NOT EXISTS gtin text,
  ADD COLUMN IF NOT EXISTS mpn text;

CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products (sku) WHERE sku IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_products_gtin ON public.products (gtin) WHERE gtin IS NOT NULL;
