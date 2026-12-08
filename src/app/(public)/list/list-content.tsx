"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Turnstile } from "@marsidev/react-turnstile";
import { useAuth } from "@/lib/auth-api";
import { api, firstName } from "@/lib/api";
import {
  CONDITIONS, CURRENCIES, CATEGORIES,
  type CurrencyCode, type GuestSubmissionStatus, type Listing, type SelectionMethod,
} from "@/lib/types";
import { STORY_LABEL } from "@/lib/brand";
import { Card, Button, LinkButton, Input, Textarea, Select, Alert, PageHeader } from "@/components/ui";

type Errors = Partial<Record<
  "name" | "phone" | "title" | "category" | "location" | "condition" | "estimatedValue" | "photos" | "general",
  string
>>;

function Field({ label, required, error, tooltip, children }: {
  label: string;
  required?: boolean;
  error?: string;
  tooltip?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1.5">
        <label className="text-sm font-medium text-stone-700">
          {label}{required && <span className="ml-0.5 text-red-500">*</span>}
        </label>
        {tooltip && (
          <div className="group relative flex h-4 w-4 shrink-0 cursor-default items-center justify-center rounded-full border border-stone-300 text-[10px] font-bold text-stone-400">
            i
            <div className="pointer-events-none absolute bottom-full left-0 z-10 mb-2 w-64 rounded-lg bg-stone-900 px-3 py-2 text-xs font-normal text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
              {tooltip}
              <div className="absolute left-2 top-full border-4 border-transparent border-t-stone-900" />
            </div>
          </div>
        )}
      </div>
      {children}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  );
}

function GuestSuccess({ item }: { item: Listing }) {
  return (
    <div className="mx-auto max-w-xl py-10">
      <Card className="space-y-4 p-6 text-center sm:p-8">
        <div className="text-4xl">🎉</div>
        <PageHeader title="Your listing is in!" />
        <p className="break-words text-sm text-stone-600">
          Thanks for donating <b>{item.title}</b>. Reloved admin reviews every guest listing
          before it goes live, so it will appear in <Link href="/browse" className="font-semibold text-stone-900 underline">Browse</Link>{" "}
          shortly. We&apos;ll call you on the number you gave us when it&apos;s approved, and again when
          a recipient claims it.
        </p>
        <p className="text-sm text-stone-600">
          Save this code. It proves this listing is yours — quote it if you ever need to change or
          remove it.
        </p>
        <div className="rounded-none bg-stone-900 px-4 py-3 text-lg font-black tracking-widest text-white">
          {item.deliveryCode}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <LinkButton href="/browse" variant="ghost">Browse items</LinkButton>
        </div>
        <p className="text-xs text-stone-500">
          A courier will never ask for this code — it isn&apos;t the handover code, it only identifies
          your submission to our team.{" "}
          <Link href="/signup" className="font-semibold text-stone-900 underline">Create a free account</Link>{" "}
          to track claims and earn Reloved Points on future listings.
        </p>
      </Card>

      {/* The code is the guest's only handle on the submission, so make it
          useful later: type it in and see what happened to the item. */}
      <Card className="mt-4 space-y-3 p-5 text-center">
        <p className="text-sm font-semibold text-stone-900">Come back to this later</p>
        <p className="text-xs text-stone-500">
          Enter the code above any time to see whether your item was approved, claimed or passed on.
        </p>
        <TrackSubmission defaultCode={item.deliveryCode ?? ""} />
      </Card>
    </div>
  );
}

/** localStorage key holding the last code this device submitted. */
const GUEST_CODE_KEY = "reloved.guest.code";

function rememberGuestCode(code: string | undefined) {
  if (!code || typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_CODE_KEY, code);
  } catch {
    // Private mode / storage disabled — the code is still on screen.
  }
}

function lastGuestCode(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(GUEST_CODE_KEY) ?? "";
  } catch {
    return "";
  }
}

const STATUS_COPY: Record<GuestSubmissionStatus["status"], string> = {
  pending: "Waiting for review — we'll call you on the number you gave us once it's approved.",
  live: "Approved and live. We'll call you when someone claims it.",
  rejected: "We couldn't publish this one. Nothing is public and the photos have been removed.",
};

/**
 * The guest's audit trail. Guests never sign in, so the 6-digit code is the
 * only thing tying them to a submission; this looks it up and reports the
 * outcome without exposing anyone's contact details.
 */
