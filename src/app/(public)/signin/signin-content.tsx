"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { AuthCard } from "@/components/AuthCard";

function SigninNotice() {
  const params = useSearchParams();
  if (params.get("notice") === "verified") {
    return (
      <div className="mx-auto max-w-md px-4 pt-6">
        <div className="rounded-lg bg-green-50 border border-green-200 px-4 py-3 text-sm text-green-800">
          ✓ Email verified — sign in to continue.
        </div>
      </div>
    );
  }
  return null;
}

export default function SigninPage() {
  return (
    <>
      <Suspense fallback={null}>
        <SigninNotice />
      </Suspense>
      <Suspense fallback={null}>
        <AuthCard mode="signin" />
      </Suspense>
    </>
  );
}
