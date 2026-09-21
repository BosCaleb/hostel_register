import { useMutation, useQuery } from "@tanstack/react-query";
import { getReasons, type OutputType as ReasonsOutput } from "../endpoints/reasons_GET.schema";
import { postKioskIdentify, type InputType as IdentifyInput } from "../endpoints/kiosk/identify_POST.schema";
import { postKioskMovement, type InputType as MovementInput } from "../endpoints/kiosk/movement_POST.schema";

/** React Query bindings for the door kiosk. */
export const useKiosk = () => {
  const reasonsQuery = useQuery<ReasonsOutput>({
    queryKey: ["reasons"],
    queryFn: () => getReasons(),
    staleTime: 60_000,
  });

  const identify = useMutation({
    mutationFn: (input: IdentifyInput) => postKioskIdentify(input),
  });

  const record = useMutation({
    mutationFn: (input: MovementInput) => postKioskMovement(input),
  });

  return { reasonsQuery, identify, record };
};