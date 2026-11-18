CREATE TABLE public.citizen_reports (
 report_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL,
 tender_id text NOT NULL CHECK (tender_id IN ('G/OIB/CPBN-02/2025','W/ONB/MoHSS-11/2025','W/ONB/MEIYSAC-07/2025','W/ONB/MURD-03/2026','W/ONB/MAFWLR-09/2025','W/ONB/MEIYSAC-14/2026')),
 timestamp timestamptz NOT NULL DEFAULT now(),
 observation_status text NOT NULL CHECK (observation_status IN ('Active construction','Completed','Site abandoned','Substandard quality')),
 comment text NOT NULL CHECK (length(trim(comment)) BETWEEN 1 AND 2000),
 gps text CHECK (length(gps) <= 100),
 photo_path text,
 CHECK (photo_path IS NULL OR photo_path LIKE user_id::text || '/%')
);
GRANT SELECT ON public.citizen_reports TO anon, authenticated;
GRANT INSERT (user_id,tender_id,observation_status,comment,gps,photo_path) ON public.citizen_reports TO authenticated;
GRANT ALL ON public.citizen_reports TO service_role;
ALTER TABLE public.citizen_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public citizen report feed" ON public.citizen_reports FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Citizens submit their own reports" ON public.citizen_reports FOR INSERT TO authenticated WITH CHECK (user_id = (SELECT auth.uid()));
CREATE INDEX citizen_reports_timestamp_idx ON public.citizen_reports(timestamp DESC);
CREATE INDEX citizen_reports_photo_idx ON public.citizen_reports(photo_path) WHERE photo_path IS NOT NULL;
CREATE POLICY "Citizens upload own evidence" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'citizen-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text AND lower(storage.extension(name)) IN ('jpg','jpeg','png','webp'));
CREATE POLICY "Read published evidence or own uploads" ON storage.objects FOR SELECT TO anon, authenticated USING (bucket_id = 'citizen-photos' AND ((storage.foldername(name))[1] = (SELECT auth.uid())::text OR EXISTS (SELECT 1 FROM public.citizen_reports r WHERE r.photo_path = name)));
CREATE POLICY "Remove own unattached evidence" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'citizen-photos' AND (storage.foldername(name))[1] = (SELECT auth.uid())::text AND NOT EXISTS (SELECT 1 FROM public.citizen_reports r WHERE r.photo_path = name));