function TrackSubmission({ defaultCode = "" }: { defaultCode?: string }) {
  const [code, setCode] = useState(defaultCode);
  const [result, setResult] = useState<GuestSubmissionStatus | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const digits = code.replace(/\D/g, "").slice(0, 6);

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setResult(null);
    setBusy(true);
    try {
      const { submission } = await api.guestSubmission(digits);
      setResult(submission);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not look that up.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={lookup} className="space-y-2 text-left">
      <div className="flex gap-2">
        <Input
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="123456"
          aria-label="Your guest code"
          value={code}
          onChange={(e) => setCode(e.target.value)}
          className="text-center font-mono tracking-[0.3em]"
        />
        <Button type="submit" variant="ghost" disabled={busy || digits.length !== 6}>
          {busy ? "…" : "Check"}
        </Button>
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      {result && (
        <div className="space-y-1 rounded-lg border border-stone-200 p-3">
          <p className="text-sm font-bold text-stone-900 break-words">{result.title}</p>
          <p className="text-xs text-stone-500">
            {result.category} · {result.location}
          </p>
          <p className="text-xs text-stone-600">{STATUS_COPY[result.status]}</p>
          {result.listingId && (
            <Link
              href={`/items/${result.listingId}`}
              className="inline-block text-xs font-semibold text-stone-900 underline"
            >
              View the listing
            </Link>
          )}
        </div>
      )}
    </form>
  );
}

