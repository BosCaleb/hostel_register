import { useQuery } from "@tanstack/react-query";
import { getAuthMe } from "../endpoints/auth/me_GET.schema";

/** Who is signed in. `data.me` is null when nobody is. */
export const useMe = () => useQuery({ queryKey: ["me"], queryFn: () => getAuthMe(), retry: false });
