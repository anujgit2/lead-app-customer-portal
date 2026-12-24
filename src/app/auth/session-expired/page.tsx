import { redirect } from "next/navigation";

// Expired sessions go straight to sign-in. This route stays for old links and bookmarks.
export default function SessionExpiredPage() {
  redirect("/auth/login/");
}
