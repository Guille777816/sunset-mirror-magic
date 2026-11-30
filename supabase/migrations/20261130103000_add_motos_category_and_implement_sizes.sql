-- Agregar categoría 'motos' a la lista de categorías permitidas
CREATE OR REPLACE FUNCTION public.validate_product_categories()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  allowed text[] := ARRAY[
    'autos',
    'camionetas',
    'suv',
    'camiones',
    'agricolas',
    'industriales',
    'motos',
    'baterias',
    'lonas',
    'aceites'
  ];
BEGIN
  IF NEW.categories IS NULL OR array_length(NEW.categories, 1) IS NULL THEN
    IF NEW.category IS NOT NULL THEN
      NEW.categories := ARRAY[NEW.category];
    ELSE
      NEW.categories := ARRAY['autos'];
    END IF;
  END IF;
  IF EXISTS (SELECT 1 FROM unnest(NEW.categories) c WHERE NOT (c = ANY(allowed))) THEN
    RAISE EXCEPTION 'Categoría inválida en categories';
  END IF;
  NEW.category := NEW.categories[1];
  RETURN NEW;
END;
$$;
