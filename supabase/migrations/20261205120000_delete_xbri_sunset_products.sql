-- Eliminación definitiva de toda la línea XBRI y Sunset Tires del catálogo de Le Radial
DELETE FROM public.products
WHERE brand ILIKE '%xbri%'
   OR brand ILIKE '%sunset%'
   OR slug ILIKE 'xbri%'
   OR slug ILIKE 'sunset%';

-- Limpieza de cualquier referencia residual a XBRI / Brutus / Sunset en site_settings
UPDATE public.site_settings
SET hero_title = 'Neumáticos de primeras marcas',
    hero_subtitle = 'Envíos a todo el país y asesoramiento experto',
    hero_description = 'Encontrá la medida exacta para tu auto, camioneta, SUV, camión o maquinaria agrícola con 15% OFF por transferencia o cuotas sin interés.',
    updated_at = now()
WHERE id = 'main'
  AND (
    hero_title ~* 'xbri|brutus|sunset'
    OR hero_subtitle ~* 'xbri|brutus|sunset'
    OR hero_description ~* 'xbri|brutus|sunset'
  );
