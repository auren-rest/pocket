import type { Metadata } from "next";
import { AuthPage } from "@/components/auth-page";

export const metadata: Metadata = { title: "Sign in" };
export const dynamic = "force-dynamic";
export default async function Login({ searchParams }: PageProps<"/login">) {
  return <AuthPage mode="login" linkFailed={(await searchParams).error === "link"} />;
}
