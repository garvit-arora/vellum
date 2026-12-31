"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Building2, Globe, Linkedin, LogOut, Mail, ShieldCheck, User } from "lucide-react";

export default function RecruiterProfilePage() {
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [website, setWebsite] = useState("");
  const [linkedin, setLinkedin] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const done = window.localStorage.getItem("vellum_recruiter_onboarded") === "1";
      const savedEmail = window.localStorage.getItem("vellum_recruiter_email") || "";
      if (!done || !savedEmail) {
        router.replace("/?login=1");
        return;
      }
      const savedName = window.localStorage.getItem("vellum_recruiter_name") || "";
      const savedCompany =
        window.localStorage.getItem("vellum_recruiter_company") || "";
      const savedWebsite =
        window.localStorage.getItem("vellum_recruiter_website") || "";
      const savedLinkedin =
        window.localStorage.getItem("vellum_recruiter_linkedin") || "";
      const domain = savedEmail.split("@")[1]?.split(".")[0] || "";
      const fallbackCompany = domain
        ? domain.charAt(0).toUpperCase() + domain.slice(1)
        : "Workspace";

      setEmail(savedEmail);
      setName(savedName.trim() || savedEmail.split("@")[0] || "Recruiter");
      setCompany(savedCompany.trim() || fallbackCompany);
      setWebsite(savedWebsite.trim());
      setLinkedin(savedLinkedin.trim());
      setLoaded(true);
    } catch {
      router.replace("/?login=1");
    }
  }, [router]);

  const handleSignOut = () => {
    try {
      window.localStorage.removeItem("vellum_recruiter_onboarded");
      window.localStorage.removeItem("vellum_recruiter_email");
      window.localStorage.removeItem("vellum_recruiter_name");
      window.localStorage.removeItem("vellum_recruiter_company");
      window.localStorage.removeItem("vellum_recruiter_website");
      window.localStorage.removeItem("vellum_recruiter_linkedin");
      window.localStorage.removeItem("vellum_recruiter_draft");
    } catch {
      // Ignore storage errors
    }
    router.replace("/?login=1");
  };

  if (!loaded) return null;

  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0])
      .join("")
      .toUpperCase() || "R";

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#111827]">
      <header className="flex h-16 items-center justify-between border-b border-[#E5E7EB] px-6 sm:px-10">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-2 text-sm font-medium text-[#4B5563] transition-colors hover:text-[#111827]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Dashboard</span>
        </Link>
        <div className="flex items-center gap-2">
          <img
            src="/vellum.png"
            alt="Vellum"
            className="h-6 w-6 rounded object-contain"
          />
          <span className="font-display text-sm font-semibold">Vellum</span>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-6 py-14">
        <div className="flex items-center gap-4">
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-[#111827] text-xl font-semibold uppercase text-white">
            {initials}
          </span>
          <div className="min-w-0">
            <h1 className="truncate font-display text-2xl font-bold tracking-tight text-[#111827]">
              {name}
            </h1>
            <p className="truncate text-sm text-[#6B7280]">{company}</p>
          </div>
        </div>

        <section className="mt-10 divide-y divide-[#F3F4F6] rounded-2xl border border-[#E5E7EB] bg-white">
          <div className="flex items-center gap-3.5 px-5 py-4">
            <User className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
                Full Name
              </p>
              <p className="truncate text-sm font-medium text-[#111827]">{name}</p>
            </div>
          </div>
          <div className="flex items-center gap-3.5 px-5 py-4">
            <Mail className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
                Work Email
              </p>
              <p className="truncate text-sm font-medium text-[#111827]">
                {email}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3.5 px-5 py-4">
            <Building2 className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
                Company
              </p>
              <p className="truncate text-sm font-medium text-[#111827]">
                {company}
              </p>
            </div>
          </div>
          {website && (
            <div className="flex items-center gap-3.5 px-5 py-4">
              <Globe className="h-4 w-4 shrink-0 text-[#6B7280]" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
                  Company Website
                </p>
                <a
                  href={website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate text-sm font-medium text-[#111827] underline underline-offset-4"
                >
                  {website.replace(/^https?:\/\//i, "")}
                </a>
              </div>
            </div>
          )}
          {linkedin && (
            <div className="flex items-center gap-3.5 px-5 py-4">
              <Linkedin className="h-4 w-4 shrink-0 text-[#6B7280]" />
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
                  LinkedIn
                </p>
                <a
                  href={linkedin}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="block truncate text-sm font-medium text-[#111827] underline underline-offset-4"
                >
                  {linkedin.replace(/^https?:\/\/(www\.)?/i, "")}
                </a>
              </div>
            </div>
          )}
          <div className="flex items-center gap-3.5 px-5 py-4">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#6B7280]" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
                Account Status
              </p>
              <p className="text-sm font-medium text-[#111827]">
                Verified recruiter · Reports sent automatically to this email
              </p>
            </div>
          </div>
        </section>

        <div className="mt-8 flex items-center justify-between gap-3">
          <Link
            href="/policy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-medium text-[#6B7280] underline underline-offset-4 hover:text-[#111827]"
          >
            Fairness &amp; Proctoring Policy
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-5 py-2.5 text-sm font-medium text-[#111827] transition-colors hover:border-[#111827] hover:bg-[#111827] hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>Sign out</span>
          </button>
        </div>
      </main>
    </div>
  );
}
