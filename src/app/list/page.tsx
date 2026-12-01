"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/lib/auth-api";
import { api } from "@/lib/api";
import { CONDITIONS, CURRENCIES, CATEGORIES, type CurrencyCode, type Listing, type SelectionMethod } from "@/lib/types";
import { STORY_LABEL } from "@/lib/brand";
import { Card, Button, LinkButton, Input, Textarea, Select, Alert, PageHeader } from "@/components/ui";

type Errors = Partial<Record<
  "name" | "phone" | "title" | "description" | "category" | "location" | "condition" | "estimatedValue" | "photoUrl" | "general",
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
  const [photoUrl, setPhotoUrl] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [guestItem, setGuestItem] = useState<Listing | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Errors = {};
    if (!user) {
      if (name.trim().length < 2) errs.name = "Enter your first name.";
      if (phone.trim().length < 7) errs.phone = "Enter a valid phone number.";
    }
    const fullName = `${name.trim()} ${lastName.trim()}`.trim();
    if (title.trim().length < 4) errs.title = "Title must be at least 4 characters.";
    if (!category) errs.category = "Select a category.";
    if (!location.trim()) errs.location = "Enter a pickup location.";
    if (!condition) errs.condition = "Select the item condition.";
    if (!estimatedValue || Number(estimatedValue) <= 0) errs.estimatedValue = "Enter an estimated value.";
    if (!photoUrl.trim()) errs.photoUrl = "Add a photo URL.";
    if (Object.keys(errs).length > 0) { setErrors(errs); return; }
    setErrors({});
    try {
      const { item } = await api.createListing({
        donorId: user?.id,
        donorName: user?.name ?? fullName,
        donorPhone: user ? undefined : phone.trim(),
        donorEmail: user ? undefined : email.trim() || undefined,
        title: title.trim(),
        description: description.trim(),
        category,
        location: location.trim(),
        originStory: originStory.trim(),
        photos: photoUrl.trim() ? [photoUrl.trim()] : [],
        condition: condition as typeof CONDITIONS[number],
        estimatedValue: Number(estimatedValue),
        valueCurrency,
        selectionMethod,
      });
      if (user) router.push(`/items/${item.id}`);
      else setGuestItem(item);
    } catch (e) {
      setErrors({ general: e instanceof Error ? e.message : "Could not publish. Try again." });
    }
  };

  if (guestItem) {
    return (
      <div className="mx-auto max-w-xl py-10">
        <Card className="space-y-4 p-6 text-center sm:p-8">
          <div className="text-4xl">🎉</div>
          <PageHeader title="Your listing is live!" />
          <p className="break-words text-sm text-stone-600">
            Recipients can now claim <b>{guestItem.title}</b>. Keep this delivery code — the courier needs it at handover:
          </p>
          <div className="rounded-lg bg-stone-900 px-4 py-3 text-lg font-black tracking-widest text-white">
            {guestItem.deliveryCode}
          </div>
          <div className="flex flex-wrap justify-center gap-2">
            <LinkButton href={`/items/${guestItem.id}`}>View listing</LinkButton>
            <LinkButton href="/" variant="ghost">Browse items</LinkButton>
          </div>
          <p className="text-xs text-stone-500">
            Claims and updates reach you via your phone — admin will call/WhatsApp you.{" "}
            <Link href="/signup" className="font-semibold text-stone-900 underline">Create an account</Link>{" "}
            next time to earn +1 karma per delivery and track everything in one dashboard.
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl py-6">
      <div className="space-y-5">
        <PageHeader
          title="List your item"
          subtitle="Free for donors. No account needed — just leave your contact details."
        />
        {!user && (
          <Alert variant="info">
            Listing as a guest.{" "}
            <Link href="/signup" className="font-semibold underline">Sign up</Link>{" "}
            instead to earn +1 karma per delivery and track claims in a dashboard.
          </Alert>
        )}
        {errors.general && <Alert>{errors.general}</Alert>}

        <form onSubmit={submit} className="space-y-4">

          {/* Guest contact */}
          {!user && (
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
          )}

          <Field label="Item title" required error={errors.title}>
            <Input placeholder="e.g. 2-Seater Sofa — Barely Used" value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>

          <Field label="Description" error={errors.description}>
            <Textarea className="min-h-24" placeholder="Condition, pickup notes, what's included…" value={description} onChange={(e) => setDescription(e.target.value)} />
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
            <div className="flex overflow-hidden rounded-lg border border-stone-300 focus-within:border-stone-900 focus-within:ring-1 focus-within:ring-stone-900">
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

          <Field label="Photo" required error={errors.photoUrl}>
            <Input placeholder="Paste image URL" value={photoUrl} onChange={(e) => setPhotoUrl(e.target.value)} />
          </Field>

          <Field label={`${STORY_LABEL} — why are you giving this away?`}>
            <Textarea className="min-h-20" placeholder="e.g. Bought when my daughter was born…" value={originStory} onChange={(e) => setOriginStory(e.target.value)} />
          </Field>

          <Field label="How do you want to pick a recipient?" required tooltip={
            <><b>First Come, First Served</b> — the first person to apply automatically gets the item.<br /><br /><b>I'll Pick Myself</b> — you review all applicants and choose who gets it.</>
          }>
            <div className="flex flex-col gap-2">
              {(["fcfs", "manual"] as SelectionMethod[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectionMethod(m)}
                  className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm transition-colors hover:bg-stone-50"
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
                  <span className="font-semibold text-stone-800">
                    {m === "fcfs" ? "First Come, First Served" : "I'll Pick Myself"}
                  </span>
                </button>
              ))}
            </div>
          </Field>

          <Button className="w-full" type="submit">Publish listing</Button>
        </form>
      </div>
    </div>
  );
}
