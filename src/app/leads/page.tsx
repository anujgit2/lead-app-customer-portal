import { redirect } from "next/navigation";

// The lead list is gone: leads are shown on the applications dashboard.
export default function LeadsPage() {
  redirect("/applications");
}
