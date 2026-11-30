-- Migración: Crear tabla de participantes del Gran Sorteo Navideño Le Radial (23 de Diciembre)
CREATE TABLE IF NOT EXISTS public.sorteo_participantes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    ticket_number SERIAL UNIQUE,
    nombre_completo TEXT NOT NULL,
    dni TEXT UNIQUE NOT NULL,
    whatsapp TEXT NOT NULL,
    email TEXT,
    tipo_vehiculo TEXT NOT NULL,
    vehiculo_modelo TEXT NOT NULL,
    medida_neumatico TEXT,
    usuario_redes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Habilitar RLS
ALTER TABLE public.sorteo_participantes ENABLE ROW LEVEL SECURITY;

-- Políticas de acceso
DROP POLICY IF EXISTS "Permitir inscripcion publica al sorteo" ON public.sorteo_participantes;
CREATE POLICY "Permitir inscripcion publica al sorteo" 
ON public.sorteo_participantes 
FOR INSERT 
TO anon, authenticated 
WITH CHECK (true);

DROP POLICY IF EXISTS "Permitir lectura publica de tickets" ON public.sorteo_participantes;
CREATE POLICY "Permitir lectura publica de tickets" 
ON public.sorteo_participantes 
FOR SELECT 
TO anon, authenticated 
USING (true);

DROP POLICY IF EXISTS "Permitir eliminacion y gestion en admin" ON public.sorteo_participantes;
CREATE POLICY "Permitir eliminacion y gestion en admin" 
ON public.sorteo_participantes 
FOR ALL 
TO anon, authenticated 
USING (true) 
WITH CHECK (true);

-- Comentarios explicativos
COMMENT ON TABLE public.sorteo_participantes IS 'Participantes registrados en el sorteo de 4 neumáticos XBRI Ecology de Le Radial';
COMMENT ON COLUMN public.sorteo_participantes.ticket_number IS 'Número correlativo asignado para jugar con la Lotería Nacional';