export default function ListPage() {
  const { user } = useAuth();
  const router = useRouter();

  const [name, setName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [location, setLocation] = useState("");
  const [originStory, setOriginStory] = useState("");
  const [condition, setCondition] = useState<typeof CONDITIONS[number] | "">("");
  const [estimatedValue, setEstimatedValue] = useState("");
  const [valueCurrency, setValueCurrency] = useState<CurrencyCode>("NGN");
  const [selectionMethod, setSelectionMethod] = useState<SelectionMethod>("fcfs");
  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [guestItem, setGuestItem] = useState<Listing | null>(null);
  const [showTrack, setShowTrack] = useState(false);
  const [savedCode, setSavedCode] = useState("");

  if (guestItem) return <GuestSuccess item={guestItem} />;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Errors = {};

    // Only guests need to provide contact info
    if (!user) {
      if (name.trim().length < 2) errs.name = "Enter your first name.";
      if (phone.trim().length < 7) errs.phone = "Enter a valid phone number.";
    }

    if (title.trim().length < 4) errs.title = "Title must be at least 4 characters.";
    if (!category) errs.category = "Select a category.";
    if (!location.trim()) errs.location = "Enter a pickup location.";
    if (!condition) errs.condition = "Select the item condition.";
    if (!estimatedValue || Number(estimatedValue) <= 0) errs.estimatedValue = "Enter an estimated value.";
    if (photoFiles.length === 0) errs.photos = "Add at least one photo.";

    if (Object.keys(errs).length > 0) { setErrors(errs); return; }
    setErrors({});

    // Turnstile is verified by POST /api/listings itself. Tokens are
    // single-use, so verifying here first would consume it and make the
    // actual submission fail the bot check.
    if (process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !turnstileToken) {
      setErrors({ general: "Please complete the bot check." });
      return;
    }

    setBusy(true);

    try {
      // Upload photos first
      const form = new FormData();
      photoFiles.forEach((f) => form.append("files", f));
      const uploadRes = await fetch("/api/listings/upload", {
        method: "POST",
        credentials: "include",
        body: form,
      });
      const uploadData = await uploadRes.json();
      if (!uploadRes.ok) throw new Error(uploadData.error ?? "Photo upload failed");
      const photoUrls: string[] = uploadData.urls;

      const fullName = `${name.trim()} ${lastName.trim()}`.trim();
      const { item } = await api.createListing({
        donorName: user?.name ?? fullName,
        donorPhone: !user ? phone.trim() : undefined,
        donorEmail: !user ? (email.trim() || undefined) : undefined,
        title: title.trim(),
        description: description.trim(),
        category,
        location: location.trim(),
        originStory: originStory.trim(),
        photos: photoUrls,
        condition: condition as typeof CONDITIONS[number],
        estimatedValue: Number(estimatedValue),
        valueCurrency,
        selectionMethod,
        turnstileToken: turnstileToken ?? undefined,
      });

      if (user) router.push(`/items/${item.id}`);
      else {
        // Guests have no account, so the code is their only way back in. Keep it
        // on the device so they can check on the item weeks later.
        rememberGuestCode(item.deliveryCode);
        setGuestItem(item);
      }
    } catch (err) {
      setErrors({ general: err instanceof Error ? err.message : "Could not publish. Try again." });
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl py-6 space-y-5">

      <div>
        <PageHeader
          title="List your item"
          subtitle={user ? `Listing as ${firstName(user.name)}` : undefined}
        />
        {!user && (
          <p className="mt-2 text-sm text-stone-400">
            <Link href="/signup" className="font-semibold text-stone-700 underline">Create a free account</Link>
            {" "}or{" "}
            <Link href="/signin" className="font-semibold text-stone-700 underline">sign in</Link>
            {" "}to earn Reloved Points and track your listings in a dashboard.
          </p>
        )}
      </div>

      {errors.general && <Alert>{errors.general}</Alert>}

      {/* Guests have no account, so the code is the only handle on what they
          submitted. Give them a way to use it later. */}
      {!user && (
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-stone-700">Already given something away as a guest?</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                if (!showTrack) setSavedCode(lastGuestCode());
                setShowTrack((v) => !v);
              }}
            >
              {showTrack ? "Hide" : "Track your code"}
            </Button>
          </div>
          {showTrack && (
            <>
              <p className="text-xs text-stone-500">
                Enter the 6-digit code you were shown when you submitted your item.
              </p>
              <TrackSubmission defaultCode={savedCode} />
            </>
          )}
        </Card>
      )}

      <form onSubmit={submit} className="space-y-4">

        {/* Contact info — guests only */}
        {!user && (
          <Card className="space-y-4 p-5">
            <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Your contact</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="First name" required error={errors.name}>
                <Input placeholder="First name" value={name} onChange={(e) => setName(e.target.value)} />
              </Field>
              <Field label="Last name">
                <Input placeholder="Last name (optional)" value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </Field>
              <Field label="Phone / WhatsApp" required error={errors.phone}>
                <Input placeholder="+234..." value={phone} onChange={(e) => setPhone(e.target.value)} />
              </Field>
              <Field label="Email">
                <Input placeholder="Email (optional)" value={email} onChange={(e) => setEmail(e.target.value)} />
              </Field>
            </div>
          </Card>
        )}

        {/* Item details */}
        <Card className="space-y-4 p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">Item details</p>

          <Field label="Title" required error={errors.title}>
            <Input placeholder="e.g. 2-Seater Sofa — Barely Used" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>

          <Field label="Description">
            <Textarea className="min-h-24" placeholder="Condition details, what's included, any pickup notes…" value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field label="Category" required error={errors.category}>
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">Select</option>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </Field>
            <Field label="Condition" required error={errors.condition}>
              <Select value={condition} onChange={(e) => setCondition(e.target.value as typeof CONDITIONS[number])}>
                <option value="">Select</option>
                {CONDITIONS.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </Field>
          </div>

          <Field label="Pickup location" required error={errors.location}>
            <Input placeholder="e.g. Lekki Phase 1, Lagos" value={location} onChange={(e) => setLocation(e.target.value)} />
          </Field>

          <Field label="Estimated value" required error={errors.estimatedValue}>
            <div className="flex overflow-hidden rounded-none border border-stone-300 focus-within:border-stone-900 focus-within:ring-1 focus-within:ring-stone-900">
              <select
                value={valueCurrency}
                onChange={(e) => setValueCurrency(e.target.value as CurrencyCode)}
                className="shrink-0 appearance-none border-r border-stone-300 bg-stone-50 px-3 py-2 text-sm text-stone-700 focus:outline-none"
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>{c.symbol} {c.code}</option>
                ))}
              </select>
              <input
                type="number"
                min={0}
                placeholder="Enter amount"
                value={estimatedValue}
                onChange={(e) => setEstimatedValue(e.target.value)}
                className="flex-1 bg-white px-3 py-2 text-sm text-stone-900 placeholder:text-stone-400 focus:outline-none"
              />
            </div>
          </Field>

          <Field label="Photos" required error={errors.photos}>
            <div className="space-y-3">
              {/* Previews + add button in one row */}
              <div className="flex flex-wrap gap-2">
                {photoPreviews.map((src, i) => (
                  <div key={i} className="relative h-20 w-20 overflow-hidden rounded-none border border-stone-200">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={src} alt="" className="h-full w-full object-cover" />
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoFiles((prev) => prev.filter((_, j) => j !== i));
                        setPhotoPreviews((prev) => prev.filter((_, j) => j !== i));
                      }}
                      className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-stone-900/80 text-white text-xs hover:bg-black"
                      aria-label="Remove photo"
                    >
                      ×
                    </button>
                  </div>
                ))}

                {/* Add button — same size as previews */}
                {photoFiles.length < 5 && (
                  <label className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-none border border-dashed border-stone-300 text-stone-400 hover:border-stone-500 hover:text-stone-600 transition-colors">
                    <svg className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                    <span className="text-[10px] font-medium text-center leading-tight px-1">
                      {photoFiles.length === 0 ? "Add photo" : `${photoFiles.length}/5`}
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp,image/gif"
                      multiple
                      className="sr-only"
                      onChange={(e) => {
                      const incoming = Array.from(e.target.files ?? []);
                      const errs: Errors = { ...errors };
                      const valid: File[] = [];

                      for (const file of incoming) {
                        if (file.size > 3 * 1024 * 1024) {
                          errs.photos = `${file.name} exceeds 3 MB`;
                          continue;
                        }
                        valid.push(file);
                      }

                      const combined = [...photoFiles, ...valid].slice(0, 5);
                      setPhotoFiles(combined);
                      setPhotoPreviews(combined.map((f) => URL.createObjectURL(f)));
                      if (valid.length > 0) delete errs.photos;
                      setErrors(errs);
                      // Reset input so same file can be re-added after removal
                      e.target.value = "";
                    }}
                  />
                  </label>
                )}
              </div>
              <p className="text-xs text-stone-400">JPEG, PNG, WebP or GIF · max 3 MB each · up to 5 photos</p>
            </div>
          </Field>
        </Card>

        {/* Story + selection */}
        <Card className="space-y-4 p-5">
          <p className="text-xs font-bold uppercase tracking-widest text-stone-400">A little more</p>

          <Field label={`${STORY_LABEL} — why are you giving this away?`}>
            <Textarea className="min-h-20" placeholder="e.g. Bought when my daughter was born, now she's grown up…" value={originStory} onChange={(e) => setOriginStory(e.target.value)} />
          </Field>

          <Field
            label="How do you want to pick a recipient?"
            required
            tooltip={
              <><b>First to Claim</b> — the first person to apply automatically gets the item.<br /><br /><b>I&apos;ll Pick Myself</b> — you review all applicants and choose who gets it.</>
            }
          >
            <div className="flex gap-3">
              {(["fcfs", "manual"] as SelectionMethod[]).map((m) => {
                const locked = m === "manual" && !user;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => { if (!locked) setSelectionMethod(m); }}
                    className={`flex items-center gap-2 rounded-none px-2 py-2 text-sm transition-colors ${locked ? "group cursor-not-allowed opacity-50" : "hover:bg-stone-50"}`}
                  >
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      selectionMethod === m ? "border-stone-900 bg-stone-900" : "border-stone-300"
                    }`}>
                      {selectionMethod === m && (
                        <svg className="h-3 w-3 text-white" fill="none" stroke="currentColor" strokeWidth={3} viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </span>
                    <div className="relative">
                      <span className="font-semibold text-stone-800">
                        {m === "fcfs" ? "First to Claim" : "I'll Pick Myself"}
                      </span>
                      {locked && (
                        <div className="pointer-events-none absolute bottom-full left-0 mb-2 w-44 rounded-lg bg-stone-900 px-3 py-2 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                          <Link href="/signin" className="underline pointer-events-auto">Sign in</Link> to pick your own recipient
                          <div className="absolute left-3 top-full border-4 border-transparent border-t-stone-900" />
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </Field>
        </Card>

        {/* Turnstile bot check — only shown when site key is configured */}
        {process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && (
          <Turnstile
            siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY}
            onSuccess={(token) => setTurnstileToken(token)}
            onExpire={() => setTurnstileToken(null)}
            onError={() => setTurnstileToken(null)}
          />
        )}

        <p className="text-xs text-stone-400 pt-2">
          Please only list an item if you genuinely intend to give it away for free. Reloved is a gifting platform — no sales, no exchanges, no hidden charges to recipients.
        </p>

        <div className="flex justify-end">
          <Button className="w-full sm:w-auto" type="submit" disabled={busy || (!!process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && !turnstileToken)}>
            {busy ? "Publishing…" : "Publish listing"}
          </Button>
        </div>
      </form>

    </div>
  );
}
