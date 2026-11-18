import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function ReportPhoto({ path, title }: { path: string; title: string }) {
  const photo = useQuery({
    queryKey: ["report-photo", path],
    queryFn: async () => {
      const { data, error } = await supabase.storage.from("citizen-photos").createSignedUrl(path, 3600);
      if (error) throw error;
      return data.signedUrl;
    },
    staleTime: 30 * 60 * 1000,
    refetchInterval: 30 * 60 * 1000,
  });
  if (photo.isError) return <p className="mt-3 text-sm text-destructive">Photo unavailable.</p>;
  if (!photo.data) return <div className="mt-3 aspect-[4/3] animate-pulse rounded-md bg-muted" />;
  return <a href={photo.data} target="_blank" rel="noreferrer" className="mt-3 block"><img src={photo.data} alt={`Citizen photo evidence: ${title}`} className="max-h-80 w-full rounded-md object-contain bg-muted" /></a>;
}