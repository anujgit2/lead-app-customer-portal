import { apiClient } from "@/lib/axios";

/** An application the customer has open for a loan. Mirrors the server's OngoingApplicationItem. */
export interface OngoingApplicationItem {
  kind: "LEAD" | "APPLICATION";
  id: string;
  /** The lead account ID or the application number. */
  reference: string;
  status: string;
  updatedAt: string | null;
  /** True while the customer can still fill the application in. */
  canContinue: boolean;
}

export const ongoingApplicationsService = {
  async list(programId: string): Promise<OngoingApplicationItem[]> {
    const { data } = await apiClient.get<OngoingApplicationItem[]>("/api/customer/ongoing-applications", {
      params: { programId },
    });
    return data;
  },
};
