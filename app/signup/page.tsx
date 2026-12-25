import type { Metadata } from "next";
import { AuthPage } from "@/components/auth-page";

export const metadata: Metadata = { title: "Create an account" };
export const dynamic = "force-dynamic";
export default function Signup() {
  return <AuthPage mode="signup" />;
}
