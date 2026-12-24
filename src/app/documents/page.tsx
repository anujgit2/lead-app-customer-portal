"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// The documents list page is retired: /documents/ forwards to the document dashboard.
// Query strings are kept so a DigiLocker return (?import=digilocker) still opens the import dialog.
export default function DocumentsRoute() {
  return (
    <Suspense fallback={null}>
      <RedirectToDashboard />
    </Suspense>
  );
}

function RedirectToDashboard() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const query = searchParams.toString();
    router.replace(`/documents/dashboard/${query ? `?${query}` : ""}`);
  }, [router, searchParams]);

  return null;
}
